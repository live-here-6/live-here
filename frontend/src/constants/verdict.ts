// 판정 기준 (12/1 확정): 80점 이상 살각, 60점 이상 고민각, 그 밑은 패스각
export const VERDICT = {
  GOOD: 'GOOD',
  MAYBE: 'MAYBE',
  PASS: 'PASS',
} as const;

export type Verdict = (typeof VERDICT)[keyof typeof VERDICT];

export const VERDICT_LABEL: Record<Verdict, string> = {
  GOOD: '살각',
  MAYBE: '고민각',
  PASS: '패스각',
};

export const VERDICT_THRESHOLD = {
  GOOD: 80,
  MAYBE: 60,
} as const;
