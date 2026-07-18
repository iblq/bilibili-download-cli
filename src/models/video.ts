import type { QualityOption } from './quality.js';

/** 视频分P片段信息 */
export interface ClipInfo {
  avId: string;
  avTitle: string;
  cId: number;
  page: number;
  title: string;
  picPreview: string;
  upName: string;
  upId: string;
  /** 集合名称（收藏夹等，可能不存在） */
  listName?: string;
  /** 集合拥有者名称 */
  listOwnerName?: string;
  /** 集合拥有者ID */
  listOwnerId?: string;
  /** 收藏时间 (毫秒时间戳) */
  favTime: number;
  /** 发布时间 (毫秒时间戳) */
  cTime: number;
  /** 视频时长（秒） */
  duration: number;
  /** 视频统计数据（播放量、收藏量等） */
  stat: {
    /** 播放量 */
    play: number;
    /** 收藏量 */
    favorite: number;
    /** 弹幕数 */
    danmaku: number;
  };
  /** qn → 下载链接 */
  links: Map<number, string>;
  /** 可用清晰度列表 */
  availableQualities: QualityOption[];
  /** 用于互动视频/番剧排序 */
  remark: number;
}

/** 互动视频故事线片段 */
export interface StoryClipInfo {
  cid: number;
  node_id: number;
  option: string;
}

/** 视频信息 */
export interface VideoInfo {
  videoId: string;
  videoName: string;
  author: string;
  authorId: string;
  brief: string;
  videoPreview: string;
  /** cid → ClipInfo */
  clips: Map<number, ClipInfo>;
  /** 是否为互动视频 */
  isInteractive: boolean;
  /** 是否为番剧 */
  isBangumi: boolean;
  /** aid (数字av号) */
  aid: number;
}
