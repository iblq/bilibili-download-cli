import { existsSync } from 'node:fs';
import { spawn, execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { getConfig } from './config.js';
import { getOS, getArch, getExeSuffix } from '../utils/os.js';
import { logger } from '../utils/log.js';

let ffmpegPath: string | null = null;

/** FFmpeg SHA1 校验表 */
const SHA1_MAP: Record<string, string> = {
  linux_amd64: 'c396604b9c58e7164de1b79a11148c1ece3f4799',
  linux_arm64: '97f718893509d37810c7c6bf759ee16398fdfc59',
  win_amd64: '2d53419420c7f3d473cbd2c6827ce9347436520f',
  win_arm64: 'fe49da6125ec5e10441f1eda2976cc5734d06d47',
};

/** 获取 FFmpeg 可执行路径 */
export async function getFFmpegPath(): Promise<string> {
  if (ffmpegPath) return ffmpegPath;

  const config = getConfig();

  // 1. 检查配置中的路径
  if (config.ffmpeg.path) {
    const p = resolve(config.ffmpeg.path);
    if (existsSync(p)) {
      ffmpegPath = p;
      return p;
    }
  }

  // 2. 检查系统 PATH
  try {
    execSync('ffmpeg -version', { stdio: 'pipe' });
    ffmpegPath = 'ffmpeg';
    return ffmpegPath;
  } catch {
    // 不在PATH中
  }

  // 3. 检查执行目录
  const localPath = resolve(`ffmpeg${getExeSuffix()}`);
  if (existsSync(localPath)) {
    ffmpegPath = localPath;
    return localPath;
  }

  logger.error('未找到 FFmpeg，请安装后重试或通过 config set ffmpeg.path 指定路径');
  logger.error('macOS: brew install ffmpeg');
  logger.error('Ubuntu: sudo apt install ffmpeg');
  logger.error('Windows: https://ffmpeg.org/download.html');
  throw new Error('FFmpeg 未找到');
}

/** 检测 FFmpeg 是否可用 */
export async function isFFmpegAvailable(): Promise<boolean> {
  try {
    await getFFmpegPath();
    return true;
  } catch {
    return false;
  }
}

interface FFmpegResult {
  success: boolean;
  error?: string;
  stdout?: string;
  stderr?: string;
}

/** 检测输入视频的编码格式（用于判断是否需要设 hvc1 标签） */
function detectVideoCodec(videoPath: string): string | null {
  try {
    const result = execSync(
      `ffprobe -v error -select_streams v:0 -show_entries stream=codec_name -of default=noprint_wrappers=1:nokey=1 "${videoPath}"`,
      { encoding: 'utf-8', timeout: 5000 }
    );
    return result.trim().toLowerCase() || null;
  } catch {
    return null;
  }
}

/** 合并视频+音频 */
export async function mergeM4S(
  videoPath: string,
  audioPath: string | null,
  outputPath: string,
  onProgress?: (percent: number) => void
): Promise<FFmpegResult> {
  const ffmpeg = await getFFmpegPath();
  const args: string[] = ['-y'];

  // 视频流输入
  if (videoPath) {
    args.push('-i', videoPath);
  }

  // 音频流输入
  if (audioPath) {
    args.push('-i', audioPath);
  }

  // 流拷贝（不重新编码）
  args.push('-c', 'copy');

  // macOS 兼容：HEVC视频设置 hvc1 标签（否则 QuickTime/访达无法预览播放）
  if (videoPath) {
    const codec = detectVideoCodec(videoPath);
    if (codec === 'hevc') {
      args.push('-tag:v', 'hvc1');
    }
  }

  args.push('-movflags', '+faststart');
  args.push(outputPath);

  return runFFmpeg(ffmpeg, args, onProgress);
}

/** 转换音频格式 */
export async function convertAudio(
  inputPath: string,
  outputPath: string
): Promise<FFmpegResult> {
  const ffmpeg = await getFFmpegPath();
  const args = ['-y', '-i', inputPath];
  // AAC需要重新编码
  args.push('-acodec', 'aac', '-b:a', '320k');
  args.push(outputPath);
  return runFFmpeg(ffmpeg, args);
}

/** 合并多个 FLV 文件 */
export async function mergeFLV(
  flvPaths: string[],
  outputPath: string
): Promise<FFmpegResult> {
  // 使用 concat demuxer
  const ffmpeg = await getFFmpegPath();
  const args = ['-y'];

  // 如果是单个 FLV
  if (flvPaths.length === 1) {
    args.push('-i', flvPaths[0]);
  } else {
    // 使用 concat filter
    for (const p of flvPaths) {
      args.push('-i', p);
    }
    args.push('-filter_complex', `concat=n=${flvPaths.length}:v=1:a=1`);
  }

  args.push('-c', 'copy');
  args.push(outputPath);

  return runFFmpeg(ffmpeg, args);
}

function runFFmpeg(
  ffmpeg: string,
  args: string[],
  onProgress?: (percent: number) => void
): Promise<FFmpegResult> {
  return new Promise((resolve) => {
    logger.debug('ffmpeg', args.join(' '));
    const proc = spawn(ffmpeg, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let stderr = '';

    proc.stderr.on('data', (data: Buffer) => {
      stderr += data.toString();
      if (onProgress) {
        // FFmpeg 进度信息在 stderr 中输出
        // time=00:00:10.00 格式
        const text = data.toString();
        const timeMatch = text.match(/time=(\d+):(\d+):(\d+)\.(\d+)/);
        if (timeMatch) {
          const hours = parseInt(timeMatch[1]);
          const minutes = parseInt(timeMatch[2]);
          const seconds = parseInt(timeMatch[3]);
          const totalSeconds = hours * 3600 + minutes * 60 + seconds;
          // 仅做粗略进度展示
          onProgress(Math.min(totalSeconds, 100));
        }
      }
    });

    proc.on('close', (code) => {
      resolve({
        success: code === 0,
        stderr,
        error: code !== 0 ? `FFmpeg 退出码: ${code}, ${stderr.slice(-500)}` : undefined,
      });
    });

    proc.on('error', (err) => {
      resolve({ success: false, error: err.message });
    });
  });
}
