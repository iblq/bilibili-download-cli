const LOG_LEVELS = { DEBUG: 0, INFO: 1, WARN: 2, ERROR: 3 } as const;
type LogLevel = keyof typeof LOG_LEVELS;

let currentLevel: number = LOG_LEVELS.INFO;

export function setLogLevel(level: LogLevel): void {
  if (level in LOG_LEVELS) {
    currentLevel = LOG_LEVELS[level];
  }
}

function log(level: LogLevel, ...args: unknown[]): void {
  if (LOG_LEVELS[level] >= currentLevel) {
    const ts = new Date().toISOString().slice(11, 23);
    const prefix = `[${ts} ${level}]`;
    if (level === 'ERROR') {
      console.error(prefix, ...args);
    } else if (level === 'WARN') {
      console.warn(prefix, ...args);
    } else {
      console.log(prefix, ...args);
    }
  }
}

export const logger = {
  debug: (...args: unknown[]) => log('DEBUG', ...args),
  info: (...args: unknown[]) => log('INFO', ...args),
  warn: (...args: unknown[]) => log('WARN', ...args),
  error: (...args: unknown[]) => log('ERROR', ...args),
};
