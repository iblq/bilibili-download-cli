/**
 * B站 API 客户端 — 统一请求入口
 * 自动处理 WBI 签名、指纹 Cookie、风控参数
 */
import { request as httpRequest, RequestOptions } from '../api.js';
import { wbiSign } from './wbi.js';
import { applyFingerprint } from './fingerprint.js';
import { genDmImgParams } from './params.js';
import { logger } from '../../utils/log.js';

let fingerprintApplied = false;

/**
 * B站 API 请求
 * @param url - API URL
 * @param opts - 请求选项
 * @param needWbi - 是否需要 WBI 签名
 * @param needDm - 是否需要风控参数
 */
export async function bilibiliRequest(
  url: string,
  opts: RequestOptions = {},
  needWbi = false,
  needDm = false
): Promise<string> {
  // 确保指纹已注入
  if (!fingerprintApplied) {
    await applyFingerprint();
    fingerprintApplied = true;
  }

  let finalUrl = url;

  // 追加风控参数（部分接口需要）
  if (needDm) {
    finalUrl += (finalUrl.includes('?') ? '' : '?') + genDmImgParams();
  }

  // WBI 签名（大部分列表/详情接口需要）
  if (needWbi) {
    finalUrl = await wbiSign(finalUrl);
  }

  const headers: Record<string, string> = {
    Referer: 'https://www.bilibili.com/',
    Origin: 'https://www.bilibili.com',
    ...opts.headers,
  };

  return httpRequest(finalUrl, { ...opts, headers });
}

/** JSON API 请求（自动解析 JSON） */
export async function bilibiliJson<T = unknown>(
  url: string,
  opts: RequestOptions = {},
  needWbi = false,
  needDm = false
): Promise<T> {
  const text = await bilibiliRequest(url, opts, needWbi, needDm);
  return JSON.parse(text) as T;
}

/** 重置指纹状态（登录/登出后调用） */
export function resetFingerprintState(): void {
  fingerprintApplied = false;
}
