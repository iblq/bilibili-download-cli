// 视频质量枚举
export enum VideoQuality {
  Q8K = 127,
  QHDR = 125,
  Q4K = 120,
  Q1080P60 = 116,
  Q1080PPlus = 112,
  Q1080P = 80,
  Q720P60 = 74,
  Q720P = 64,
  Q480P = 32,
  Q320P = 16,
}

export enum AudioQuality {
  QHiRes = 3,
  QLossless = 2,
  Q320k = 1,
  Q128k = 0,
}

export enum DownloadMode {
  All = 'all',
  VideoOnly = 'video-only',
  AudioOnly = 'audio-only',
}

export enum DownloadFormat {
  M4S = 0,  // 分离下载+FFmpeg合并
  FLV = 1,  // FLV直接下载
  MP4 = 2,  // MP4直接下载(清晰度受限)
}

export function getQualityLabel(qn: number): string {
  const map: Record<number, string> = {
    127: '8K 超高清',
    125: 'HDR 真彩',
    120: '4K 超清',
    116: '1080P60',
    112: '1080P+',
    80: '1080P',
    74: '720P60',
    64: '720P',
    32: '480P 清晰',
    16: '320P 流畅',
    800: 'CC字幕',
    801: '弹幕',
  };
  return map[qn] ?? `未知(${qn})`;
}

export function getAudioLabel(qn: number): string {
  const map: Record<number, string> = {
    3: 'Hi-Res',
    2: '无损',
    1: '320kbps',
    0: '128kbps',
  };
  return map[qn] ?? `未知(${qn})`;
}

export interface QualityOption {
  qn: number;
  label: string;
  requiresLogin: boolean;
}
