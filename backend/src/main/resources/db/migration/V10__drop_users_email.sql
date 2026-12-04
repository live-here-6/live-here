-- 이메일은 쓰는 곳이 없어 받지 않기로 함 (#123). 이미 저장된 이메일도 함께 지운다
ALTER TABLE users DROP COLUMN email;
