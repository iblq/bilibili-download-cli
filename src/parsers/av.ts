import { BaseParser } from './base.js';
import { registry } from './registry.js';
import { av2bv } from '../utils/convert.js';
import type { VideoInfo, ParseOptions } from './types.js';

class AVParser extends BaseParser {
  name = 'av';
  priority = 90;
  private pattern = /av(\d+)/i;

  matches(input: string): boolean {
    return this.pattern.test(input);
  }

  validStr(input: string): string {
    return input.match(this.pattern)?.[0] || '';
  }

  async getVideoInfo(input: string, options: ParseOptions): Promise<VideoInfo> {
    const match = input.match(this.pattern);
    if (!match) throw new Error('无效的AV号');
    const aid = parseInt(match[1]);
    const bvId = av2bv(aid);
    return this.getAVDetail(bvId, options.videoFormat || 0, options.getVideoLink ?? true);
  }
}

registry.register(new AVParser());
