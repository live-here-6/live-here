import type { TotalEvaluation } from '../api/evaluation.ts';
import type { Weights } from '../constants/score.ts';

// 저장한 집 상세에서 더 나은 동네로 넘어갈 때 펼쳐 둔 다시 확인 결과.
// 뒤로 가기로 상세에 돌아오면 한 번만 꺼내 써서, 확인 횟수를 또 쓰지 않고 그대로 펼친다
export interface KeptRecheck {
  id: string;
  result: TotalEvaluation;
  weights: Weights | null;
}

let kept: KeptRecheck | null = null;

export function keepRecheck(value: KeptRecheck) {
  kept = value;
}

// 그리는 중에는 읽기만 한다 (StrictMode가 초기값 함수를 두 번 부른다). 비우는 건 clearKeptRecheck
export function peekKeptRecheck(id: string): KeptRecheck | null {
  return kept?.id === id ? kept : null;
}

// 상세가 열린 뒤, 그리고 집 확인하기를 떠날 때(결과 저장 뒤 "보기", 나가기) 비운다.
// 떠나는 길에 상세를 지나가도 예전 결과를 펼치지 않게 한다
export function clearKeptRecheck() {
  kept = null;
}
