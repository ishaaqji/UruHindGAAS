import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';

/**
 * Migration model
 * ----------------
 * `db/schema.sql` is migration `0001_init` (single source of truth for the base
 * schema; no duplicated copy to drift). Every later change is a numbered file in
 * `db/migrations/`. Forward-only, checksummed, one transaction per file.
 */
export interface Migration {
  version: string;
  file: string;
}

export interface MigrateOptions {
  connectionString: string;
  rootDir?: string;
  log?: (event: string, fields: Record<string, unknown>) => void;
}

export interface MigrateResult {
  applied: string[];
  skipped: string[];
}

const VERSION_RE = /^[0-9]{4}_[a-z0-9_]+$/;
const CHECKSUM_RE = /^[0-9a-f]{64}$/;

export async function listMigrations(rootDir: string): Promise<Migration[]> {
  const dir = path.join(rootDir, 'db', 'migrations');
  const files = (await readdir(dir)).filter((name) => name.endsWith('.sql'));

  const migrations: Migration[] = [
    { version: '0001_init', file: path.join(rootDir, 'db', 'schema.sql') },
  ];
  for (const name of files) {
    const version = name.slice(0, -'.sql'.length);
    if (!VERSION_RE.test(version)) throw new Error(`invalid migration filename: ${name}`);
    migrations.push({ version, file: path.join(dir, name) });
  }
  return migrations.sort((a, b) => a.version.localeCompare(b.version));
}

/**
 * The version row is inserted in the *same* transaction as the DDL, so a
 * half-applied migration can never be recorded as done.
 */
function withVersionRecord(sql: string, version: string, checksum: string): string {
  if (!VERSION_RE.test(version) || !CHECKSUM_RE.test(checksum)) {
    throw new Error('invalid migration metadata');
  }
  const record =
    `insert into public.schema_migrations (version, checksum, duration_ms) ` +
    `values ('${version}', '${checksum}', 0);`;

  const lower = sql.toLowerCase();
  const lastCommit = lower.lastIndexOf('commit;');
  if (/^\s*begin\s*;/i.test(sql) && lastCommit !== -1) {
    return `${sql.slice(0, lastCommit)}${record}\n${sql.slice(lastCommit)}`;
  }
  return `begin;\n${sql}\n${record}\ncommit;`;
}

export async function migrate(options: MigrateOptions): Promise<MigrateResult> {
  const rootDir = options.rootDir ?? process.cwd();
  const client = new pg.Client({ connectionString: options.connectionString });
  await client.connect();

  try {
    await client.query(
      `create table if not exists public.schema_migrations (
         version      text primary key,
         checksum     text not null,
         applied_at   timestamptz not null default now(),
         duration_ms  integer not null default 0
       )`,
    );

    const existing = await client.query<{ version: string; checksum: string }>(
      'select version, checksum from public.schema_migrations',
    );
    const appliedChecksums = new Map(existing.rows.map((row) => [row.version, row.checksum]));

    const migrations = await listMigrations(rootDir);
    const applied: string[] = [];
    const skipped: string[] = [];

    for (const migration of migrations) {
      const sql = await readFile(migration.file, 'utf8');
      const checksum = createHash('sha256').update(sql).digest('hex');
      const already = appliedChecksums.get(migration.version);

      if (already !== undefined) {
        if (already !== checksum) {
          throw new Error(
            `migration ${migration.version} changed after being applied ` +
              `(recorded ${already.slice(0, 12)}…, file ${checksum.slice(0, 12)}…). ` +
              'Migrations are forward-only: add a new migration instead.',
          );
        }
        skipped.push(migration.version);
        continue;
      }

      const startedAt = Date.now();
      await client.query(withVersionRecord(sql, migration.version, checksum));
      const durationMs = Date.now() - startedAt;
      await client.query('update public.schema_migrations set duration_ms = $2 where version = $1', [
        migration.version,
        durationMs,
      ]);
      applied.push(migration.version);
      options.log?.('migration.applied', { version: migration.version, durationMs });
    }

    return { applied, skipped };
  } finally {
    await client.end();
  }
}

/** Latest version this build knows about; used by /readyz to detect drift. */
export async function expectedVersion(rootDir = process.cwd()): Promise<string> {
  const migrations = await listMigrations(rootDir);
  return migrations[migrations.length - 1]!.version;
}
