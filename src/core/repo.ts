import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { configDir } from './config.js';
import { logger } from '../utils/log.js';

export interface RepoRecord {
  /** avId-qn-page 格式的key */
  key: string;
  timestamp: number;
  outputPath: string;
}

interface RepoData {
  records: Record<string, RepoRecord>;
}

let repoData: RepoData = { records: {} };
let repoInited = false;

function repoPath(): string {
  return resolve(configDir(), 'repo.json');
}

function init(): void {
  if (repoInited) return;
  const path = repoPath();
  if (existsSync(path)) {
    try {
      repoData = JSON.parse(readFileSync(path, 'utf-8'));
    } catch {
      repoData = { records: {} };
    }
  }
  repoInited = true;
}

function save(): void {
  const dir = configDir();
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(repoPath(), JSON.stringify(repoData, null, 2), 'utf-8');
}

export function makeKey(avId: string, qn: number, page: number): string {
  return `${avId}-${qn}-p${page}`;
}

/** 检查是否在仓库中 */
export function isInRepo(key: string): boolean {
  init();
  return !!repoData.records[key];
}

/** 检查该视频(任意清晰度)是否已下载过 */
export function isDownloaded(avId: string, page: number): boolean {
  init();
  const prefix = `${avId}-`;
  const suffix = `-p${page}`;
  for (const k of Object.keys(repoData.records)) {
    if (k.startsWith(prefix) && k.endsWith(suffix)) return true;
  }
  return false;
}

/** 添加记录 */
export function addRecord(avId: string, qn: number, page: number, outputPath: string): void {
  init();
  const key = makeKey(avId, qn, page);
  repoData.records[key] = {
    key,
    timestamp: Date.now(),
    outputPath,
  };
  logger.debug('添加到仓库:', key);
  save();
}

/** 移除记录 */
export function removeRecord(key: string): boolean {
  init();
  if (repoData.records[key]) {
    delete repoData.records[key];
    save();
    return true;
  }
  return false;
}

/** 列出所有记录 */
export function listRecords(): RepoRecord[] {
  init();
  return Object.values(repoData.records).sort((a, b) => b.timestamp - a.timestamp);
}

/** 清理所有记录 */
export function clearRecords(): void {
  repoData = { records: {} };
  save();
}
