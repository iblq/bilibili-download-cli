/**
 * 浏览器指纹管理
 * 模拟 B站要求的 buvid3/buvid4/b_lsid/b_nut/fingerprint 等 Cookie
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomHex } from '../../utils/crypto.js';
import { configDir } from '../config.js';
import { request, addCookie, getCookie, getCookieString } from '../api.js';
import { logger } from '../../utils/log.js';

const FINGERPRINT_FILE = 'fingerprint.json';

interface FingerprintData {
  buvid3: string;
  buvid4: string;
  b_nut: string;
  b_lsid: string;
  _uuid: string;
  i_wanna_go_back: string;
  fingerprint: string;
  buvid_fp: string;
  browser_resolution: string;
  /** 创建时间戳(秒) */
  createdAt: number;
}

const SECONDS_OF_ONE_YEAR = 60 * 60 * 24 * 365;

function fingerprintPath(): string {
  return resolve(configDir(), FINGERPRINT_FILE);
}

/** 生成全新的浏览器指纹 */
export async function generateFingerprint(): Promise<FingerprintData> {
  const currentTime = Math.floor(Date.now() / 1000);

  // 1. 从 bilibili.com 首页获取 buvid3/b_nut/bfe_id 等
  const resp = await fetch('https://www.bilibili.com/', {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:93.0) Gecko/20100101 Firefox/93.0',
    },
  });
  const setCookie = resp.headers.get('set-cookie') || '';
  const cookieMap = parseSetCookie(setCookie);

  // 2. 生成其他字段
  const b_lsid = randomHex(8) + '_' + currentTime.toString(16).toUpperCase();
  const _uuid = `${randomHex(8)}-${randomHex(4)}-${randomHex(4)}-${randomHex(4)}-${randomHex(10)}${randomHex(8)}infoc`;

  // 3. 获取 buvid4
  let buvid4 = '';
  try {
    const tempCookie = Object.entries({
      ...cookieMap,
      b_lsid,
      _uuid,
      'i-wanna-go-back': '-1',
    }).map(([k, v]) => `${k}=${v}`).join('; ');

    const r = await request('https://api.bilibili.com/x/frontend/finger/spi', {
      headers: {
        Referer: 'https://www.bilibili.com/',
        Cookie: tempCookie,
      },
    });
    buvid4 = JSON.parse(r)?.data?.b_4 || '';
  } catch (e) {
    logger.warn('获取 buvid4 失败', e);
  }

  // 4. 创建指纹数据
  const data: FingerprintData = {
    buvid3: cookieMap['buvid3'] || '',
    buvid4,
    b_nut: cookieMap['b_nut'] || String(currentTime),
    b_lsid,
    _uuid,
    i_wanna_go_back: '-1',
    fingerprint: '',
    buvid_fp: '',
    browser_resolution: '1920-1080',
    createdAt: currentTime,
  };

  // 保存
  saveFingerprint(data);
  return data;
}

/** 获取或刷新指纹 */
export async function getOrRefreshFingerprint(): Promise<FingerprintData> {
  const path = fingerprintPath();

  if (existsSync(path)) {
    try {
      const data: FingerprintData = JSON.parse(readFileSync(path, 'utf-8'));
      const currentTime = Math.floor(Date.now() / 1000);

      // 是否过期（一年）
      if (currentTime - data.createdAt > SECONDS_OF_ONE_YEAR || !data.i_wanna_go_back) {
        logger.debug('指纹已过期，重新生成');
        return generateFingerprint();
      }

      // 刷新 b_lsid（每90分钟）
      const lsidParts = data.b_lsid.split('_');
      if (lsidParts.length === 2) {
        const lsidTime = parseInt(lsidParts[1], 16);
        if (lsidTime + 5400 < currentTime) {
          data.b_lsid = randomHex(8) + '_' + currentTime.toString(16).toUpperCase();
          saveFingerprint(data);
        }
      }

      return data;
    } catch {
      // 文件损坏，重新生成
    }
  }

  return generateFingerprint();
}

/** 将指纹应用到全局 Cookie 存储 */
export async function applyFingerprint(): Promise<void> {
  const fp = await getOrRefreshFingerprint();

  for (const [key, value] of Object.entries(fp)) {
    if (value && key !== 'createdAt') {
      addCookie(key, value);
    }
  }

  logger.debug('指纹已应用:', getCookieString().slice(0, 200));
}

function saveFingerprint(data: FingerprintData): void {
  const dir = configDir();
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  writeFileSync(fingerprintPath(), JSON.stringify(data, null, 2), 'utf-8');
}

function parseSetCookie(raw: string): Record<string, string> {
  const map: Record<string, string> = {};
  const parts = raw.split(',').flatMap(p => p.split(';'));
  for (const part of parts) {
    const trimmed = part.trim();
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx > 0) {
      const key = trimmed.slice(0, eqIdx).trim();
      const value = trimmed.slice(eqIdx + 1).trim();
      if (key && value && !['Path', 'Domain', 'Expires', 'Max-Age', 'HttpOnly', 'Secure', 'SameSite'].includes(key)) {
        map[key] = value;
      }
    }
  }
  return map;
}
