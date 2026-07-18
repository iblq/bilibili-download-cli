import { BaseParser } from './base.js';
import { registry } from './registry.js';
import type { VideoInfo, ParseOptions } from './types.js';

class BVParser extends BaseParser {
  name = 'bv';
  priority = 90;
  private pattern = /BV[0-9A-Za-z]{10}/;

  matches(input: string): boolean {
    return this.pattern.test(input);
  }

  validStr(input: string): string {
    return input.match(this.pattern)?.[0] || '';
  }

  async getVideoInfo(input: string, options: ParseOptions): Promise<VideoInfo> {
    const match = input.match(this.pattern);
    if (!match) throw new Error('无效的BV号');
    return this.getAVDetail(match[0], options.videoFormat || 0, options.getVideoLink ?? true);
  }
}

registry.register(new BVParser());
