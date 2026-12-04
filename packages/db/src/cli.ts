import { migrate } from './migrate.js';

const connectionString = process.env.MIGRATION_DATABASE_URL;
if (!connectionString) {
  console.error('MIGRATION_DATABASE_URL is required (the DDL-owning role, not the API role)');
  process.exit(1);
}

try {
  const result = await migrate({
    connectionString,
    rootDir: process.cwd(),
    log: (event, fields) => console.log(JSON.stringify({ event, ...fields })),
  });
  console.log(JSON.stringify({ event: 'migrate.done', ...result }));
} catch (error) {
  console.error(JSON.stringify({ event: 'migrate.failed', message: (error as Error).message }));
  process.exit(1);
}
