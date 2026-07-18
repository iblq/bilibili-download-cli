import { BaseParser } from './base.js';
import { registry } from './registry.js';
import { bilibiliJson } from '../core/bilibili/client.js';
import type { VideoInfo, ClipInfo, ParseOptions } from './types.js';

class CheeseSSParser extends BaseParser {
  name = 'cheese-ss';
  priority = 80;
  private pattern = /cheese\.bilibili\.com\/season\/(\d+)/;

  matches(input: string): boolean {
    return this.pattern.test(input);
  }

  validStr(input: string): string {
    const match = input.match(this.pattern);
    return match ? `cheese-ss-${match[1]}` : '';
  }

  async getVideoInfo(input: string, options: ParseOptions): Promise<VideoInfo> {
    const match = input.match(this.pattern);
    if (!match) throw new Error('无效的课程链接');
    const seasonId = match[1];

    const url = `https://api.bilibili.com/pugv/view/web/season?season_id=${seasonId}`;
    const json = await bilibiliJson<any>(url, {
      headers: { Referer: 'https://www.bilibili.com/cheese/' },
    });

    const data = json?.data;
    if (!data) throw new Error('获取课程信息失败');

    const vi: VideoInfo = {
      videoId: `cheese-ss-${seasonId}`,
      videoName: data.title || '',
      author: data.up_info?.uname || '',
      authorId: String(data.up_info?.mid || ''),
      brief: data.subtitle || '',
      videoPreview: data.cover || '',
      clips: new Map(),
      isInteractive: false,
      isBangumi: false,
      aid: 0,
    };

    const episodes = data.episodes || data.modules?.[0]?.data || [];
    for (let i = 0; i < episodes.length; i++) {
      const ep = episodes[i];
      const bvId = ep.bvid;
      if (!bvId) continue;

      const clip: ClipInfo = {
        avId: bvId,
        avTitle: ep.title,
        cId: ep.cid || ep.id,
        page: ep.page || i + 1,
        title: ep.title,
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
      vi.clips.set(clip.cId, clip);
    }

    return vi;
  }
}

class CheeseEPParser extends BaseParser {
  name = 'cheese-ep';
  priority = 80;
  private pattern = /cheese\.bilibili\.com\/episode\/(\d+)/;

  matches(input: string): boolean {
    return this.pattern.test(input);
  }

  validStr(input: string): string {
    const match = input.match(this.pattern);
    return match ? `cheese-ep-${match[1]}` : '';
  }

  async getVideoInfo(input: string, options: ParseOptions): Promise<VideoInfo> {
    const match = input.match(this.pattern);
    if (!match) throw new Error('无效的课程集链接');
    const epId = match[1];

    const url = `https://api.bilibili.com/pugv/view/web/ep/list?ep_id=${epId}`;
    const json = await bilibiliJson<any>(url, {
      headers: { Referer: 'https://www.bilibili.com/cheese/' },
    });

    const data = json?.data;
    if (!data || !data.episodes?.length) throw new Error('获取课程集信息失败');

    const ep = data.episodes[0];
    return this.getAVDetail(ep.bvid || ep.bv_id, options.videoFormat || 0, options.getVideoLink ?? true);
  }
}

registry.register(new CheeseSSParser());
registry.register(new CheeseEPParser());
