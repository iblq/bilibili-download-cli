import { BaseParser } from './base.js';
import { registry } from './registry.js';
import { bilibiliJson } from '../core/bilibili/client.js';
import { getConfig } from '../core/config.js';
import { logger, queryDelay } from '../utils/index.js';
import type { VideoInfo, ClipInfo, ParseOptions } from './types.js';

/** 解析B站时长格式（mm:ss 或 ss）为秒数 */
function parseDuration(length: string): number {
  if (!length) return 0;
  const parts = length.split(':');
  if (parts.length === 3) {
    return parseInt(parts[0]) * 3600 + parseInt(parts[1]) * 60 + parseInt(parts[2]);
  }
  if (parts.length === 2) {
    return parseInt(parts[0]) * 60 + parseInt(parts[1]);
  }
  return parseInt(parts[0]) || 0;
}

/** 从URL中提取查询参数 */
function extractQueryParam(url: string, param: string): string {
  try {
    const u = new URL(url);
    return u.searchParams.get(param) || '';
  } catch {
    const match = url.match(new RegExp(`[?&]${param}=([^&]*)`));
    return match ? decodeURIComponent(match[1]) : '';
  }
}

class UPAllParser extends BaseParser {
  name = 'up-all';
  priority = 80;
  // 匹配 /video 和 /search/video 两种URL格式
  private pattern = /space\.bilibili\.com\/(\d+)\/(?:search\/)?video/;

  matches(input: string): boolean {
    return this.pattern.test(input);
  }

  validStr(input: string): string {
    const match = input.match(this.pattern);
    return match ? `up:${match[1]}` : '';
  }

  async getVideoInfo(input: string, options: ParseOptions): Promise<VideoInfo> {
    const match = input.match(this.pattern);
    if (!match) throw new Error('无效的UP主链接');
    const mid = match[1];

    const pageSize = options.pageSize || 30;
    // 优先 CLI参数 > URL中的order参数 > 默认pubdate
    const urlOrder = extractQueryParam(input, 'order');
    const validOrders = ['pubdate', 'click', 'stow'];
    const order = options.order || (validOrders.includes(urlOrder) ? urlOrder : undefined) || 'pubdate';
    const limit = options.limit || 0;
    let page = 1;
    const allClips: ClipInfo[] = [];

    const orderLabels: Record<string, string> = {
      pubdate: '最新发布',
      click: '最多播放',
      stow: '最多收藏',
    };

    // 先获取UP主信息
    const infoUrl = `https://api.bilibili.com/x/space/wbi/acc/info?mid=${mid}`;
    const infoJson = await bilibiliJson<any>(infoUrl, { headers: { Referer: 'https://space.bilibili.com/' } }, true);
    const upInfo = infoJson?.data;

    const vi: VideoInfo = {
      videoId: `up-${mid}`,
      videoName: `${upInfo?.name || 'UP主'} 的视频(${orderLabels[order] || order})`,
      author: upInfo?.name || '',
      authorId: mid,
      brief: upInfo?.sign || '',
      videoPreview: upInfo?.face || '',
      clips: new Map(),
      isInteractive: false,
      isBangumi: false,
      aid: 0,
    };

    // 分页获取视频列表
    while (true) {
      const url = `https://api.bilibili.com/x/space/wbi/arc/search?mid=${mid}&ps=${pageSize}&pn=${page}&order=${order}`;
      logger.debug(`UP主视频列表请求: ${url}`);
      const json = await bilibiliJson<any>(url, { headers: { Referer: 'https://space.bilibili.com/' } }, true);

      const vlist = json?.data?.list?.vlist;
      if (!vlist || vlist.length === 0) break;

      for (const video of vlist) {
        const bvId = video.bvid;
        const clip: ClipInfo = {
          avId: bvId,
          avTitle: video.title,
          cId: 0,
          page: 1,
          title: video.title,
          picPreview: video.pic || '',
          upName: video.author || upInfo?.name || '',
          upId: String(video.mid || mid),
          links: new Map(),
          favTime: 0,
          cTime: (video.created || 0) * 1000,
          duration: parseDuration(video.length),
          stat: {
            play: video.play || 0,
            favorite: 0,  // space API不返回收藏量
            danmaku: video.video_review || 0,
          },
          availableQualities: [],
          remark: allClips.length + 1,
        };
        allClips.push(clip);

        // 达到数量限制则提前停止
        if (limit > 0 && allClips.length >= limit) break;
      }

      const totalCount = json?.data?.page?.count || 0;
      if (page * pageSize >= totalCount || (limit > 0 && allClips.length >= limit)) break;
      page++;

      // 查询间隔（防止API限流）
      await queryDelay(getConfig().download.period.betweenQuery);
    }

    // 应用数量限制
    const finalClips = limit > 0 ? allClips.slice(0, limit) : allClips;
    logger.info(`UP主视频: 共收录${allClips.length}个, 最终处理${finalClips.length}个`);

    for (const clip of finalClips) {
      if (clip.cId === 0) {
        // 需要查询分P信息
        try {
          const pageUrl = `https://api.bilibili.com/x/player/pagelist?bvid=${clip.avId}&jsonp=jsonp`;
          const pageJson = await bilibiliJson<{ data: Array<{ cid: number; page: number }> }>(pageUrl);
          const pages = pageJson?.data || [];
          for (const p of pages) {
            const cid = p.cid;
            const subClip: ClipInfo = { ...clip, cId: cid, page: p.page };
            vi.clips.set(cid, subClip);
          }
        } catch {
          // 跳过
        }
      } else {
        vi.clips.set(clip.cId, clip);
      }
    }

    return vi;
  }
}

// 稍后再看
class WatchLaterParser extends BaseParser {
  name = 'watch-later';
  priority = 80;
  private pattern = /watchlater/i;

  matches(input: string): boolean {
    return this.pattern.test(input);
  }

  validStr(input: string): string {
    return 'watchlater';
  }

  async getVideoInfo(input: string, options: ParseOptions): Promise<VideoInfo> {
    // 稍后再看使用专门的API
    const url = 'https://api.bilibili.com/x/v2/history/toview/web';
    const json = await bilibiliJson<any>(url, {
      headers: { Referer: 'https://www.bilibili.com/' },
    });

    const list = json?.data?.list || [];
    const vi: VideoInfo = {
      videoId: 'watchlater',
      videoName: '稍后再看',
      author: '',
      authorId: '',
      brief: '',
      videoPreview: '',
      clips: new Map(),
      isInteractive: false,
      isBangumi: false,
      aid: 0,
    };

    for (const item of list) {
      const bvId = item.bvid;
      const clip: ClipInfo = {
        avId: bvId,
        avTitle: item.title,
        cId: item.cid,
        page: item.page || 1,
        title: item.title,
        picPreview: item.pic || '',
        upName: item.owner?.name || '',
        upId: String(item.owner?.mid || ''),
        links: new Map(),
        favTime: 0,
        cTime: (item.pubdate || 0) * 1000,
        duration: 0,
        stat: { play: 0, favorite: 0, danmaku: 0 },
        availableQualities: [],
        remark: -1,
      };
      vi.clips.set(clip.cId, clip);
    }

    return vi;
  }
}

registry.register(new UPAllParser());
registry.register(new WatchLaterParser());
