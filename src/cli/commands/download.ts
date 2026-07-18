import { Command } from 'commander';
import chalk from 'chalk';
import { registry } from '../../parsers/index.js';
import { DownloadManager } from '../../core/download/manager.js';
import { getConfig } from '../../core/config.js';
import { promptInput } from '../prompts/input.js';
import { promptQuality, promptPages, resolveQualityCode } from '../prompts/quality.js';
import { renderVideoInfo, renderClipList, renderResults, createSpinner } from '../render.js';
import { getQualityLabel } from '../../models/index.js';
import type { ClipInfo, VideoInfo } from '../../models/index.js';

export const downloadCommand = new Command('download')
  .alias('down')
  .alias('d')
  .description('下载B站视频')
  .argument('[input]', '视频链接/AV号/BV号/SS号/UP主空间/收藏夹/合集/番剧/课程/音频')
  .option('-q, --quality <qn>', '清晰度(8K/HDR/4K/1080P60/1080P+/1080P/720P60/720P/480P/320P)，默认使用配置文件 defaultQn')
  .option('-p, --page <pages>', '分P序号，逗号分隔或 all', '1')
  .option('--order <order>', 'UP主/收藏夹排序: pubdate(最新)|click(最多播放)|stow(最多收藏)。URL中?order=xxx会自动识别')
  .option('--limit <n>', '限制下载数量，如 --limit 50 表示最多50个', parseInt)
  .option('--no-merge', '仅下载不合并')
  .option('--danmu', '同时下载弹幕')
  .option('--subtitle', '同时下载字幕')
  .option('--cover', '下载封面图')
  .option('--audio-only', '仅下载音频', false)
  .option('--format <type>', '下载格式: m4s(默认,音视频分离+合并)/flv/mp4', 'm4s')
  .action(async (inputArg, options) => {
    let input = inputArg;

    // 交互模式：无参数时
    if (!input) {
      input = await promptInput();
    }

    try {
      // 快捷方式：纯数字UID → 自动转为UP主空间URL
      if (/^\d+$/.test(input)) {
        input = `https://space.bilibili.com/${input}/video`;
      }

      // 1. 匹配解析器
      const parser = registry.match(input);
      if (!parser) {
        console.log(chalk.red('未识别该链接格式，支持的格式:'));
        console.log(chalk.gray('  UID: 35579222'));
        console.log(chalk.gray('  AV号: av123456'));
        console.log(chalk.gray('  BV号: BV1Ra4y177SE'));
        console.log(chalk.gray('  b23短链: https://b23.tv/xxx'));
        console.log(chalk.gray('  番剧: https://www.bilibili.com/bangumi/play/ss12345'));
        console.log(chalk.gray('  收藏夹: https://space.bilibili.com/xxx/favlist?fid=xxx'));
        console.log(chalk.gray('  UP主空间: https://space.bilibili.com/xxx/video'));
        console.log(chalk.gray('  合集: https://space.bilibili.com/xxx/channel/collectiondetail?sid=xxx'));
        console.log(chalk.gray('  课程: https://www.bilibili.com/cheese/play/ssxxx'));
        return;
      }

      const spinner = createSpinner('正在获取视频信息...').start();

      // 2. 获取视频信息
      const cfg = getConfig();
      const formatMap: Record<string, number> = { m4s: 0, flv: 1, mp4: 2 };
      const videoFormat = formatMap[options.format.toLowerCase()] ?? 0;

      // 验证排序参数
      const validOrders = ['pubdate', 'click', 'stow'];
      if (options.order && !validOrders.includes(options.order)) {
        console.log(chalk.yellow(`警告: 无效的排序参数 "${options.order}"，有效值: ${validOrders.join(', ')}。使用默认值 pubdate`));
      }

      const videoInfo = await parser.getVideoInfo(input, {
        videoFormat,
        getVideoLink: true,
        order: validOrders.includes(options.order) ? options.order : undefined,
        limit: options.limit || 0,
      });

      spinner.succeed(`获取成功: ${videoInfo.videoName}`);

      renderVideoInfo(videoInfo);

      const allClips = [...videoInfo.clips.values()];

      // 3. 选择分P
      let selectedClips: ClipInfo[];
      if (options.page === 'all') {
        selectedClips = allClips;
      } else if (options.page) {
        const pageNums = options.page.split(',').map((n: string) => Number(n)).filter((n: number) => !isNaN(n));
        selectedClips = allClips.filter(c => pageNums.includes(c.page));
      } else {
        if (allClips.length > 1) {
          selectedClips = await promptPages(allClips);
        } else {
          selectedClips = allClips;
        }
      }

      // 4. 选择清晰度: CLI参数 > 配置文件默认值 > 交互式选择
      let quality: number | undefined;
      if (options.quality) {
        quality = resolveQualityCode(options.quality) ?? undefined;
      }
      if (!quality) {
        quality = cfg.defaultQn ? (resolveQualityCode(cfg.defaultQn) ?? undefined) : undefined;
      }
      if (!quality) {
        quality = await promptQuality(selectedClips[0]);
      }
      if (!quality) {
        console.log(chalk.red('无法确定清晰度，请用 -q 指定（如 -q 1080P）'));
        return;
      }

      // 5. 准备下载任务
      const manager = new DownloadManager();

      // 获取下载链接
      const downloadTasks = [];
      for (const clip of selectedClips) {
        let link = clip.links.get(quality);
        if (!link) {
          // 获取链接
          spinner.start(`获取下载链接: P${clip.page}`);
          try {
            link = await parser.getVideoLink(clip.avId, String(clip.cId), quality, videoFormat);
          } catch {
            spinner.fail(`P${clip.page} 无法获取链接，跳过`);
            continue;
          }
        }
        downloadTasks.push({ clip, qn: quality, link });
      }

      // 6. 执行下载
      console.log(chalk.cyan(`\n开始下载 ${downloadTasks.length} 个视频，清晰度: ${getQualityLabel(quality)}\n`));

      const results = await manager.downloadBatch(
        downloadTasks,
        (completed, total) => {
          console.log(chalk.gray(`  进度: ${completed}/${total}`));
        }
      );

      renderResults(results);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.log(chalk.red(`错误: ${msg}`));
    }
  });
