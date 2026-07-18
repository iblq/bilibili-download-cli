import { Command } from 'commander';
import chalk from 'chalk';
import { listRecords, removeRecord, clearRecords } from '../../core/repo.js';

export const repoCommand = new Command('repo')
  .description('管理已下载记录仓库')
  .argument('[action]', 'list/clean/remove', 'list')
  .argument('[key]', '记录key（用于remove）')
  .action(async (action, key) => {
    switch (action) {
      case 'list': {
        const records = listRecords();
        if (records.length === 0) {
          console.log(chalk.gray('没有已下载记录'));
          return;
        }
        console.log(chalk.bold.cyan(`\n已下载记录 (${records.length}):\n`));
        for (const r of records) {
          const time = new Date(r.timestamp).toISOString().slice(0, 19);
          console.log(chalk.gray(`  ${time}`) + `  ${chalk.white(r.key)} → ${chalk.green(r.outputPath)}`);
        }
        break;
      }
      case 'clean': {
        clearRecords();
        console.log(chalk.green('已清理所有记录'));
        break;
      }
      case 'remove': {
        if (!key) {
          console.log(chalk.red('请指定要删除的记录key'));
          return;
        }
        if (removeRecord(key)) {
          console.log(chalk.green(`已删除: ${key}`));
        } else {
          console.log(chalk.yellow(`未找到记录: ${key}`));
        }
        break;
      }
      default:
        console.log(chalk.red(`未知操作: ${action}`));
    }
  });
