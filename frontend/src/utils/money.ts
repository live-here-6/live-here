// 금액은 API와 화면 모두 만원 단위다 (코드 컨벤션 8.6). 단위를 바꾸지 않고 쉼표만 붙인다.
export function formatManwon(manwon: number): string {
  return manwon.toLocaleString('ko-KR');
}
