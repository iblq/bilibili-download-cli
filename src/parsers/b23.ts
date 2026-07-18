import { BaseParser } from './base.js';
import { registry } from './registry.js';
import { bilibiliRequest } from '../core/bilibili/client.js';
import type { VideoInfo, ParseOptions } from './types.js';

class B23Parser extends BaseParser {
  name = 'b23';
  priority = 100; // 最高优先，短链接需先解析
  private pattern = /b23\.tv\/([0-9A-Za-z]+)/;

  matches(input: string): boolean {
    return this.pattern.test(input);
  }

  validStr(input: string): string {
    return input;
  }

  async getVideoInfo(input: string, options: ParseOptions): Promise<VideoInfo> {
    const match = input.match(this.pattern);
    if (!match) throw new Error('无效的b23链接');

    // 请求短链接获取真实URL
    const resp = await fetch(`https://b23.tv/${match[1]}`, { redirect: 'manual' });
    const location = resp.headers.get('location') || '';

    // 从重定向URL中提取BV号
    const bvMatch = location.match(/BV[0-9A-Za-z]{10}/);
    if (bvMatch) {
      return this.getAVDetail(bvMatch[0], options.videoFormat || 0, options.getVideoLink ?? true);
    }

    throw new Error('无法解析b23短链接');
  }
}

registry.register(new B23Parser());
