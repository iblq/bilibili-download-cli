/**
 * B站风控参数生成
 * dm_img_str, dm_img_inter, dm_cover_img_str 等参数
 */
import { md5 } from '../../utils/crypto.js';

/** 生成 dm_img_list + dm_img_str + dm_img_inter + dm_cover_img_str 参数字符串 */
export function genDmImgParams(): string {
  // dm_img_list 浏览器无操作时为空数组
  const dm_img_list = '[]';

  // dm_img_str 基于 WebGL 版本信息
  const dm_img_str = b64Sub2('WebGL 1.0 (OpenGL)');

  // dm_img_inter 首请求固定格式
  const width = 1920;
  const height = 1080;
  const wh = f114(width, height);
  const of = f514(0, 0);
  const dm_img_inter = JSON.stringify({ ds: [], wh, of });

  // dm_cover_img_str 基于 WebGL 渲染器+供应商
  const dm_cover_img_str = b64Sub2('ANGLE (NVIDIA GeForce RTX 3060 Ti)Google Inc. (NVIDIA)');

  return `&dm_img_list=${encodeURIComponent(dm_img_list)}&dm_img_str=${encodeURIComponent(dm_img_str)}&dm_img_inter=${encodeURIComponent(dm_img_inter)}&dm_cover_img_str=${encodeURIComponent(dm_cover_img_str)}`;
}

/** Base64 编码后去掉最后两位 */
function b64Sub2(data: string): string {
  const b64 = Buffer.from(data, 'utf-8').toString('base64');
  return b64.slice(0, -2);
}

/** f114 辅助函数 */
function f114(a: number, b: number): [number, number, number] {
  const t = Math.floor(Math.random() * 114);
  return [2 * a + 2 * b + 3 * t, 4 * a - b + t, t];
}

/** f514 辅助函数 */
function f514(a: number, b: number): [number, number, number] {
  const t = Math.floor(Math.random() * 514);
  return [3 * a + 2 * b + t, 4 * a - 4 * b + 2 * t, t];
}
