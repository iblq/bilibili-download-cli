export interface FavList {
  fId: number;
  title: string;
  ownerId: number;
  ownerName: string;
  mediaCount: number;
}

export interface UserInfo {
  name: string;
  uid: number;
  face: string;
  level: number;
}

export interface DownloadTask {
  url: string;
  avId: string;
  qn: number;
  page: number;
  clipTitle: string;
  outputPath: string;
}

export interface DownloadResult {
  task: DownloadTask;
  success: boolean;
  outputPath?: string;
  error?: string;
  fileSize?: number;
  duration?: number;
}

export interface BatchTask {
  url: string;
  remark?: string;
  stopConditions: ConditionGroup[];
  downloadConditions: ConditionGroup[];
  includeBoundsBV: boolean;
  alertAfterComplete: boolean;
  startPage: number;
}

export interface Condition {
  left: '_' | 'page' | 'bv' | 'favTime' | 'cTime' | 'avTitle' | 'clipTitle';
  operator: ':' | '!' | '<' | '>';
  right: string;
}

export type ConditionGroup = Condition[];
