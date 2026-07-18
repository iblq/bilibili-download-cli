import { select, checkbox } from '@inquirer/prompts';
import { getQualityLabel } from '../../models/index.js';
import type { ClipInfo } from '../../models/index.js';
import chalk from 'chalk';

export async function promptQuality(clip: ClipInfo): Promise<number> {
  const qualities = clip.availableQualities;
  if (qualities.length === 0) return 32; // 默认480P

  const choices = qualities.map(q => ({
    name: `${chalk.cyan(getQualityLabel(q.qn))}${q.requiresLogin ? chalk.yellow(' (需登录)') : ''}`,
    value: q.qn,
  }));

  return select({
    message: `选择清晰度 - ${clip.avTitle.slice(0, 40)}`,
    choices,
  });
}

export async function promptPages(clips: ClipInfo[]): Promise<ClipInfo[]> {
  const choices = [
    { name: chalk.green('全选'), value: '__all__' },
    ...clips.map(c => ({
      name: `P${c.page} ${c.title.slice(0, 50)}`,
      value: c.cId,
    })),
  ];

  const selected = await checkbox<number | string>({
    message: '选择要下载的分P (空格选择，回车确认):',
    choices,
  });

  const hasAll = selected.includes('__all__');
  if (hasAll) return clips;
  return clips.filter(c => selected.includes(c.cId));
}

/** 解析清晰度字符串为 qn 值 */
export function resolveQualityCode(input: string): number | null {
  const str = input.toUpperCase();

  const map: Record<string, number> = {
    '8K': 127,
    'HDR': 125,
    '4K': 120,
    '1080P60': 116,
    '1080P+': 112,
    '1080P': 80,
    '720P60': 74,
    '720P': 64,
    '480P': 32,
    '320P': 16,
  };

  if (map[str]) return map[str];

  const num = parseInt(input);
  if (!isNaN(num)) return num;

  return null;
}
