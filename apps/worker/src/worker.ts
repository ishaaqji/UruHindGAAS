import type { Pool } from '@gaas/db';
import type { ModelGateway } from '@gaas/gateway';
import type { Logger } from '@gaas/shared/logger';
import { runTask } from './engine.js';

export interface WorkerOptions {
  pool: Pool;
  gateway: ModelGateway;
  logger: Logger;
  workerId: string;
  leaseSeconds: number;
  pollMs: number;
  reapIntervalMs: number;
  maxSteps: number;
  maxCostPaise: number;
  promptCharLimit: number;
}

/**
 * The worker loop.
 *
 * Claiming is a single SECURITY DEFINER call that hands back one task id; the
 * worker itself is an RLS-scoped client and can only touch the tenant it is
 * currently working on. Claiming, reaping and releasing are the only
 * cross-tenant operations, and none of them returns tenant content.
 */
export class Worker {
  private running = false;
  private wake: (() => void) | null = null;
  private finished: Promise<void> | null = null;
  private resolveFinished: (() => void) | null = null;

  constructor(private readonly options: WorkerOptions) {}

  async run(): Promise<void> {
    this.running = true;
    this.finished = new Promise<void>((resolve) => {
      this.resolveFinished = resolve;
    });

    await this.reapSafely();

    let lastReap = Date.now();
    while (this.running) {
      try {
        if (Date.now() - lastReap >= this.options.reapIntervalMs) {
          await this.reapSafely();
          lastReap = Date.now();
        }

        const claimed = await this.claim();
        if (!claimed) {
          await this.sleep(this.options.pollMs);
          continue;
        }

        const outcome = await runTask(
          {
            pool: this.options.pool,
            gateway: this.options.gateway,
            logger: this.options.logger,
            workerId: this.options.workerId,
            leaseSeconds: this.options.leaseSeconds,
            maxSteps: this.options.maxSteps,
            maxCostPaise: this.options.maxCostPaise,
            promptCharLimit: this.options.promptCharLimit,
          },
          claimed,
        );
        this.options.logger.info('worker.task_finished', {
          taskId: claimed.taskId,
          outcome,
        });
      } catch (error) {
        this.options.logger.error('worker.tick_failed', {
          message: error instanceof Error ? error.message : String(error),
        });
        await this.sleep(this.options.pollMs);
      }
    }

    this.resolveFinished?.();
    await this.finished;
  }

  /** Stops claiming, lets the task in flight finish, then resolves. */
  async stop(): Promise<void> {
    this.running = false;
    this.wake?.();
    if (this.finished === null) return;
    await this.finished;
  }

  private async claim(): Promise<{ taskId: string; orgId: string } | null> {
    const { rows } = await this.options.pool.query<{ task_id: string; organization_id: string }>(
      'select task_id, organization_id from app.claim_task($1, $2)',
      [this.options.workerId, this.options.leaseSeconds],
    );
    const row = rows[0];
    return row ? { taskId: row.task_id, orgId: row.organization_id } : null;
  }

  private async reapSafely(): Promise<void> {
    try {
      const { rows } = await this.options.pool.query<{ reaped: number }>(
        'select app.reap_expired_leases() as reaped',
      );
      const reaped = rows[0]?.reaped ?? 0;
      if (reaped > 0) this.options.logger.warn('worker.leases_reaped', { count: reaped });
    } catch (error) {
      this.options.logger.error('worker.reap_failed', {
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.wake = null;
        resolve();
      }, ms);
      this.wake = () => {
        clearTimeout(timer);
        this.wake = null;
        resolve();
      };
    });
  }
}
