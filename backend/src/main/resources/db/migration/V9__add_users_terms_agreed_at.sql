-- 이용약관, 개인정보 처리방침 동의 시각. NULL이면 아직 동의하지 않아서 FE가 약관 동의 화면을 보여 준다
ALTER TABLE users ADD COLUMN terms_agreed_at timestamptz;
