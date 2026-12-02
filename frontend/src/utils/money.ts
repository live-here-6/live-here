// 백엔드는 금액을 원 단위로 준다. 화면에는 만원 단위로 보여 준다 (코드 컨벤션 8.6).
export function toManwon(won: number): number {
  return Math.round(won / 10_000);
}

export function formatManwon(won: number): string {
  return `${toManwon(won).toLocaleString('ko-KR')}만원`;
}
