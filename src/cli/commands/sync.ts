import { Command } from 'commander';
import chalk from 'chalk';
import { existsSync, readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { dirname, basename } from 'node:path';
import { cacheRecordPath, downloadDir, getConfig } from '../../core/config.js';

function recordPath(): string {
  return cacheRecordPath();
}

function writeRecords(records: Record[]): void {
  const path = recordPath();
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(records, null, 2), 'utf-8');
}

interface Record {
  name: string;
  upName: string;
  title: string;
  page: number;
  qn: number;
  bvId: string;
  year: string;
}

function parseFilename(name: string, path: string): Record | null {
  const m = name.match(/^(.*)-p(\d{1,2})-(\d{2,4})\.(mp4|flv|mkv|m4a)$/i);
  if (!m) return null;

  const page = parseInt(m[2]);
  const qn = parseInt(m[3]);
  let before = m[1].replace(/_repeat\d+$/i, '');

  let upTitle = before;
  const tsM = before.match(/^(.*)-(\d{6})$/);
  if (tsM) upTitle = tsM[1];

  upTitle = upTitle.replace(/^-+/, '');
  const dash = upTitle.indexOf('-');
  const upName = dash > 0 ? upTitle.slice(0, dash).trim() : upTitle.trim();
  const title = dash > 0 ? upTitle.slice(dash + 1).replace(/^-+/, '').trim() : '';

  const bv = name.match(/BV[0-9A-Za-z]{10}/);
  const yr = path.match(/\/(\d{4})\//);

  return { name, upName: upName.slice(0, 80), title: title.slice(0, 200), page, qn, bvId: bv ? bv[0] : '', year: yr ? yr[1] : '' };
}

/** 从 .lfile-video-mix-cache.json 文件提取 bili 记录 */
function syncFromCacheFile(cachePath: string): { added: number; total: number } {
  if (!existsSync(cachePath)) throw new Error(`文件不存在: ${cachePath}`);
  const cache = JSON.parse(readFileSync(cachePath, 'utf-8'));

  const paths = new Set<string>();
  for (const v of (cache.videos || [])) {
    if (v.path && v.path.toLowerCase().includes('bili')) paths.add(v.path);
  }
  for (const v of (cache.invalidFiles || [])) {
    if (v.toLowerCase().includes('bili')) paths.add(v);
  }

  const records: Record[] = [];
  for (const p of paths) {
    const r = parseFilename(basename(p), p);
    if (r) records.push(r);
  }

  const path = recordPath();
  const old: Record[] = existsSync(path) ? JSON.parse(readFileSync(path, 'utf-8')) : [];
  const oldNames = new Set(old.map(r => r.name));
  const added = records.filter(r => !oldNames.has(r.name)).length;

  writeRecords(records);
  return { added, total: records.length };
}

/** 从本地下载目录扫描 */
function syncFromLocal(): { added: number; total: number } {
  const dir = downloadDir();
  if (!existsSync(dir)) throw new Error(`下载目录不存在: ${dir}`);

  const path = recordPath();
  const old: Record[] = existsSync(path) ? JSON.parse(readFileSync(path, 'utf-8')) : [];
  const oldMap = new Map(old.map(r => [r.name, r]));
  let added = 0;

  for (const f of readdirSync(dir).filter(f => /\.(mp4|flv|mkv|m4a)$/i.test(f))) {
    if (oldMap.has(f)) continue;
    const r = parseFilename(f, '');
    if (r) { old.push(r); added++; }
  }

  writeRecords(old);
  return { added, total: old.length };
}

export const syncCommand = new Command('sync')
  .description('从外部缓存或本地下载目录同步下载记录')
  .argument('[file]', '外部 .lfile-video-mix-cache.json 路径（省略则使用 cache.syncSourcePath 或扫描下载目录）')
  .action(async (file) => {
    try {
      const sourcePath = file || getConfig().cache.syncSourcePath;
      if (sourcePath) {
        const r = syncFromCacheFile(sourcePath);
        console.log(chalk.green(`从 ${sourcePath} 同步: 新增 ${r.added} 条，总计 ${r.total} 条`));
      } else {
        const r = syncFromLocal();
        console.log(chalk.green(`从本地目录同步: 新增 ${r.added} 条，总计 ${r.total} 条`));
      }
      console.log(chalk.gray(`记录文件: ${recordPath()}`));
    } catch (err: unknown) {
      console.log(chalk.red(`同步失败: ${err instanceof Error ? err.message : String(err)}`));
    }
  });
