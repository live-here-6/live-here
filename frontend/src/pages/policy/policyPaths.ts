// 첫 로그인 뒤 약관 동의 화면
export const TERMS_AGREEMENT_PATH = '/terms';

// 마이페이지 안내 섹션과 약관 동의 화면의 "보기"가 여는 문서
export const POLICY_PATH = {
  TERMS: '/policies/terms',
  PRIVACY: '/policies/privacy',
  DATA_SOURCES: '/policies/data-sources',
} as const;

// 마이페이지 문의하기: 구글 폼 "여기살각 문의하기" 응답 링크 (새 창으로 연다)
export const CONTACT_FORM_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSeDfmGsMSgITrC2iwxhQiyh4rTzWOPn_SIUoDqdT5NNHZ8tig/viewform';
