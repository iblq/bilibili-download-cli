// 导入所有解析器（触发自注册）
import './av.js';
import './bv.js';
import './b23.js';
import './season.js';
import './favlist.js';
import './up.js';
import './channel.js';
import './cheese.js';
import './audio.js';
import './picture.js';

export { registry } from './registry.js';
export type { IParser, ParseOptions } from './registry.js';
export { BaseParser } from './base.js';
