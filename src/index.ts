#!/usr/bin/env node
import { Command } from 'commander';
import chalk from 'chalk';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadConfig } from './core/config.js';
import { loadCookiesFromFile } from './core/bilibili/auth.js';
import { downloadCommand } from './cli/commands/download.js';
import { searchCommand } from './cli/commands/search.js';
import { loginCommand } from './cli/commands/login.js';
import { configCommand } from './cli/commands/config.js';
import { repoCommand } from './cli/commands/repo.js';
import { batchCommand } from './cli/commands/batch.js';
import { syncCommand } from './cli/commands/sync.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const program = new Command();

program
  .name('bili-down')
  .description(chalk.cyan('B站视频下载 CLI 工具'))
  .version('1.0.0', '-v, --version', '显示版本号')
  .addHelpText('after', `
${chalk.gray('示例:')}
  ${chalk.white('$ bili-down down BV1Ra4y177SE')}                    ${chalk.gray('下载单个视频')}
  ${chalk.white('$ bili-down search 紫颜')}                         ${chalk.gray('搜索UP主并下载')}
  ${chalk.white('$ bili-down down space.bilibili.com/xxx/video --order stow --limit 50')}  ${chalk.gray('按收藏排序下载')}
  ${chalk.white('$ bili-down batch ./tasks.yml')}                    ${chalk.gray('批量下载')}
  ${chalk.white('$ bili-down login --qr')}                          ${chalk.gray('扫码登录')}
  ${chalk.white('$ bili-down config list')}                          ${chalk.gray('查看配置')}

${chalk.gray('项目: bilibili-download-cli')}
`);

// 注册命令
program.addCommand(downloadCommand);
program.addCommand(searchCommand);
program.addCommand(loginCommand);
program.addCommand(configCommand);
program.addCommand(repoCommand);
program.addCommand(batchCommand);
program.addCommand(syncCommand);

// 初始化
async function main() {
  // 加载配置
  loadConfig();

  // 加载本地Cookie
  loadCookiesFromFile();

  // 解析参数
  await program.parseAsync(process.argv);
}

main().catch((err) => {
  console.error(chalk.red('程序异常:'), err.message);
  process.exit(1);
});
