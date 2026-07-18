import { Command } from 'commander';
import chalk from 'chalk';
import { getConfig, set, loadConfig, get } from '../../core/config.js';

export const configCommand = new Command('config')
  .description('管理配置')
  .argument('[action]', 'list/get/set', 'list')
  .argument('[key]', '配置项路径（如 download.poolSize）')
  .argument('[value]', '配置值')
  .action(async (action, key, value) => {
    loadConfig();

    switch (action) {
      case 'list': {
        const cfg = getConfig();
        console.log(chalk.bold.cyan('\n当前配置:\n'));
        printConfig(cfg, '');
        break;
      }
      case 'get': {
        if (!key) {
          console.log(chalk.red('请指定配置项，如: config get download.poolSize'));
          return;
        }
        const val = getNested(key, getConfig());
        console.log(chalk.white(`${key} = ${chalk.green(JSON.stringify(val))}`));
        break;
      }
      case 'set': {
        if (!key || value === undefined) {
          console.log(chalk.red('用法: config set <key> <value>'));
          console.log(chalk.gray('例: config set download.poolSize 5'));
          return;
        }
        const typedVal = parseValue(value);
        setNestedConfig(key, typedVal);
        console.log(chalk.green(`已设置 ${key} = ${JSON.stringify(typedVal)}`));
        break;
      }
      default:
        console.log(chalk.red(`未知操作: ${action}`));
        console.log(chalk.gray('支持: list, get, set'));
    }
  });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getNested(path: string, obj: any): unknown {
  const parts = path.split('.');
  let current: unknown = obj;
  for (const part of parts) {
    if (current && typeof current === 'object') {
      current = (current as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return current;
}

function setNestedConfig(path: string, value: unknown): void {
  const cfg = getConfig();
  const parts = path.split('.');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let current: any = cfg;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!current[parts[i]]) break;
    current = current[parts[i]];
  }

  const topKey = parts[0] as keyof typeof cfg;
  const origValue = cfg[topKey];
  if (typeof origValue === 'object' && origValue !== null) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const newTarget: any = { ...(origValue as any) };
    setNested(newTarget, parts.slice(1), value);
    set(topKey, newTarget);
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function setNested(obj: any, path: string[], value: unknown): void {
  if (path.length === 1) {
    obj[path[0]] = value;
  } else {
    obj[path[0]] = { ...(obj[path[0]] || {}) };
    setNested(obj[path[0]], path.slice(1), value);
  }
}

function parseValue(raw: string): unknown {
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  if (raw === 'null') return null;
  const n = Number(raw);
  if (!isNaN(n)) return n;
  return raw;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function printConfig(obj: any, prefix: string): void {
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      console.log(chalk.yellow(`${path}:`));
      printConfig(value, '  ' + prefix);
    } else {
      console.log(chalk.gray(`  ${path}: `) + chalk.white(JSON.stringify(value)));
    }
  }
}
