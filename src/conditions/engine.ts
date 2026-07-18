import { existsSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';
import type { ClipInfo, BatchTask } from '../models/index.js';
import { isDownloaded } from '../core/download-record.js';
import { logger } from '../utils/log.js';
import type { Condition, ConditionGroup, ConditionSet } from './types.js';

const VALID_LEFT = new Set(['_', 'page', 'bv', 'favTime', 'cTime', 'duration', 'play', 'favorite', 'danmaku', 'avTitle', 'clipTitle']);
const VALID_OPERATOR = new Set([':', '!', '<', '>']);

/** 解析条件表达式字符串 */
export function parseCondition(expr: string): Condition {
  // 格式: left operator right
  const match = expr.match(/^([^:!<>]+)([:!<>])(.+)$/);
  if (!match) throw new Error(`非法表达式: ${expr}`);

  const left = match[1].trim();
  const operator = match[2].trim() as Condition['operator'];
  const right = match[3].trim();

  if (!VALID_LEFT.has(left)) throw new Error(`不支持的左值: ${left}`);
  if (!VALID_OPERATOR.has(operator)) throw new Error(`不支持的操作符: ${operator}`);

  return { left: left as Condition['left'], operator, right };
}

/** 匹配单个条件 */
export function matchCondition(condition: Condition, clip: ClipInfo, page: number): boolean {
  const { left, operator, right } = condition;

  switch (left) {
    case '_':
      if (operator === ':') return matchUnderline(right, clip, page);
      if (operator === '!') return !matchUnderline(right, clip, page);
      throw new Error(`_ 不支持操作符: ${operator}`);

    case 'page': {
      const expected = parseInt(right);
      if (operator === ':') return expected === page;
      if (operator === '>') return page > expected;
      if (operator === '<') return page < expected;
      throw new Error(`page 不支持操作符: ${operator}`);
    }

    case 'bv':
      if (operator === ':') return clip.avId === right;
      throw new Error(`bv 不支持操作符: ${operator}`);

    case 'favTime':
      if (clip.favTime === 0) return false;
      return compareDate(clip.favTime, right, operator);

    case 'cTime':
      if (clip.cTime === 0) return false;
      return compareDate(clip.cTime, right, operator);

    case 'duration': {
      const expected = parseDurationSeconds(right);
      if (operator === ':') return clip.duration === expected;
      if (operator === '>') return clip.duration > expected;
      if (operator === '<') return clip.duration < expected;
      throw new Error(`duration 不支持操作符: ${operator}`);
    }

    case 'play':
      return compareNumber(clip.stat.play, right, operator);
    case 'favorite':
      return compareNumber(clip.stat.favorite, right, operator);
    case 'danmaku':
      return compareNumber(clip.stat.danmaku, right, operator);

    case 'avTitle':
      if (operator === ':') return new RegExp(right).test(clip.avTitle);
      if (operator === '!') return !new RegExp(right).test(clip.avTitle);
      throw new Error(`avTitle 仅支持 : 或 !`);

    case 'clipTitle':
      if (operator === ':') return new RegExp(right).test(clip.title);
      if (operator === '!') return !new RegExp(right).test(clip.title);
      throw new Error(`clipTitle 仅支持 : 或 !`);

    default:
      return false;
  }
}

/** 解析时长格式为秒数，支持 "mm:ss" 或纯数字秒 */
function parseDurationSeconds(input: string): number {
  const parts = input.split(':');
  if (parts.length === 3) {
    return parseInt(parts[0]) * 3600 + parseInt(parts[1]) * 60 + parseInt(parts[2]);
  }
  if (parts.length === 2) {
    return parseInt(parts[0]) * 60 + parseInt(parts[1]);
  }
  return parseInt(input) || 0;
}

/** 比较数字字段（播放量、收藏量等，支持千分位简写如 1w=10000） */
function compareNumber(value: number, right: string, operator: string): boolean {
  const expected = parseNumberAbbr(right);
  if (operator === ':') return value === expected;
  if (operator === '>') return value > expected;
  if (operator === '<') return value < expected;
  throw new Error(`数字字段不支持操作符: ${operator}`);
}

/** 解析带单位的数字，如 1w → 10000, 1000 → 1000 */
function parseNumberAbbr(input: string): number {
  const match = input.match(/^(\d+(?:\.\d+)?)(w|万|k)?$/);
  if (!match) return parseInt(input) || 0;
  const num = parseFloat(match[1]);
  const unit = match[2];
  if (unit === 'w' || unit === '万') return Math.round(num * 10000);
  if (unit === 'k') return Math.round(num * 1000);
  return Math.round(num);
}

function matchUnderline(right: string, clip: ClipInfo, _page: number): boolean {
  if (right === '_') return true;
  if (right === 'downloaded') {
    return isDownloaded(clip);
  }
  throw new Error(`不合法的 _ 表达式: _:${right}`);
}

function compareDate(ts: number, dateStr: string, operator: string): boolean {
  const target = new Date(dateStr).getTime();
  if (isNaN(target)) return false;
  if (operator === '>') return ts > target;
  if (operator === '<') return ts < target;
  return false;
}

/** 匹配条件组（AND） */
export function matchGroup(group: ConditionGroup, clip: ClipInfo, page: number): boolean {
  return group.every(c => matchCondition(c, clip, page));
}

/** 匹配条件集（OR of AND） */
export function matchSet(set: ConditionSet, clip: ClipInfo, page: number): boolean {
  if (set.length === 0) return true; // 无条件 = 全部通过
  return set.some(group => matchGroup(group, clip, page));
}

/** 解析 YAML 批量配置文件 */
export function parseBatchConfig(filePath: string): BatchTask[] {
  if (!existsSync(filePath)) {
    throw new Error(`批量配置文件不存在: ${filePath}`);
  }

  const content = readFileSync(filePath, 'utf-8');
  const yaml = parse(content) as any;
  const tasks: BatchTask[] = [];

  for (const item of yaml.tasks || []) {
    const stopConditions = (item.stop || []).map((group: string[]) =>
      group.map(c => typeof c === 'string' ? parseCondition(c) : c)
    );
    const downloadConditions = (item.download || []).map((group: string[]) =>
      group.map(c => typeof c === 'string' ? parseCondition(c) : c)
    );

    tasks.push({
      url: item.url,
      remark: item.remark,
      stopConditions,
      downloadConditions,
      includeBoundsBV: item.settings?.includeBoundsBV ?? false,
      alertAfterComplete: item.settings?.alertAfterComplete ?? true,
      startPage: item.settings?.startPage ?? 1,
    });
  }

  return tasks;
}
