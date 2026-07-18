export interface Condition {
  left: '_' | 'page' | 'bv' | 'favTime' | 'cTime' | 'duration' | 'play' | 'favorite' | 'danmaku' | 'avTitle' | 'clipTitle';
  operator: ':' | '!' | '<' | '>';
  right: string;
}

export type ConditionGroup = Condition[];
export type ConditionSet = ConditionGroup[];
