import { createWriteStream, existsSync, statSync, mkdirSync, unlinkSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { getConfig } from './config.js';
import { logger } from '../utils/log.js';

export interface RequestOptions {
  headers?: Record<string, string>;
  method?: string;
  body?: string;
  timeout?: number;
}

export interface DownloadOptions {
  url: string;
  outputPath: string;
  headers?: Record<string, string>;
  rangeStart?: number;
  onProgress?: (downloaded: number, total: number) => void;
  signal?: AbortSignal;
}

/** 通用 HTTP 请求 */
export async function request(url: string, opts: RequestOptions = {}): Promise<string> {
  const config = getConfig();
  const headers: Record<string, string> = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:93.0) Gecko/20100101 Firefox/93.0',
    ...opts.headers,
  };

  // 注入 Cookie（来自全局CookieStore）
  if (!headers['Cookie'] && globalCookieStore.length > 0) {
    const cookieStr = globalCookieStore.map(c => `${c.name}=${c.value}`).join('; ');
    headers['Cookie'] = cookieStr;
  }

  const fetchOpts: RequestInit = {
    method: opts.method || 'GET',
    headers,
    signal: AbortSignal.timeout(opts.timeout || 30000),
  };

  if (opts.body) {
    fetchOpts.body = opts.body;
  }

  logger.debug(`[HTTP] ${opts.method || 'GET'} ${url}`);

  const resp = await fetch(url, fetchOpts);

  if (!resp.ok && resp.status !== 206) {
    throw new Error(`HTTP ${resp.status}: ${url}`);
  }

  return resp.text();
}

/** 文件下载器（支持 Range 断点续传） */
export async function downloadFile(opts: DownloadOptions): Promise<void> {
  const dir = dirname(opts.outputPath);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }

  // 检查已存在的部分文件
  let startByte = 0;
  if (existsSync(opts.outputPath)) {
    startByte = statSync(opts.outputPath).size;
  }

  const headers: Record<string, string> = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:93.0) Gecko/20100101 Firefox/93.0',
    ...opts.headers,
  };

  if (startByte > 0) {
    headers['Range'] = `bytes=${startByte}-`;
    logger.debug(`续传: ${opts.outputPath} from byte ${startByte}`);
  }

  const resp = await fetch(opts.url, {
    headers,
    signal: opts.signal || AbortSignal.timeout(600000), // 10分钟超时
  });

  if (resp.status !== 200 && resp.status !== 206) {
    throw new Error(`下载失败 HTTP ${resp.status}: ${opts.url}`);
  }

  // 计算总大小
  const contentLength = resp.headers.get('content-length');
  const totalSize = startByte + (contentLength ? parseInt(contentLength) : 0);

  // 流式写入
  const fileStream = createWriteStream(opts.outputPath, {
    flags: startByte > 0 ? 'a' : 'w',
  });

  const reader = resp.body!.getReader();

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      fileStream.write(value);
      startByte += value.length;
      opts.onProgress?.(startByte, totalSize);
    }
  } finally {
    fileStream.end();
  }
}

/** 检查 URL 是否可访问 */
export async function checkUrlValid(url: string, headers?: Record<string, string>): Promise<boolean> {
  try {
    const hdrs: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:93.0) Gecko/20100101 Firefox/93.0',
      ...headers,
    };
    const resp = await fetch(url, { method: 'HEAD', headers: hdrs, signal: AbortSignal.timeout(5000) });
    return resp.ok;
  } catch {
    return false;
  }
}

// 全局 Cookie 存储
export interface CookieItem {
  name: string;
  value: string;
}

export let globalCookieStore: CookieItem[] = [];

export function setGlobalCookies(cookies: CookieItem[]): void {
  globalCookieStore = cookies;
}

export function getGlobalCookies(): CookieItem[] {
  return globalCookieStore;
}

export function addCookie(name: string, value: string): void {
  const idx = globalCookieStore.findIndex(c => c.name === name);
  if (idx >= 0) {
    globalCookieStore[idx].value = value;
  } else {
    globalCookieStore.push({ name, value });
  }
}

export function getCookie(name: string): string | undefined {
  return globalCookieStore.find(c => c.name === name)?.value;
}

export function getCookieString(): string {
  return globalCookieStore.map(c => `${c.name}=${c.value}`).join('; ');
}
