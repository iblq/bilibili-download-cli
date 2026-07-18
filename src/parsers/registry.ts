import type { VideoInfo } from '../models/index.js';
import { logger } from '../utils/log.js';

/** UP主视频排序方式 */
export type UpSortOrder = 'pubdate' | 'click' | 'stow';

export interface ParseOptions {
  videoFormat?: number;
  getVideoLink?: boolean;
  pageSize?: number;
  /** UP主视频排序: pubdate(最新发布,默认) | click(最多播放) | stow(最多收藏) */
  order?: UpSortOrder;
  /** 限制下载数量，0=不限制 */
  limit?: number;
}

export interface IParser {
  name: string;
  priority: number;
  matches(input: string): boolean;
  validStr(input: string): string;
  getVideoInfo(input: string, options: ParseOptions): Promise<VideoInfo>;
  getVideoLink(avId: string, cid: string, qn: number, format: number): Promise<string>;
  getVideoLinkQN(): number;
}

class ParserRegistry {
  private parsers: IParser[] = [];

  register(parser: IParser): void {
    this.parsers.push(parser);
    this.parsers.sort((a, b) => b.priority - a.priority);
    logger.debug(`解析器注册: ${parser.name} (priority=${parser.priority})`);
  }

  match(input: string): IParser | null {
    for (const parser of this.parsers) {
      if (parser.matches(input)) {
        logger.debug(`匹配到解析器: ${parser.name}`);
        return parser;
      }
    }
    return null;
  }

  list(): { name: string; priority: number }[] {
    return this.parsers.map(p => ({ name: p.name, priority: p.priority }));
  }
}

export const registry = new ParserRegistry();
