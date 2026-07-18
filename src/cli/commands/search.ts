import { Command } from 'commander';
import chalk from 'chalk';
import { select } from '@inquirer/prompts';
import { bilibiliJson } from '../../core/bilibili/client.js';
import { registry } from '../../parsers/index.js';
import { DownloadManager } from '../../core/download/manager.js';
import { getConfig } from '../../core/config.js';
import { promptQuality, resolveQualityCode } from '../prompts/quality.js';
import { renderResults, createSpinner } from '../render.js';

interface UpResult {
  mid: number;
  uname: string;
  usign: string;
  face: string;
  fans: number;
  videos: number;
  level: number;
  official_verify?: { type: number; desc: string };
}

export const searchCommand = new Command('search')
  .description('按关键词搜索UP主，然后下载其视频')
  .argument('<keyword>', '搜索关键词，如 UP主名称')
  .option('-q, --quality <qn>', '清晰度，默认使用配置文件 defaultQn')
  .option('--order <order>', '视频排序: pubdate(最新)|click(最多播放)|stow(最多收藏)')
  .option('--limit <n>', '限制下载数量', parseInt)
  .option('--no-download', '仅搜索不下载，显示UP主信息')
  .action(async (keyword, options) => {
    try {
      const spinner = createSpinner(`搜索UP主: "${keyword}"...`).start();

      const url = `https://api.bilibili.com/x/web-interface/wbi/search/type?search_type=bili_user&keyword=${encodeURIComponent(keyword)}&page=1`;
      const json = await bilibiliJson<any>(url, { headers: { Referer: 'https://search.bilibili.com/' } }, true);

      const results: UpResult[] = json?.data?.result || [];
      spinner.succeed(`找到 ${results.length} 个相关UP主`);

      if (results.length === 0) {
        console.log(chalk.yellow('未找到匹配的UP主'));
        return;
      }

      // 显示列表供选择
      const choices = results.map((up, i) => ({
        name: [
          chalk.cyan(`#${i + 1}`),
          chalk.bold.white(up.uname),
          chalk.gray(`UID:${up.mid}`),
          up.official_verify?.desc ? chalk.yellow(`[${up.official_verify.desc}]`) : '',
          chalk.gray(`视频:${up.videos} 粉丝:${formatFans(up.fans)}`),
          up.usign ? chalk.gray(`| ${up.usign.slice(0, 40)}`) : '',
        ].join(' '),
        value: up,
      }));

      console.log('');
      const selected = await select<UpResult>({
        message: '选择UP主:',
        choices,
        pageSize: 10,
      });

      console.log(chalk.green(`\n选中: ${selected.uname} (UID: ${selected.mid})`));
      console.log(chalk.gray(`  简介: ${selected.usign || '(无)'}`));
      console.log(chalk.gray(`  视频数: ${selected.videos}  粉丝: ${formatFans(selected.fans)}`));
      console.log('');

      if (options.noDownload) return;

      // 按最多收藏排序下载
      const upUrl = `https://space.bilibili.com/${selected.mid}/video`;
      const cfg = getConfig();
      const order = options.order || 'stow';
      const limit = options.limit || 50;

      spinner.start(`获取 ${selected.uname} 的视频列表 (${order})...`);
      const parser = registry.match(upUrl);
      if (!parser) {
        spinner.fail('未找到匹配的解析器');
        return;
      }

      const videoInfo = await parser.getVideoInfo(upUrl, {
        getVideoLink: true,
        order: order as 'pubdate' | 'click' | 'stow',
        limit,
      });
      spinner.succeed(`${selected.uname}: ${videoInfo.clips.size} 个视频`);

      // 清晰度
      let quality: number | undefined;
      if (options.quality) {
        quality = resolveQualityCode(options.quality) ?? undefined;
      }
      if (!quality) {
        quality = cfg.defaultQn ? (resolveQualityCode(cfg.defaultQn) ?? undefined) : undefined;
      }
      if (!quality) {
        quality = await promptQuality([...videoInfo.clips.values()][0]);
      }
      if (!quality) {
        console.log(chalk.red('无法确定清晰度'));
        return;
      }

      // 获取下载链接（UP主列表不会预取链接，需要逐个获取）
      type ClipItem = typeof videoInfo.clips extends Map<infer _, infer V> ? V : never;
      const links: { clip: ClipItem; qn: number; link: string }[] = [];
      const cfg2 = getConfig();
      const formatMap: Record<string, number> = { m4s: 0, flv: 1, mp4: 2 };

      let linkIdx = 0;
      for (const clip of videoInfo.clips.values()) {
        linkIdx++;
        spinner.text = `获取下载链接: ${linkIdx}/${videoInfo.clips.size}`;
        let link = clip.links.get(quality);
        if (!link && clip.cId > 0) {
          try {
            link = await parser.getVideoLink(clip.avId, String(clip.cId), quality, 0);
          } catch {
            continue;
          }
        }
        if (link) {
          links.push({ clip, qn: quality, link });
        }
      }
      spinner.succeed(`获取到 ${links.length} 个下载链接`);

      if (links.length === 0) {
        console.log(chalk.yellow('没有可下载的视频链接'));
        return;
      }

      console.log(chalk.cyan(`\n开始下载 ${links.length} 个视频\n`));
      const manager = new DownloadManager();
      const dlResults = await manager.downloadBatch(links, (completed, total) => {
        console.log(chalk.gray(`  进度: ${completed}/${total}`));
      });

      renderResults(dlResults);
    } catch (err: unknown) {
      console.log(chalk.red(`搜索失败: ${err instanceof Error ? err.message : String(err)}`));
    }
  });

function formatFans(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1)}万`;
  return String(n);
}

