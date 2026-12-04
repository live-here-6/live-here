// 첫 로그인 뒤 약관 동의 화면
export const TERMS_AGREEMENT_PATH = '/terms';

// 마이페이지 안내 섹션과 약관 동의 화면의 "보기"가 여는 문서
export const POLICY_PATH = {
  TERMS: '/policies/terms',
  PRIVACY: '/policies/privacy',
  DATA_SOURCES: '/policies/data-sources',
} as const;

// shortcut: 구글 폼을 아직 만들지 않아서 비워 둔다. 폼 링크가 생기면 여기에 넣으면 문의하기가 열린다
export const CONTACT_FORM_URL: string | null = null;
