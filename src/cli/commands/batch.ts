import { Command } from 'commander';
import chalk from 'chalk';
import { parseBatchConfig, matchSet } from '../../conditions/engine.js';
import { registry } from '../../parsers/index.js';
import { DownloadManager } from '../../core/download/manager.js';
import { getConfig } from '../../core/config.js';
import { resolveQualityCode } from '../prompts/quality.js';
import { renderResults, createSpinner } from '../render.js';
import type { ClipInfo } from '../../models/index.js';

export const batchCommand = new Command('batch')
  .description('执行批量下载配置文件')
  .argument('<config>', 'YAML配置文件路径')
  .option('-q, --quality <qn>', '清晰度')
  .option('--order <order>', 'UP主/收藏夹排序: pubdate(最新)|click(最多播放)|stow(最多收藏)')
  .option('--limit <n>', '限制下载数量', parseInt)
  .option('--top <n>', '按播放量排序，每个UP主下载前N个视频（默认10）', parseInt)
  .action(async (configPath, options) => {
    try {
      const tasks = parseBatchConfig(configPath);
      console.log(chalk.cyan(`\n加载了 ${tasks.length} 个批量任务\n`));

      const allResults = [];
      const manager = new DownloadManager();

      const isTopMode = options.top !== undefined;

      for (let ti = 0; ti < tasks.length; ti++) {
        const task = tasks[ti];
        const remark = task.remark || task.url;
        console.log(chalk.bold(`\n[${ti + 1}/${tasks.length}] ${remark}`));

        // 解析URL
        const parser = registry.match(task.url);
        if (!parser) {
          console.log(chalk.red(`  未识别URL: ${task.url}`));
          continue;
        }

        // --top 模式：强制按播放量排序，限制数量
        const validOrders = ['pubdate', 'click', 'stow'];
        const order = options.order && !isTopMode
          ? (validOrders.includes(options.order) ? options.order : undefined)
          : (isTopMode ? 'click' : undefined);
        const limit = isTopMode ? options.top : (options.limit || 0);

        const topLabel = isTopMode ? `(播放量前${limit})` : '';
        const spinner = createSpinner(`获取视频列表${topLabel}...`).start();

        const videoInfo = await parser.getVideoInfo(task.url, {
          getVideoLink: true,
          order,
          limit,
        });
        spinner.succeed(`获取成功: ${videoInfo.videoName} (${videoInfo.clips.size}个视频)`);

        const allClips = [...videoInfo.clips.values()];

        // 应用停止/下载条件筛选
        const candidates: { clip: ClipInfo; qn: number; link: string }[] = [];
        let stopped = false;
        let page = task.startPage;
        let skippedCount = 0;

        for (const clip of allClips) {
          // --top 模式：跳过停止条件（用 limit 控制数量），但继续处理剩下的视频
          if (!isTopMode && task.stopConditions.length > 0 && matchSet(task.stopConditions, clip, page)) {
            console.log(chalk.yellow(`  停止条件匹配: ${clip.title}`));
            stopped = true;
            break;
          }

          // 检查下载条件
          if (task.downloadConditions.length > 0 && !matchSet(task.downloadConditions, clip, page)) {
            console.log(chalk.gray(`  跳过(条件不匹配): ${clip.title}`));
            skippedCount++;
            continue;
          }

          // 获取下载链接（UP主列表不预取链接，需要逐个获取）
          const cfg = getConfig();
          let qn: number;
          if (options.quality) {
            qn = resolveQualityCode(options.quality) ?? 0;
          } else {
            qn = cfg.defaultQn ? (resolveQualityCode(cfg.defaultQn) ?? 120) : 120;
          }

          let link = clip.links.get(qn);
          if (!link && clip.cId > 0) {
            try {
              link = await parser.getVideoLink(clip.avId, String(clip.cId), qn, 0);
            } catch {
              // 尝试用已有最高清晰度
              const fallbackQn = Math.max(...clip.links.keys(), 0);
              if (fallbackQn > 0) {
                link = clip.links.get(fallbackQn);
              }
              if (!link) {
                console.log(chalk.gray(`  无法获取下载链接: ${clip.avTitle}`));
                continue;
              }
            }
          }
          if (link) {
            candidates.push({ clip, qn, link });
          }
        }

        if (stopped) {
          console.log(chalk.yellow('  任务被停止条件终止'));
        }
        if (isTopMode && skippedCount > 0) {
          console.log(chalk.gray(`  已跳过 ${skippedCount} 个（条件过滤）`));
        }

        if (candidates.length > 0) {
          console.log(chalk.cyan(`  开始下载 ${candidates.length} 个视频\n`));
          const results = await manager.downloadBatch(
            candidates,
            (completed, total) => {
              console.log(chalk.gray(`    进度: ${completed}/${total}`));
            }
          );
          allResults.push(...results);
        } else {
          console.log(chalk.gray('  没有需要下载的视频'));
        }
      }

      // 汇总
      if (allResults.length > 0) {
        renderResults(allResults);
      } else {
        console.log(chalk.gray('\n没有可下载的内容\n'));
      }
    } catch (err: unknown) {
      console.log(chalk.red(`错误: ${err instanceof Error ? err.message : String(err)}`));
    }
  });
