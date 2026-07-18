import { BaseParser } from './base.js';
import { registry } from './registry.js';
import { bilibiliJson } from '../core/bilibili/client.js';
import type { VideoInfo, ClipInfo, ParseOptions } from './types.js';

// AU 音频 (music service)
class AUParser extends BaseParser {
  name = 'audio-au';
  priority = 80;
  private pattern = /au(\d+)/i;

  matches(input: string): boolean {
    return this.pattern.test(input);
  }

  validStr(input: string): string {
    return input.match(this.pattern)?.[0] || '';
  }

  async getVideoInfo(input: string, options: ParseOptions): Promise<VideoInfo> {
    const match = input.match(this.pattern);
    if (!match) throw new Error('无效的AU号');
    const auId = match[1];

    const url = `https://www.bilibili.com/audio/music-service-c/web/song/info?sid=${auId}`;
    const json = await bilibiliJson<any>(url, {
      headers: { Referer: 'https://www.bilibili.com/audio/' },
    });
    const data = json?.data;
    if (!data) throw new Error('获取音频信息失败');

    const vi: VideoInfo = {
      videoId: `au${auId}`,
      videoName: data.title,
      author: data.author || data.uname,
      authorId: String(data.uid || ''),
      brief: data.intro || '',
      videoPreview: data.cover || '',
      clips: new Map(),
      isInteractive: false,
      isBangumi: false,
      aid: 0,
    };

    const clip: ClipInfo = {
      avId: `au${auId}`,
      avTitle: data.title,
      cId: parseInt(auId),
      page: 1,
      title: data.title,
      picPreview: vi.videoPreview,
      upName: vi.author,
      upId: vi.authorId,
      links: new Map(),
      favTime: 0,
      cTime: (data.passtime || 0) * 1000,
      duration: 0,
      stat: { play: 0, favorite: 0, danmaku: 0 },
      availableQualities: [],
      remark: -1,
    };

    if (options.getVideoLink) {
      for (const qn of [3, 2, 1, 0]) {
        const audioUrl = `https://www.bilibili.com/audio/music-service-c/url?songid=${auId}&privilege=2&quality=${qn}&mid=&platform=web`;
        const r = await bilibiliJson<any>(audioUrl);
        const link = r?.data?.cdns?.[0];
        if (link) {
          clip.links.set(qn, link);
        }
      }
    }

    vi.clips.set(parseInt(auId), clip);
    return vi;
  }
}

// AM 音频合集
class AMParser extends BaseParser {
  name = 'audio-am';
  priority = 80;
  private pattern = /am(\d+)/i;

  matches(input: string): boolean {
    return this.pattern.test(input);
  }

  validStr(input: string): string {
    return input.match(this.pattern)?.[0] || '';
  }

  async getVideoInfo(input: string, options: ParseOptions): Promise<VideoInfo> {
    const match = input.match(this.pattern);
    if (!match) throw new Error('无效的AM号');
    const amId = match[1];

    const url = `https://www.bilibili.com/audio/music-service-c/web/song/of-menu?sid=${amId}&pn=1&ps=100`;
    const json = await bilibiliJson<any>(url, {
      headers: { Referer: 'https://www.bilibili.com/audio/' },
    });

    const data = json?.data;
    const list = data?.data || [];
    const menu = data?.menuInfo || {};

    const vi: VideoInfo = {
      videoId: `am${amId}`,
      videoName: menu.title || '音频合集',
      author: menu.uname || '',
      authorId: String(menu.uid || ''),
      brief: menu.intro || '',
      videoPreview: menu.cover || '',
      clips: new Map(),
      isInteractive: false,
      isBangumi: false,
      aid: 0,
    };

    let idx = 1;
    for (const song of list) {
      const auId = song.id || song.sid;
      const clip: ClipInfo = {
        avId: `au${auId}`,
        avTitle: song.title,
        cId: auId,
        page: idx,
        title: song.title,
        picPreview: song.cover || vi.videoPreview,
        upName: song.author || vi.author,
        upId: String(song.uid || ''),
        links: new Map(),
        favTime: 0,
        cTime: 0,
        duration: 0,
        stat: { play: 0, favorite: 0, danmaku: 0 },
        availableQualities: [],
        remark: idx,
      };
      vi.clips.set(auId, clip);
      idx++;
    }

    return vi;
  }
}

registry.register(new AUParser());
registry.register(new AMParser());
