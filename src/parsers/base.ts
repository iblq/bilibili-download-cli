import { bilibiliRequest, bilibiliJson } from '../core/bilibili/client.js';
import { logger } from '../utils/log.js';
import { av2bv, bv2av } from '../utils/convert.js';
import type { IParser, ParseOptions } from './registry.js';
import type { VideoInfo, ClipInfo, StoryClipInfo } from '../models/index.js';
import { VideoQuality, DownloadFormat, getQualityLabel } from '../models/index.js';

export abstract class BaseParser implements IParser {
  abstract name: string;
  abstract priority: number;
  abstract matches(input: string): boolean;
  abstract validStr(input: string): string;
  abstract getVideoInfo(input: string, options: ParseOptions): Promise<VideoInfo>;

  protected avId = '';
  protected realQN = 0;

  /** 获取视频详细信息 */
  protected async getAVDetail(
    bvId: string,
    videoFormat: number = 0,
    getVideoLink: boolean = true
  ): Promise<VideoInfo> {
    const vi: VideoInfo = {
      videoId: bvId,
      videoName: '',
      author: '',
      authorId: '',
      brief: '',
      videoPreview: '',
      clips: new Map(),
      isInteractive: false,
      isBangumi: false,
      aid: 0,
    };

    // 获取分P列表
    const pageUrl = `https://api.bilibili.com/x/player/pagelist?bvid=${bvId}&jsonp=jsonp`;
    const pageJson = await bilibiliJson<{ data: Array<{ cid: number; page: number; part: string }> }>(
      pageUrl,
      { headers: { Referer: `https://www.bilibili.com/video/${bvId}` } },
      false,
      false
    );
    const pageList = pageJson.data;

    if (!pageList || pageList.length === 0) {
      throw new Error(`无法获取视频分P信息: ${bvId}`);
    }

    // 获取视频详情
    const detailUrl = `https://api.bilibili.com/x/web-interface/wbi/view/detail?platform=web&bvid=${bvId}&need_operation_card=1&web_rm_repeat=1&need_elec=1`;
    const detailText = await bilibiliRequest(
      detailUrl,
      { headers: { Referer: `https://www.bilibili.com/video/${bvId}` } },
      true,
      true
    );
    const detailRaw = JSON.parse(detailText);

    let ctime = 0;
    let videoCnt = 0;

    if (detailRaw.code === -403) {
      // 下架/封禁视频，通过收藏夹API获取信息
      const aid = bv2av(bvId);
      vi.aid = aid;
      const favUrl = `https://api.bilibili.com/x/v3/fav/resource/infos?resources=${aid}:2&platform=web&folder_mid=&folder_id=`;
      const favJson = await bilibiliJson<{ data: any[] }>(favUrl);
      const detail = favJson.data?.[0];
      if (detail) {
        vi.videoName = detail.title;
        vi.brief = detail.intro || '';
        vi.author = detail.upper?.name || '';
        vi.authorId = String(detail.upper?.mid || '');
        vi.videoPreview = detail.cover || '';
        ctime = (detail.ctime || 0) * 1000;
        videoCnt = detail.page || pageList.length;
      }
    } else {
      const detail = detailRaw?.data?.View;
      if (detail) {
        vi.aid = detail.aid || bv2av(bvId);
        vi.videoName = detail.title;
        vi.brief = detail.desc || '';
        vi.author = detail.owner?.name || '';
        vi.authorId = String(detail.owner?.mid || '');
        vi.videoPreview = detail.pic || '';
        ctime = (detail.ctime || 0) * 1000;
        videoCnt = detail.videos || pageList.length;
        vi.isBangumi = !!detail.redirect_url;
      }
    }

    // 判断是否互动视频
    if (videoCnt > 1 && pageList.length === 1) {
      vi.isInteractive = true;
      // 互动视频：递归收集所有故事线
      // （简化处理：仅处理第一层）
    }

    // 处理普通多P视频
    for (const page of pageList) {
      const cid = page.cid;
      const clip: ClipInfo = {
        avId: bvId,
        avTitle: vi.videoName,
        cId: cid,
        page: page.page,
        title: page.part,
        picPreview: vi.videoPreview,
        upName: vi.author,
        upId: vi.authorId,
        links: new Map(),
        favTime: 0,
        cTime: ctime,
        duration: 0,
        stat: { play: 0, favorite: 0, danmaku: 0 },
        availableQualities: [],
        remark: -1,
      };

      if (getVideoLink) {
        try {
          const qnList = await this.getVideoQNList(bvId, String(cid));
          for (const qn of qnList) {
            try {
              const link = await this.getVideoLink(bvId, String(cid), qn, videoFormat);
              clip.links.set(qn, link);
              clip.availableQualities.push({
                qn,
                label: getQualityLabel(qn),
                requiresLogin: qn >= 112,
              });
            } catch {
              clip.links.set(qn, '');
            }
          }
        } catch (e) {
          logger.warn(`获取清晰度列表失败: ${bvId} cid=${cid}`, e);
        }
      }

      vi.clips.set(cid, clip);
    }

    return vi;
  }

  /** 获取视频可用清晰度列表 */
  protected async getVideoQNList(bvId: string, cid: string): Promise<number[]> {
    try {
      const url = `https://api.bilibili.com/x/player/playurl?cid=${cid}&bvid=${bvId}&qn=32&type=&otype=json&fnver=0&fnval=4048&fourk=1`;
      const json = await bilibiliJson<{ data: { accept_quality: number[] } }>(url, {
        headers: { Referer: `https://www.bilibili.com/video/${bvId}` },
      });
      return json?.data?.accept_quality || [32, 16];
    } catch {
      // 番剧API
      try {
        const aid = bv2av(bvId);
        const url = `https://api.bilibili.com/pgc/player/web/playurl?fnval=4048&fnver=0&fourk=1&otype=json&avid=${aid}&cid=${cid}&qn=32`;
        const json = await bilibiliJson<{ result: { accept_quality: number[] } }>(url, {
          headers: { Referer: `https://www.bilibili.com/bangumi/play/ss${aid}` },
        });
        return json?.result?.accept_quality || [32, 16];
      } catch {
        return [120, 116, 112, 80, 74, 64, 32, 16];
      }
    }
  }

  /** 获取视频下载链接 */
  async getVideoLink(bvId: string, cid: string, qn: number, format: number): Promise<string> {
    switch (qn) {
      case 800:
        return this.getSubtitleLink(bvId, cid);
      case 801:
        return `https://api.bilibili.com/x/v1/dm/list.so?oid=${cid}`;
      default:
        return this.getVideoLinkByFormat(bvId, cid, qn, format);
    }
  }

  private async getSubtitleLink(bvId: string, cid: string): Promise<string> {
    const url = `https://api.bilibili.com/x/player/wbi/v2?bvid=${bvId}&cid=${cid}&isGaiaAvoided=false`;
    const text = await bilibiliRequest(url, {}, true, true);
    const data = JSON.parse(text);
    const subtitles = data?.data?.subtitle?.subtitles;
    if (subtitles && subtitles.length > 0) {
      const sub = subtitles.find((s: any) => s.lan === 'zh-Hans') || subtitles[0];
      return 'https:' + sub.subtitle_url;
    }
    throw new Error('未找到字幕');
  }

  private async getVideoLinkByFormat(
    bvId: string,
    cid: string,
    qn: number,
    format: number
  ): Promise<string> {
    const fnval = (format & 0x01) === 0 ? '4048' : '2';

    // 判断视频类型
    const detailUrl = `https://api.bilibili.com/x/web-interface/wbi/view/detail?platform=web&bvid=${bvId}`;
    const detailText = await bilibiliRequest(detailUrl, {}, true, true);
    const detail = JSON.parse(detailText);
    const isNormalType = !detail?.data?.View?.redirect_url;
    let aid = detail?.data?.View?.aid;
    let is403 = detail?.code === -403;

    if (is403) {
      const { bv2av } = require('../utils/convert.js');
      aid = bv2av(bvId);
    }

    let playUrl: string;
    let resultKey: string;

    if (isNormalType || is403) {
      if (format === 2) {
        playUrl = `https://api.bilibili.com/x/player/wbi/playurl?cid=${cid}&bvid=${bvId}&qn=${qn}`;
      } else {
        playUrl = `https://api.bilibili.com/x/player/wbi/playurl?cid=${cid}&bvid=${bvId}&qn=${qn}&type=&otype=json&fnver=0&fnval=${fnval}&fourk=1&gaia_source=&from_client=BROWSER&is_main_page=true&need_fragment=false&isGaiaAvoided=false`;
      }
      resultKey = 'data';
    } else {
      playUrl = `https://api.bilibili.com/pgc/player/web/playurl?fnver=0&fourk=1&otype=json&avid=${aid}&cid=${cid}&qn=${qn}&fnval=${fnval}`;
      resultKey = 'result';
    }

    const text = await bilibiliRequest(playUrl, {
      headers: { Referer: `https://www.bilibili.com/video/${bvId}` },
    }, true, isNormalType);
    const result = JSON.parse(text);
    const data = result?.[resultKey];

    if (!data) {
      throw new Error(`获取播放链接失败: ${text}`);
    }

    const linkQN = data.quality || qn;
    this.realQN = linkQN;

    // 解析 DASH
    return this.parseDash(data, linkQN);
  }

  private parseDash(data: any, linkQN: number): string {
    const dash = data.dash;
    if (!dash) {
      // FLV 格式
      const durl = data.durl;
      if (!durl) throw new Error('无法解析播放链接');
      if (durl.length === 1) return durl[0].url;
      return durl.map((d: any) => d.url).join('#');
    }

    // DASH 格式
    const videos = dash.video || [];
    const audios = dash.audio || [];

    // 找匹配清晰度的视频流
    let video = videos.find((v: any) => v.id === linkQN);
    if (!video && videos.length > 0) {
      video = videos[0];
      this.realQN = video.id;
    }

    // 找最佳音频流
    let audio = null;
    if (audios.length > 0) {
      // 优先选高音质
      const flac = dash.flac?.audio;
      if (flac) audios.push(flac);
      audio = audios[audios.length - 1]; // 最高音质
    }

    let link = '';
    if (video) {
      const videoUrl = video.base_url || video.baseUrl;
      link += videoUrl;
    }
    link += '#';
    if (audio) {
      const audioUrl = audio.base_url || audio.baseUrl;
      link += audioUrl;
    }

    return link;
  }

  getVideoLinkQN(): number {
    return this.realQN;
  }
}
