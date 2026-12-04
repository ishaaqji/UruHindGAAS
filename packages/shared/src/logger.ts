export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const REDACT_KEY = /authorization|password|token|secret|cookie|apikey/i;

export interface Logger {
  debug(event: string, fields?: Record<string, unknown>): void;
  info(event: string, fields?: Record<string, unknown>): void;
  warn(event: string, fields?: Record<string, unknown>): void;
  error(event: string, fields?: Record<string, unknown>): void;
  child(fields: Record<string, unknown>): Logger;
}

/** Structured JSON logs; secrets are redacted by key name, not by luck. */
export function createLogger(level: LogLevel = 'info', base: Record<string, unknown> = {}): Logger {
  const threshold = ORDER[level];

  const emit = (levelName: LogLevel, event: string, fields: Record<string, unknown> = {}): void => {
    if (ORDER[levelName] < threshold) return;
    const line = JSON.stringify({
      level: levelName,
      event,
      ts: new Date().toISOString(),
      ...base,
      ...redact(fields),
    });
    if (levelName === 'error' || levelName === 'warn') console.error(line);
    else console.log(line);
  };

  return {
    debug: (event, fields) => emit('debug', event, fields),
    info: (event, fields) => emit('info', event, fields),
    warn: (event, fields) => emit('warn', event, fields),
    error: (event, fields) => emit('error', event, fields),
    child: (fields) => createLogger(level, { ...base, ...redact(fields) }),
  };
}

function redact(fields: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    out[key] = REDACT_KEY.test(key) ? '[redacted]' : value;
  }
  return out;
}
