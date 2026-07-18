import { existsSync, readFileSync, writeFileSync, mkdirSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { configDir } from '../config.js';
import { request, setGlobalCookies, getGlobalCookies, getCookieString, addCookie, CookieItem } from '../api.js';
import { bilibiliRequest } from './client.js';
import { resetFingerprintState } from './client.js';
import { rsaEncrypt } from '../../utils/crypto.js';
import { logger } from '../../utils/log.js';
import { applyFingerprint } from './fingerprint.js';

const COOKIES_FILE = 'cookies.json';

interface CookieData {
  cookies: { name: string; value: string }[];
  refreshToken?: string;
  savedAt: number;
}

function cookiesPath(): string {
  return resolve(configDir(), COOKIES_FILE);
}

/** 读取本地保存的 Cookie */
export function readCookies(): CookieData | null {
  const path = cookiesPath();
  if (existsSync(path)) {
    try {
      return JSON.parse(readFileSync(path, 'utf-8'));
    } catch {
      return null;
    }
  }
  return null;
}

/** 保存 Cookie 到本地 */
export function saveCookies(cookies: CookieItem[], refreshToken?: string): void {
  const dir = configDir();
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const data: CookieData = {
    cookies,
    refreshToken,
    savedAt: Date.now(),
  };
  writeFileSync(cookiesPath(), JSON.stringify(data, null, 2), 'utf-8');
  logger.info('Cookie 已保存到', cookiesPath());
}

/** 从本地加载 Cookie 并设置到全局 */
export function loadCookiesFromFile(): boolean {
  const data = readCookies();
  if (data?.cookies?.length) {
    setGlobalCookies(data.cookies);
    logger.info('已从本地加载 Cookie');
    return true;
  }
  return false;
}

/** 检查登录状态 */
export async function checkLoginStatus(): Promise<{ loggedIn: boolean; username?: string; uid?: number }> {
  try {
    const url = 'https://api.bilibili.com/x/web-interface/nav?build=0&mobi_app=web';
    const text = await bilibiliRequest(url, {
      headers: { Referer: 'https://www.bilibili.com/' },
    });
    const data = JSON.parse(text)?.data;
    if (data?.isLogin) {
      return { loggedIn: true, username: data.uname, uid: data.wallet?.mid || data.mid };
    }
    return { loggedIn: false };
  } catch {
    return { loggedIn: false };
  }
}

/** 二维码登录：生成二维码链接 */
export async function generateQRCode(): Promise<{ qrcodeKey: string; url: string }> {
  const url = 'https://passport.bilibili.com/x/passport-login/web/qrcode/generate?source=main-web';
  const text = await request(url, {
    headers: { Referer: 'https://www.bilibili.com/' },
  });

  const data = JSON.parse(text)?.data;
  if (!data) throw new Error('生成二维码失败');

  return {
    qrcodeKey: data.qrcode_key,
    url: data.url,
  };
}

/** 轮询二维码登录状态 */
export async function pollQRCode(qrcodeKey: string): Promise<{
  status: 'pending' | 'success' | 'expired' | 'failed';
  message: string;
}> {
  const url = `https://passport.bilibili.com/x/passport-login/web/qrcode/poll?source=main-web&qrcode_key=${qrcodeKey}`;
  const text = await request(url, {
    headers: { Referer: 'https://www.bilibili.com/' },
  });

  const data = JSON.parse(text)?.data;
  if (!data) return { status: 'failed', message: '响应异常' };

  switch (data.code) {
    case 0:
      // 登录成功
      {
        const cookies = extractCookies();
        const refreshToken = data.refresh_token || '';
        saveCookies(cookies, refreshToken);
        setGlobalCookies(cookies);
        resetFingerprintState();
        return { status: 'success', message: '扫码登录成功' };
      }
    case 86038:
      return { status: 'expired', message: '二维码已过期' };
    case 86090:
      return { status: 'pending', message: '已扫码，请确认' };
    case 86101:
      return { status: 'pending', message: '等待扫码...' };
    default:
      return { status: 'failed', message: `code=${data.code}` };
  }
}

/** 账号密码登录 */
export async function loginByPassword(
  username: string,
  password: string
): Promise<{ success: boolean; message: string }> {
  try {
    // 1. 获取公钥
    const keyUrl = `https://passport.bilibili.com/x/passport-login/web/key?_=${Date.now()}`;
    const keyText = await request(keyUrl);
    const keyData = JSON.parse(keyText)?.data;
    if (!keyData) return { success: false, message: '获取加密密钥失败' };

    const hash = keyData.hash || '';
    const pubKey = keyData.key.replace(/-----BEGIN PUBLIC KEY-----/g, '')
      .replace(/-----END PUBLIC KEY-----/g, '').replace(/\n/g, '');

    // 2. RSA 加密密码
    const encryptPwd = rsaEncrypt(hash + password, `-----BEGIN PUBLIC KEY-----\n${pubKey}\n-----END PUBLIC KEY-----`);
    const encodedPwd = encodeURIComponent(encryptPwd);
    const encodedUser = encodeURIComponent(username.replace('@', '%40'));

    // 3. 尝试登录（跳过极验验证码）
    const loginUrl = 'https://passport.bilibili.com/x/passport-login/web/login';
    const params = `username=${encodedUser}&password=${encodedPwd}&keep=0&source=main_mini&go_url=https://www.bilibili.com&token=&challenge=&validate=&seccode=`;
    const text = await request(loginUrl, {
      method: 'POST',
      body: params,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Referer: 'https://www.bilibili.com/',
      },
    });

    const result = JSON.parse(text);
    if (result.code === 0) {
      const data = result.data;
      if (data.status === 2) {
        return { success: false, message: data.message || '未知错误' };
      }
      const cookies = extractCookies();
      const refreshToken = data.refresh_token || '';
      saveCookies(cookies, refreshToken);
      setGlobalCookies(cookies);
      resetFingerprintState();
      return { success: true, message: '登录成功' };
    }

    // 需要验证码
    if (result.code === -105) {
      return { success: false, message: '需要验证码，请使用扫码登录' };
    }

    return { success: false, message: result.message || '登录失败' };
  } catch (err: unknown) {
    return { success: false, message: err instanceof Error ? err.message : '登录异常' };
  }
}

/** Cookie 刷新 */
export async function refreshCookie(): Promise<boolean> {
  try {
    const data = readCookies();
    if (!data?.refreshToken) {
      logger.warn('没有可用的 refresh_token');
      return false;
    }

    const csrf = getGlobalCookies().find(c => c.name === 'bili_jct')?.value || '';

    // refresh_csrf 通常与 ac_time_value 关联
    const refreshCsrf = getGlobalCookies().find(c => c.name === 'ac_time_value')?.value || csrf;

    const url = `https://passport.bilibili.com/x/passport-login/web/cookie/refresh?csrf=${csrf}&refresh_csrf=${refreshCsrf}&source=main_web&refresh_token=${data.refreshToken}`;
    const text = await request(url, { method: 'POST' });
    const result = JSON.parse(text);

    if (result.code === 0) {
      const cookies = extractCookies();
      const newToken = result.data?.refresh_token;
      saveCookies(cookies, newToken || data.refreshToken);
      setGlobalCookies(cookies);
      resetFingerprintState();
      logger.info('Cookie 刷新成功');
      return true;
    }

    logger.warn('Cookie 刷新失败:', result.message);
    return false;
  } catch (err) {
    logger.error('Cookie 刷新异常:', err);
    return false;
  }
}

/** 退出登录 */
export async function logout(): Promise<void> {
  try {
    const csrf = getGlobalCookies().find(c => c.name === 'bili_jct')?.value || '';
    const url = `https://passport.bilibili.com/login/exit/v2`;
    const params = `biliCSRF=${csrf}`;
    await request(url, { method: 'POST', body: params, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  } catch {
    // 忽略
  }

  // 清除本地 Cookie
  setGlobalCookies([]);
  const path = cookiesPath();
  try {
    if (existsSync(path)) {
      unlinkSync(path);
    }
  } catch {
    // 忽略
  }
  resetFingerprintState();
}

/** 从当前请求中提取 Cookie */
function extractCookies(): CookieItem[] {
  // Node.js fetch 不直接暴露 cookie jar，从全局存储获取
  return getGlobalCookies();
}

/** 获取 CSRF token */
export function getCsrf(): string {
  return getGlobalCookies().find(c => c.name === 'bili_jct')?.value || '';
}
