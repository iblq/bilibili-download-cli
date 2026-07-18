import { BaseParser } from './base.js';
import { registry } from './registry.js';
import { bilibiliJson } from '../core/bilibili/client.js';
import type { VideoInfo, ClipInfo, ParseOptions } from './types.js';

// 图文/专栏/动态图片
class PictureParser extends BaseParser {
  name = 'picture';
  priority = 70;
  private pattern = /bilibili\.com\/(opus|read)\/(\d+)/;

  matches(input: string): boolean {
    return this.pattern.test(input);
  }

  validStr(input: string): string {
    const match = input.match(this.pattern);
    return match ? `picture-${match[2]}` : '';
  }

  async getVideoInfo(input: string, options: ParseOptions): Promise<VideoInfo> {
    const match = input.match(this.pattern);
    if (!match) throw new Error('无效的图文链接');
    const id = match[2];

    const vi: VideoInfo = {
      videoId: `picture-${id}`,
      videoName: '图文',
      author: '',
      authorId: '',
      brief: '',
      videoPreview: '',
      clips: new Map(),
      isInteractive: false,
      isBangumi: false,
      aid: 0,
    };

    // 尝试获取专栏内容
    try {
      const url = `https://api.bilibili.com/x/article/viewinfo?id=${id}`;
      const json = await bilibiliJson<any>(url, {
        headers: { Referer: 'https://www.bilibili.com/read/' },
      });
      const data = json?.data;
      if (data) {
        vi.videoName = data.title || '专栏';
        vi.author = data.author_name || '';
        vi.authorId = String(data.mid || '');
        vi.brief = data.summary || '';
        vi.videoPreview = data.image_urls?.[0] || '';

        const clip: ClipInfo = {
          avId: `cv${id}`,
          avTitle: vi.videoName,
          cId: parseInt(id),
          page: 1,
          title: vi.videoName,
          picPreview: vi.videoPreview,
          upName: vi.author,
          upId: vi.authorId,
          links: new Map(),
          favTime: 0,
          cTime: (data.publish_time || 0) * 1000,
          duration: 0,
          stat: { play: 0, favorite: 0, danmaku: 0 },
          availableQualities: [],
          remark: -1,
        };
        vi.clips.set(parseInt(id), clip);
      }
    } catch {
      // 尝试动态图文
      try {
        const url = `https://api.bilibili.com/x/polymer/web-dynamic/v1/detail?timezone_offset=-480&id=${id}`;
        const json = await bilibiliJson<any>(url, {
          headers: { Referer: 'https://www.bilibili.com/' },
        });
        const moduleAuthor = json?.data?.item?.modules?.module_author;
        const moduleDynamic = json?.data?.item?.modules?.module_dynamic;
        const major = moduleDynamic?.major;

        if (moduleAuthor) {
          vi.videoName = moduleDynamic?.desc?.text || '动态';
          vi.author = moduleAuthor.name || '';
          vi.authorId = String(moduleAuthor.mid || '');
          vi.videoPreview = major?.draw?.items?.[0]?.src || '';

          const clip: ClipInfo = {
            avId: `opus-${id}`,
            avTitle: vi.videoName,
            cId: parseInt(id),
            page: 1,
            title: vi.videoName,
            picPreview: vi.videoPreview,
            upName: vi.author,
            upId: vi.authorId,
            links: new Map(),
            favTime: 0,
            cTime: moduleAuthor.pub_time ? new Date(moduleAuthor.pub_time).getTime() : 0,
            duration: 0,
            stat: { play: 0, favorite: 0, danmaku: 0 },
            availableQualities: [],
            remark: -1,
          };

          if (major?.draw?.items) {
            // 图片动态：生成图片链接
            for (let i = 0; i < major.draw.items.length; i++) {
              const src = major.draw.items[i].src;
              clip.links.set(i, src); // qn作为index
            }
          }

          vi.clips.set(parseInt(id), clip);
        }
      } catch {
        // 获取失败
        throw new Error('获取图文信息失败');
      }
    }

    return vi;
  }
}

registry.register(new PictureParser());
