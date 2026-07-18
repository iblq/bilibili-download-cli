/**
 * B站 WBI 签名算法
 * 参考: https://github.com/SocialSisterYi/bilibili-API-collect/blob/master/docs/misc/sign/wbi.md
 */
import { md5 } from '../../utils/crypto.js';
import { request, getGlobalCookies } from '../api.js';
import { logger } from '../../utils/log.js';

// mixin 密钥的提取位置
const MIXIN_KEY_INDICES = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35,
  27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13,
  37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4,
  22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52,
];

let wbiKeyRaw: string | null = null;

/** 获取 WBI 密钥对 */
async function fetchWbiKeys(): Promise<string> {
  if (wbiKeyRaw) return wbiKeyRaw;

  const resp = await request('https://api.bilibili.com/x/web-interface/nav', {
    headers: {
      Referer: 'https://www.bilibili.com/',
    },
  });
  const data = JSON.parse(resp);
  const wbiImg = data?.data?.wbi_img;
  if (!wbiImg) throw new Error('获取 WBI 密钥失败');

  const imgUrl: string = wbiImg.img_url;
  const subUrl: string = wbiImg.sub_url;

  const imgKey = imgUrl.split('/').pop()!.split('.')[0];
  const subKey = subUrl.split('/').pop()!.split('.')[0];

  wbiKeyRaw = imgKey + subKey;
  logger.debug('WBI 密钥:', wbiKeyRaw);
  return wbiKeyRaw;
}

/** 提取 mixin key（取前32位） */
function getMixinKey(raw: string): string {
  return MIXIN_KEY_INDICES.slice(0, 32).map(i => raw[i]).join('');
}

/** 对 URL 进行 WBI 签名 */
export async function wbiSign(url: string): Promise<string> {
  const rawKey = await fetchWbiKeys();
  const mixinKey = getMixinKey(rawKey);

  const urlObj = new URL(url);
  const wts = String(Math.floor(Date.now() / 1000));
  urlObj.searchParams.set('wts', wts);

  // 参数排序
  const sortedParams = [...urlObj.searchParams.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');

  const signStr = sortedParams + mixinKey;
  const wRid = md5(signStr);

  urlObj.searchParams.set('w_rid', wRid);
  return urlObj.toString();
}
