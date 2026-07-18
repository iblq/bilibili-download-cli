import os from 'node:os';

export function getOS(): string {
  const platform = os.platform();
  switch (platform) {
    case 'win32': return 'win';
    case 'darwin': return 'mac';
    case 'linux': return 'linux';
    default: return platform;
  }
}

export function getArch(): string {
  const arch = os.arch();
  switch (arch) {
    case 'x64': return 'amd64';
    case 'arm64': return 'arm64';
    default: return arch;
  }
}

export function getExeSuffix(): string {
  return os.platform() === 'win32' ? '.exe' : '';
}

export function getFFmpegOSArch(): string {
  const map: Record<string, string> = {
    'linux_amd64': 'linux_amd64',
    'linux_arm64': 'linux_arm64',
    'win_amd64': 'win_amd64',
    'win_arm64': 'win_arm64',
    'mac_amd64': 'mac_amd64',
    'mac_arm64': 'mac_arm64',
  };
  return map[`${getOS()}_${getArch()}`] ?? '';
}
