import { BaseParser } from './base.js';
import { registry } from './registry.js';
import { bilibiliJson } from '../core/bilibili/client.js';
import { getConfig } from '../core/config.js';
import { logger, queryDelay } from '../utils/index.js';
import type { VideoInfo, ClipInfo, ParseOptions } from './types.js';

class FavlistParser extends BaseParser {
  name = 'favlist';
  priority = 80;
  private pattern = /favlist\?fid=(\d+)/;
  private upIdPattern = /space\.bilibili\.com\/(\d+)\/favlist/;

  matches(input: string): boolean {
    return this.pattern.test(input) && this.upIdPattern.test(input);
  }

  validStr(input: string): string {
    const fidMatch = input.match(this.pattern);
    const upMatch = input.match(this.upIdPattern);
    if (fidMatch && upMatch) {
      return `favlist:uid=${upMatch[1]}&fid=${fidMatch[1]}`;
    }
    return '';
  }

  async getVideoInfo(input: string, options: ParseOptions): Promise<VideoInfo> {
    const fidMatch = input.match(this.pattern);
    const upMatch = input.match(this.upIdPattern);
    if (!fidMatch || !upMatch) throw new Error('无效的收藏夹链接');

    const fid = fidMatch[1];
    const uid = upMatch[1];

    return this.getFavlistVideos(fid, uid, options);
  }

  async getFavlistVideos(fid: string, uid: string, options: ParseOptions): Promise<VideoInfo> {
    const pageSize = options.pageSize || 20;
    let page = 1;
    const allClips: ClipInfo[] = [];

    // 先获取收藏夹信息
    const infoUrl = `https://api.bilibili.com/x/v3/fav/folder/info?media_id=${fid}`;
    const infoJson = await bilibiliJson<any>(infoUrl, {
      headers: { Referer: 'https://space.bilibili.com/' },
    });
    const favInfo = infoJson?.data;
    const listName = favInfo?.title || '';
    const ownerName = favInfo?.upper?.name || '';
    const ownerId = String(favInfo?.upper?.mid || uid);

    const vi: VideoInfo = {
      videoId: `favlist-${fid}`,
      videoName: listName,
      author: ownerName,
      authorId: ownerId,
      brief: favInfo?.intro || '',
      videoPreview: favInfo?.cover || '',
      clips: new Map(),
      isInteractive: false,
      isBangumi: false,
      aid: 0,
    };

    // 分页获取收藏夹中的视频
    while (true) {
      const url = `https://api.bilibili.com/x/v3/fav/resource/list?media_id=${fid}&pn=${page}&ps=${pageSize}&platform=web`;
      const json = await bilibiliJson<any>(url, {
        headers: { Referer: 'https://space.bilibili.com/' },
      });

      const medias = json?.data?.medias;
      if (!medias || medias.length === 0) break;

      for (const media of medias) {
        const bvId = media.bvid;
        const clip: ClipInfo = {
          avId: bvId,
          avTitle: media.title,
          cId: media.id, // 这里用media.id
          page: media.page || 1,
          title: media.title,
          picPreview: media.cover || '',
          upName: media.upper?.name || '',
          upId: String(media.upper?.mid || ''),
          listName,
          listOwnerName: ownerName,
          listOwnerId: ownerId,
          favTime: (media.fav_time || 0) * 1000,
          cTime: (media.ctime || 0) * 1000,
          duration: media.duration || 0,
          stat: { play: media.stat?.view || 0, favorite: media.stat?.like || 0, danmaku: media.stat?.danmaku || 0 },
          links: new Map(),
          availableQualities: [],
          remark: allClips.length + 1,
        };
        allClips.push(clip);
      }

      const totalPages = Math.ceil((json?.data?.info?.media_count || 0) / pageSize);
      if (page >= totalPages || medias.length < pageSize) break;
      page++;

      // 查询间隔
      await queryDelay(getConfig().download.period.betweenQuery);

      if (options.pageSize) break; // 仅一页
    }

    for (const clip of allClips) {
      vi.clips.set(clip.cId, clip);
    }

    return vi;
  }
}

registry.register(new FavlistParser());
