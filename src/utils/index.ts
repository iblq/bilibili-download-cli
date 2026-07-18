export { av2bv, bv2av } from './convert.js';
export { md5, sha1, randomHex, rsaEncrypt } from './crypto.js';
export { getOS, getArch, getExeSuffix, getFFmpegOSArch } from './os.js';
export { logger, setLogLevel } from './log.js';
export { renderFilename } from './format.js';

/** 分页查询间隔（防止API限流）。ms>0 时随机 1s~3s，ms=0 时不等待 */
export async function queryDelay(_ms: number): Promise<void> {
  if (_ms <= 0) return;
  const ms = 1000 + Math.floor(Math.random() * 2000); // 1000~2999ms
  await new Promise(r => setTimeout(r, ms));
}
