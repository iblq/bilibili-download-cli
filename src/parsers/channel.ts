import { BaseParser } from './base.js';
import { registry } from './registry.js';
import { bilibiliJson } from '../core/bilibili/client.js';
import { getConfig } from '../core/config.js';
import { logger, queryDelay } from '../utils/index.js';
import type { VideoInfo, ClipInfo, ParseOptions } from './types.js';

class ChannelParser extends BaseParser {
  name = 'channel';
  priority = 80;
  private pattern = /space\.bilibili\.com\/(\d+)\/channel\/collectiondetail\?sid=(\d+)/;

  matches(input: string): boolean {
    return this.pattern.test(input);
  }

  validStr(input: string): string {
    const match = input.match(this.pattern);
    return match ? `channel-${match[1]}-${match[2]}` : '';
  }

  async getVideoInfo(input: string, options: ParseOptions): Promise<VideoInfo> {
    const match = input.match(this.pattern);
    if (!match) throw new Error('无效的合集链接');
    const mid = match[1];
    const sid = match[2];

    const vi: VideoInfo = {
      videoId: `channel-${sid}`,
      videoName: '合集',
      author: '',
      authorId: mid,
      brief: '',
      videoPreview: '',
      clips: new Map(),
      isInteractive: false,
      isBangumi: false,
      aid: 0,
    };

    const pageSize = options.pageSize || 30;
    let page = 1;
    let allClips: ClipInfo[] = [];

    while (true) {
      const url = `https://api.bilibili.com/x/polymer/space/seasons_archives_list?mid=${mid}&season_id=${sid}&page_num=${page}&page_size=${pageSize}`;
      const json = await bilibiliJson<any>(url, {
        headers: { Referer: 'https://space.bilibili.com/' },
      });

      const archives = json?.data?.archives;
      if (!archives || archives.length === 0) break;

      // 更新合集信息
      if (page === 1 && json?.data?.meta) {
        vi.videoName = json.data.meta.name;
        vi.videoPreview = json.data.meta.cover || '';
      }

      for (let i = 0; i < archives.length; i++) {
        const arch = archives[i];
        const bvId = arch.bvid;
        const clip: ClipInfo = {
          avId: bvId,
          avTitle: arch.title,
          cId: 0,
          page: i + 1,
          title: arch.title,
          picPreview: arch.pic || '',
          upName: vi.author,
          upId: mid,
          listName: vi.videoName,
          links: new Map(),
          favTime: 0,
          cTime: (arch.pubdate || 0) * 1000,
          duration: 0,
          stat: { play: arch.stat?.view || 0, favorite: arch.stat?.favorite || 0, danmaku: arch.stat?.danmaku || 0 },
          availableQualities: [],
          remark: allClips.length + 1,
        };
        allClips.push(clip);
      }

      const total = json?.data?.page?.total || 0;
      if (page * pageSize >= total) break;
      page++;

      // 查询间隔
      await queryDelay(getConfig().download.period.betweenQuery);
    }

    // 获取每个视频的cid
    for (const clip of allClips) {
      try {
        const pageUrl = `https://api.bilibili.com/x/player/pagelist?bvid=${clip.avId}&jsonp=jsonp`;
        const pageJson = await bilibiliJson<{ data: Array<{ cid: number; page: number }> }>(pageUrl);
        const pages = pageJson?.data || [];
        if (pages.length > 0) {
          clip.cId = pages[0].cid;
          clip.page = pages[0].page;
          vi.clips.set(clip.cId, clip);
        }
      } catch {
        // 跳过无效视频
      }
    }

    return vi;
  }
}

// 频道系列（series）
class ChannelSeriesParser extends BaseParser {
  name = 'channel-series';
  priority = 78;
  private pattern = /space\.bilibili\.com\/(\d+)\/channel\/seriesdetail\?sid=(\d+)/;

  matches(input: string): boolean {
    return this.pattern.test(input);
  }

  validStr(input: string): string {
    const match = input.match(this.pattern);
    return match ? `series-${match[1]}-${match[2]}` : '';
  }

  async getVideoInfo(input: string, options: ParseOptions): Promise<VideoInfo> {
    const match = input.match(this.pattern);
    if (!match) throw new Error('无效的系列链接');
    const mid = match[1];
    const sid = match[2];

    const url = `https://api.bilibili.com/x/series/archives?mid=${mid}&series_id=${sid}&pn=1&ps=100&only_normal=true`;
    const json = await bilibiliJson<any>(url, {
      headers: { Referer: 'https://space.bilibili.com/' },
    });

    const archives = json?.data?.archives || [];
    const meta = json?.data?.meta || {};

    const vi: VideoInfo = {
      videoId: `series-${sid}`,
      videoName: meta.name || '系列',
      author: meta.creator || '',
      authorId: mid,
      brief: meta.description || '',
      videoPreview: meta.cover || '',
      clips: new Map(),
      isInteractive: false,
      isBangumi: false,
      aid: 0,
    };

    for (let i = 0; i < archives.length; i++) {
      const arch = archives[i];
      const clip: ClipInfo = {
        avId: arch.bvid,
        avTitle: arch.title,
        cId: 0,
        page: i + 1,
        title: arch.title,
        picPreview: arch.pic || '',
        upName: vi.author,
        upId: mid,
        listName: vi.videoName,
        links: new Map(),
        favTime: 0,
        cTime: (arch.pubdate || 0) * 1000,
        duration: 0,
        stat: { play: arch.stat?.view || 0, favorite: arch.stat?.favorite || 0, danmaku: arch.stat?.danmaku || 0 },
        availableQualities: [],
        remark: i + 1,
      };
      vi.clips.set(i + 1, clip);
    }

    return vi;
  }
}

registry.register(new ChannelParser());
registry.register(new ChannelSeriesParser());
