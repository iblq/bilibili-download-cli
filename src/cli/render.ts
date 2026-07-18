import chalk from 'chalk';
import ora from 'ora';
import cliProgress from 'cli-progress';
import type { VideoInfo, ClipInfo, DownloadResult } from '../models/index.js';
import { getQualityLabel } from '../models/index.js';

/** 渲染视频信息表 */
export function renderVideoInfo(info: VideoInfo): void {
  console.log('');
  console.log(chalk.bold.cyan('━━━ 视频信息 ━━━'));
  console.log(chalk.white(`  标题:   ${info.videoName}`));
  console.log(chalk.white(`  UP主:   ${info.author} (UID: ${info.authorId})`));
  console.log(chalk.white(`  BV号:   ${info.videoId}`));
  if (info.brief) {
    console.log(chalk.gray(`  简介:   ${info.brief.slice(0, 100)}`));
  }
  console.log(chalk.white(`  分P数:  ${info.clips.size}`));
  if (info.isInteractive) console.log(chalk.yellow('  类型:   互动视频'));
  if (info.isBangumi) console.log(chalk.yellow('  类型:   番剧'));
  console.log(chalk.bold.cyan('━━━━━━━━━━━━━━━━━━━'));
  console.log('');
}

/** 渲染分P列表 */
export function renderClipList(clips: ClipInfo[]): void {
  console.log(chalk.bold('分P列表:'));
  for (const clip of clips.slice(0, 10)) {
    const qualityList = clip.availableQualities.map(q => getQualityLabel(q.qn)).join(', ');
    console.log(`  ${chalk.yellow(`P${clip.page}`)} ${clip.title.slice(0, 60)}`);
    if (qualityList) console.log(chalk.gray(`       清晰度: ${qualityList}`));
  }
  if (clips.length > 10) {
    console.log(chalk.gray(`  ... 共 ${clips.length} 个分P`));
  }
  console.log('');
}

/** 创建进度条 */
export function createProgressBar(total: number): cliProgress.MultiBar {
  return new cliProgress.MultiBar({
    clearOnComplete: false,
    hideCursor: true,
    format: '{bar} {percentage}% | {value}/{total} | {speed}',
    barCompleteChar: '█',
    barIncompleteChar: '░',
  });
}

/** 渲染下载结果汇总 */
export function renderResults(results: DownloadResult[]): void {
  console.log('');
  console.log(chalk.bold.cyan('━━━ 下载结果 ━━━'));

  const success = results.filter(r => r.success);
  const failed = results.filter(r => !r.success);

  console.log(chalk.green(`  成功: ${success.length}`));
  console.log(chalk.red(`  失败: ${failed.length}`));

  if (success.length > 0) {
    console.log(chalk.bold.green('\n  已下载:'));
    for (const r of success) {
      console.log(chalk.green(`    ✓ ${r.task.clipTitle}`));
    }
  }

  if (failed.length > 0) {
    console.log(chalk.bold.red('\n  失败:'));
    for (const r of failed) {
      console.log(chalk.red(`    ✗ ${r.task.clipTitle} - ${r.error || '未知错误'}`));
    }
  }

  console.log(chalk.bold.cyan('━━━━━━━━━━━━━━━━━━━'));
  console.log('');
}

/** 创建 spinner */
export function createSpinner(text: string) {
  return ora({
    text: chalk.cyan(text),
    spinner: 'dots',
  });
}
