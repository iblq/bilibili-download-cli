import { BaseParser } from './base.js';
import { registry } from './registry.js';
import { bilibiliJson } from '../core/bilibili/client.js';
import { logger } from '../utils/log.js';
import type { VideoInfo, ClipInfo, ParseOptions } from './types.js';

class SeasonParser extends BaseParser {
  name = 'season';
  priority = 85;
  private pattern = /ss(\d+)/i;

  matches(input: string): boolean {
    return this.pattern.test(input);
  }

  validStr(input: string): string {
    return input.match(this.pattern)?.[0] || '';
  }

  async getVideoInfo(input: string, options: ParseOptions): Promise<VideoInfo> {
    const match = input.match(this.pattern);
    if (!match) throw new Error('无效的SS号');

    const ssId = match[1];
    const url = `https://api.bilibili.com/pgc/view/web/season?season_id=${ssId}`;
    const json = await bilibiliJson<any>(url, {
      headers: { Referer: 'https://www.bilibili.com/' },
    });

    const result = json?.result;
    if (!result) throw new Error('获取番剧信息失败');

    const vi: VideoInfo = {
      videoId: `ss${ssId}`,
      videoName: result.title || result.season_title,
      author: result.newest_ep?.desc || '',
      authorId: '',
      brief: result.evaluate || '',
      videoPreview: result.cover || '',
      clips: new Map(),
      isInteractive: false,
      isBangumi: true,
      aid: 0,
    };

    // 遍历所有剧集
    const episodes = result.episodes || [];
    for (let i = 0; i < episodes.length; i++) {
      const ep = episodes[i];
      const bvId = ep.bvid;
      const cid = ep.cid;

      if (!bvId) continue;

      const clip: ClipInfo = {
        avId: bvId,
        avTitle: ep.long_title || ep.short_title || `第${i + 1}集`,
        cId: cid,
        page: i + 1,
        title: ep.long_title || ep.short_title || '',
        picPreview: ep.cover || vi.videoPreview,
        upName: vi.author,
        upId: vi.authorId,
        links: new Map(),
        favTime: 0,
        cTime: 0,
        duration: 0,
        stat: { play: 0, favorite: 0, danmaku: 0 },
        availableQualities: [],
        remark: i + 1,
      };

      if (options.getVideoLink) {
        const qnList = await this.getVideoQNList(bvId, String(cid));
        for (const qn of qnList) {
          try {
            const link = await this.getVideoLink(bvId, String(cid), qn, options.videoFormat || 0);
            clip.links.set(qn, link);
          } catch {
            clip.links.set(qn, '');
          }
        }
      }

      vi.clips.set(cid, clip);
    }

    return vi;
  }
}

class EPParser extends BaseParser {
  name = 'ep';
  priority = 85;
  private pattern = /ep(\d+)/i;

  matches(input: string): boolean {
    return this.pattern.test(input);
  }

  validStr(input: string): string {
    return input.match(this.pattern)?.[0] || '';
  }

  async getVideoInfo(input: string, options: ParseOptions): Promise<VideoInfo> {
    const match = input.match(this.pattern);
    if (!match) throw new Error('无效的EP号');
    const epId = match[1];

    const url = `https://api.bilibili.com/pgc/view/web/season?ep_id=${epId}`;
    const json = await bilibiliJson<any>(url, {
      headers: { Referer: 'https://www.bilibili.com/' },
    });

    const result = json?.result;
    if (!result) throw new Error('获取剧集信息失败');

    const ep = result.episodes?.find((e: any) => e.id === parseInt(epId));
    if (!ep) throw new Error('未找到该剧集');

    const bvId = ep.bvid;
    return this.getAVDetail(bvId, options.videoFormat || 0, options.getVideoLink ?? true);
  }
}

registry.register(new SeasonParser());
registry.register(new EPParser());
