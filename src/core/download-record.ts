/**
 * 下载记录模块 — 索引化查重，O(1) 级速度
 *
 * 多角度匹配：
 * 1. 本地文件存在
 * 2. BV号精确匹配（O(1) 哈希表）
 * 3. UP名前缀索引 → 标题相似度
 * 4. UP名前缀索引 → 同分P+同QN
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { cacheRecordPath, downloadDir } from './config.js';
import type { ClipInfo } from '../models/index.js';
import { logger } from '../utils/log.js';

interface HistoryRecord {
  name: string;
  upName: string;
  title: string;
  page: number;
  qn: number;
  bvId: string;
  year: string;
}

// 索引结构
let bvIndex: Map<string, HistoryRecord[]> = new Map();
let upIndex: Map<string, HistoryRecord[]> = new Map();
let totalCount = 0;
let loaded = false;

function recordPath(): string {
  return cacheRecordPath();
}

function buildIndex(recs: HistoryRecord[]): void {
  bvIndex.clear();
  upIndex.clear();
  for (const r of recs) {
    if (r.bvId) {
      const arr = bvIndex.get(r.bvId) || [];
      arr.push(r);
      bvIndex.set(r.bvId, arr);
    }
    if (r.upName) {
      // 前缀索引：取前2个字符
      const key = r.upName.slice(0, 2).toLowerCase();
      const arr = upIndex.get(key) || [];
      arr.push(r);
      upIndex.set(key, arr);
    }
  }
  totalCount = recs.length;
  logger.debug(`索引构建: BV=${bvIndex.size} UP前缀=${upIndex.size} 总计=${totalCount}`);
}

function loadRecords(): void {
  if (loaded) return;
  const path = recordPath();
  if (existsSync(path)) {
    try {
      const recs: HistoryRecord[] = JSON.parse(readFileSync(path, 'utf-8'));
      buildIndex(recs);
    } catch { /* ignore */ }
  }
  loaded = true;
}

export function reloadRecords(): void {
  loaded = false;
  loadRecords();
}

/** 归一化文本用于比较 */
function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9一-鿿]/g, '');
}

/** 快速文本相似度 */
function similar(a: string, b: string): number {
  if (a === b) return 1;
  if (a.includes(b) || b.includes(a)) return 0.9;
  const na = normalize(a);
  const nb = normalize(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) return 0.85;
  let overlap = 0;
  for (let i = 0; i < na.length && i < nb.length; i++) {
    if (na[i] === nb[i]) overlap++;
  }
  return overlap / Math.max(na.length, nb.length);
}

/** 获取候选记录（UP名前缀匹配的子集） */
function getCandidates(upName: string): HistoryRecord[] {
  if (!upName) return [];
  const key = upName.slice(0, 2).toLowerCase();
  // 一次索引未命中则尝试更长前缀
  return upIndex.get(key) || [];
}

/** 多角度检查是否已下载 */
export function isAlreadyDownloaded(clip: ClipInfo): boolean {
  loadRecords();
  if (totalCount === 0) return false;

  const bvId = clip.avId || '';
  const upName = clip.upName || '';
  const avTitle = clip.avTitle || '';

  // 1. BV号 O(1) 精确匹配
  if (bvId) {
    const bvRecs = bvIndex.get(bvId);
    if (bvRecs && bvRecs.some(r => r.page === clip.page || r.page === 0)) {
      return true;
    }
  }

  // 2. UP名前缀索引 → 候选集 → 相似度匹配
  const candidates = getCandidates(upName);
  if (candidates.length > 0) {
    for (const r of candidates) {
      const upSim = similar(upName, r.upName);
      if (upSim < 0.7) continue;

      // 标题匹配
      if (avTitle && r.title) {
        if (similar(avTitle, r.title) > 0.75) return true;
      }

      // 同分P+同QN
      if (r.page === clip.page && getClipQn(clip) > 0 && r.qn === getClipQn(clip)) return true;
    }
  }

  return false;
}

/** 检查本地下载目录 */
export function fileExistsInOutput(clip: ClipInfo, qn: number): boolean {
  const dir = downloadDir();
  if (!existsSync(dir)) return false;

  const exact = resolve(dir, `${clip.avId}-${qn}-p${clip.page}.mp4`);
  if (existsSync(exact)) return true;

  try {
    const prefix = `${clip.avId}-`;
    const suffix = `-p${clip.page}.`;
    return readdirSync(dir).some(f => f.startsWith(prefix) && f.includes(suffix));
  } catch { return false; }
}

export function isDownloaded(clip: ClipInfo, qn?: number): boolean {
  if (fileExistsInOutput(clip, qn || getClipQn(clip))) return true;
  return isAlreadyDownloaded(clip);
}

function getClipQn(clip: ClipInfo): number {
  return clip.links.size > 0 ? Math.max(...clip.links.keys()) : 0;
}
