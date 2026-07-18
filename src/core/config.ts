import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { parse, stringify } from 'yaml';
import { logger } from '../utils/log.js';

const APP_DATA_DIR = resolve(homedir(), '.bilibili-download');
const MODULE_DIR = dirname(fileURLToPath(import.meta.url));

export interface AppConfig {
  download: {
    savePath: string;
    format: 0 | 1 | 2;
    poolSize: number;
    maxFailRetry: number;
    multiThread: {
      count: number;
      minFileSize: number;
      singlePattern: string;
    };
    period: {
      betweenDownload: number;
      betweenQuery: number;
    };
    thumbUp: boolean;
    playSound: boolean;
    isAlertIfDownloaded: boolean;
  };
  cache: {
    recordPath: string;
    syncSourcePath: string;
  };
  name: {
    format: string;
    date: {
      favTimePattern: string;
      cTimePattern: string;
    };
    doAfterComplete: boolean;
  };
  ffmpeg: {
    path: string;
    useForFLV: boolean;
  };
  repo: {
    enabled: boolean;
    saveOnDisabled: boolean;
    definitionStrictMode: boolean;
  };
  page: {
    size: number;
    display: 'promptAll' | 'listAll';
  };
  proxy: {
    httpHost?: string;
    httpPort?: number;
    socksHost?: string;
    socksPort?: number;
  };
  https: {
    allowInsecure: boolean;
  };
  login: {
    method: 'qr' | 'pwd';
  };
  restrictTempMode: 'on' | 'off';
  lockCheck: boolean;
  maxAlertPrompt: number;
  videoCodecPriority: number[];
  audioQualityPriority: number[];
  checkDashUrl: boolean;
  ccLang: string;
  defaultQn: string;
  userAgent: string;
}

const DEFAULTS: AppConfig = {
  download: {
    savePath: resolve(APP_DATA_DIR, 'downloads'),
    format: 0,  // M4S分离下载+FFmpeg合并
    poolSize: 3,
    maxFailRetry: 3,
    multiThread: {
      count: 0,
      minFileSize: 0,
      singlePattern: 'github|ffmpeg|\\.m4s|\\.jpg|\\.png|\\.webp|\\.xml',
    },
    period: {
      betweenDownload: 3000,  // 下载任务间等待3秒
      betweenQuery: 3000,       // 查询间隔（>0启用随机1-3秒，=0不等待）
    },
    thumbUp: false,
    playSound: true,  // 完成后播放提示音
    isAlertIfDownloaded: true,
  },
  cache: {
    recordPath: resolve(APP_DATA_DIR, 'cache', 'record.json'),
    // 可选：外部 .lfile-video-mix-cache.json 的默认位置。留空时 sync 默认扫描下载目录。
    syncSourcePath: '',
  },
  name: {
    // 格式: UP主名-视频标题-(发布时间)分P-清晰度
    format: 'UpName-avTitle-(:cTime cTime-)pAv2-qn',
    date: {
      favTimePattern: 'yyMMdd',   // 紧凑格式
      cTimePattern: 'yyMMdd',     // 紧凑格式
    },
    doAfterComplete: true,
  },
  ffmpeg: {
    path: 'ffmpeg',
    useForFLV: false,
  },
  repo: {
    enabled: true,
    saveOnDisabled: true,
    definitionStrictMode: false,  // 同视频不同清晰度算同一记录
  },
  page: {
    size: 10,  // 每页10条
    display: 'listAll',
  },
  proxy: {},
  https: {
    allowInsecure: false,
  },
  login: {
    method: 'qr',
  },
  restrictTempMode: 'on',
  lockCheck: true,  // 单例运行
  maxAlertPrompt: 5,
  // 视频编码优先级: AVC(7) > AV1(13) > HEVC(12)
  videoCodecPriority: [7, 13, 12],
  // 音频质量优先级: 30280(192K) > 30232(132K) > 30216(64K) > 自动(-1) > Hi-Res(30251) > 杜比(30250)
  // B站 codec id 值，对应 API dash.audio[].id
  audioQualityPriority: [30280, 30232, 30216, -1, 30251, 30250],
  checkDashUrl: false,
  ccLang: 'zh-CN',
  defaultQn: '4K',
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:109.0) Gecko/20100101 Firefox/109.0',
};

let config: AppConfig = { ...DEFAULTS };

/** 所有用户运行时数据的根目录: ~/.bilibili-download/ */
export function configDir(): string {
  const dir = APP_DATA_DIR;
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  return dir;
}

/** 默认下载目录为 ~/.bilibili-download/downloads，可通过 download.savePath 配置。 */
export function downloadDir(): string {
  return resolveUserPath(config.download.savePath);
}

/** 下载记录默认保存在 ~/.bilibili-download/cache/record.json，可通过 cache.recordPath 配置。 */
export function cacheRecordPath(): string {
  return resolveUserPath(config.cache.recordPath);
}

/** 将配置中的 ~/ 路径展开为当前用户目录。 */
function resolveUserPath(path: string): string {
  if (path === '~') return homedir();
  if (path.startsWith('~/')) return resolve(homedir(), path.slice(2));
  return resolve(path);
}

function configPath(): string {
  return resolve(configDir(), 'config.yml');
}

/**
 * 开发环境位于 src/core，发布包位于 dist；两种情况下均从包内读取默认配置。
 */
function defaultsConfigPath(): string | undefined {
  const candidates = [
    resolve(MODULE_DIR, '../../config/defaults.yml'),
    resolve(MODULE_DIR, '../config/defaults.yml'),
  ];
  return candidates.find(existsSync);
}

export function loadConfig(configFile?: string): AppConfig {
  // 1. 从内置默认值开始
  config = JSON.parse(JSON.stringify(DEFAULTS));

  // 2. 合并随项目/包发布的默认配置
  const defaultsPath = defaultsConfigPath();
  if (defaultsPath) {
    try {
      const defaultsCfg = parse(readFileSync(defaultsPath, 'utf-8'));
      deepMerge(config, defaultsCfg);
    } catch (e) {
      logger.warn('读取默认配置失败:', e);
    }
  }

  // 3. 合并用户全局配置
  const userPath = configPath();
  if (existsSync(userPath)) {
    try {
      const userCfg = parse(readFileSync(userPath, 'utf-8'));
      deepMerge(config, userCfg);
    } catch (e) {
      logger.warn('读取用户配置失败:', e);
    }
  }

  // 4. 合并指定的配置文件
  if (configFile && existsSync(configFile)) {
    try {
      const localCfg = parse(readFileSync(configFile, 'utf-8'));
      deepMerge(config, localCfg);
    } catch (e) {
      logger.warn('读取本地配置失败:', e);
    }
  }

  // 5. 环境变量覆盖
  applyEnvOverrides(config);

  logger.debug('配置已加载:', JSON.stringify(config, null, 2));
  return config;
}

export function saveConfig(cfg?: Partial<AppConfig>): void {
  if (cfg) {
    deepMerge(config, cfg);
  }
  const dir = configDir();
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(configPath(), stringify(config), 'utf-8');
}

export function getConfig(): AppConfig {
  return config;
}

export function get<K extends keyof AppConfig>(key: K): AppConfig[K] {
  return config[key];
}

export function set<K extends keyof AppConfig>(key: K, value: AppConfig[K]): void {
  config[key] = value;
  saveConfig();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function deepMerge(target: any, source: any): void {
  for (const key of Object.keys(source)) {
    if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
      if (!target[key] || typeof target[key] !== 'object') {
        target[key] = {};
      }
      deepMerge(target[key], source[key]);
    } else {
      target[key] = source[key];
    }
  }
}

function applyEnvOverrides(cfg: AppConfig): void {
  const env = process.env;
  if (env.BILI_DOWN_POOL_SIZE) cfg.download.poolSize = parseInt(env.BILI_DOWN_POOL_SIZE);
  if (env.BILI_DOWN_FORMAT) cfg.download.format = parseInt(env.BILI_DOWN_FORMAT) as 0 | 1 | 2;
  if (env.BILI_DOWN_PROXY_HOST) cfg.proxy.httpHost = env.BILI_DOWN_PROXY_HOST;
  if (env.BILI_DOWN_PROXY_PORT) cfg.proxy.httpPort = parseInt(env.BILI_DOWN_PROXY_PORT);
  if (env.BILI_DOWN_FFMPEG_PATH) cfg.ffmpeg.path = env.BILI_DOWN_FFMPEG_PATH;
  if (env.BILI_DOWNLOAD_SAVE_PATH) cfg.download.savePath = env.BILI_DOWNLOAD_SAVE_PATH;
  if (env.BILI_DOWNLOAD_RECORD_PATH) cfg.cache.recordPath = env.BILI_DOWNLOAD_RECORD_PATH;
  if (env.BILI_DOWNLOAD_SYNC_SOURCE_PATH) cfg.cache.syncSourcePath = env.BILI_DOWNLOAD_SYNC_SOURCE_PATH;
}
