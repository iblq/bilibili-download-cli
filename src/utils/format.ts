import type { ClipInfo } from '../models/index.js';

/**
 * 文件名模板渲染器
 *
 * 支持的占位符:
 *   avId          - BV号
 *   numAvId       - 数字AV号 (av前缀去掉)
 *   pAv           - 分P序号
 *   pAv[0-9]      - 对齐分P序号 (如 pAv3 = p001)
 *   pDisplay      - 合集序号
 *   pDisplay[0-9] - 对齐合集序号
 *   qn            - 清晰度值
 *   avTitle       - 视频标题
 *   clipTitle     - 分P标题
 *   UpName        - UP主名称
 *   UpId          - UP主ID
 *   listName      - 集合名称
 *   listOwnerName - 集合拥有者名称
 *   favTime       - 收藏时间
 *   cTime         - 发布时间
 *
 * 条件格式化:
 *   (:condition format)  条件成立时追加
 *   (!condition format)  条件不成立时追加
 */

import { av2bv, bv2av } from './convert.js';

interface FormatContext {
  clip: ClipInfo;
  qn: number;
}

function formatDate(ts: number, pattern: string): string {
  if (!ts) return '';
  const d = new Date(ts);
  const map: Record<string, string> = {
    yyyy: String(d.getFullYear()),
    yy: String(d.getFullYear()).slice(-2),
    MM: String(d.getMonth() + 1).padStart(2, '0'),
    dd: String(d.getDate()).padStart(2, '0'),
    HH: String(d.getHours()).padStart(2, '0'),
    mm: String(d.getMinutes()).padStart(2, '0'),
    ss: String(d.getSeconds()).padStart(2, '0'),
  };
  return pattern.replace(/yyyy|yy|MM|dd|HH|mm|ss/g, matched => map[matched] || matched);
}

export function renderFilename(
  template: string,
  clip: ClipInfo,
  qn: number,
  favTimePattern = 'yyyy-MM-dd',
  cTimePattern = 'yyyy-MM-dd'
): string {
  const ctx: FormatContext = { clip, qn };
  const numAvId = clip.avId.startsWith('BV') ? String(bv2av(clip.avId)).replace('av', '') : clip.avId.replace(/^av/i, '');

  // 占位符替换表
  const replacements: Record<string, string> = {
    avId: clip.avId,
    numAvId,
    qn: String(qn),
    avTitle: sanitizeFilename(clip.avTitle),
    clipTitle: sanitizeFilename(clip.title),
    UpName: sanitizeFilename(clip.upName),
    UpId: clip.upId,
    listName: sanitizeFilename(clip.listName || ''),
    listOwnerName: sanitizeFilename(clip.listOwnerName || ''),
    favTime: formatDate(clip.favTime, favTimePattern),
    cTime: formatDate(clip.cTime, cTimePattern),
  };

  // 处理 pAv 对齐 (如 pAv3)
  let result = template.replace(/pAv(\d)?/g, (_match, digits) => {
    const p = clip.page;
    if (digits) {
      return `p${String(p).padStart(parseInt(digits), '0')}`;
    }
    return `p${p}`;
  });

  // 处理 pDisplay 对齐 (如 pDisplay3)
  result = result.replace(/pDisplay(\d)?/g, (_match, digits) => {
    const p = clip.remark >= 0 ? clip.remark : clip.page;
    if (digits) {
      return `pn${String(p).padStart(parseInt(digits), '0')}`;
    }
    return `pn${p}`;
  });

  // 处理条件格式化 (先处理条件，因为内部可能含有尚未替换的占位符)
  result = result.replace(/\(([:!])([a-zA-Z_]\w*)\s+([^)]+)\)/g, (_match, op: string, cond: string, fmt: string) => {
    const conditionMet = checkCondition(cond, ctx);
    if (op === ':' && conditionMet) return sanitizeFilename(fmt);
    if (op === '!' && !conditionMet) return sanitizeFilename(fmt);
    return '';
  });

  result = result.replace(/\[([:!])([a-zA-Z_]\w*)\s+([^\]]+)\]/g, (_match, op: string, cond: string, fmt: string) => {
    const conditionMet = checkCondition(cond, ctx);
    if (op === ':' && conditionMet) return sanitizeFilename(fmt);
    if (op === '!' && !conditionMet) return sanitizeFilename(fmt);
    return '';
  });

  // 替换普通占位符
  for (const [key, value] of Object.entries(replacements)) {
    result = result.replace(new RegExp(key, 'g'), value);
  }

  return result.trim();
}

function checkCondition(cond: string, ctx: FormatContext): boolean {
  switch (cond) {
    case 'listName': return !!ctx.clip.listName;
    case 'cTime': return ctx.clip.cTime > 0;
    case 'favTime': return ctx.clip.favTime > 0;
    default: return false;
  }
}

function sanitizeFilename(name: string): string {
  return name.replace(/[<>:"/\\|?*]/g, '_').replace(/\s+/g, ' ').trim();
}
