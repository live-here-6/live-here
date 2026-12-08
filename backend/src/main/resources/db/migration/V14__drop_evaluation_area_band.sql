-- '잘 모르겠어요'(면적 구간) 삭제 (#189). 전용면적만 받는다.
-- 운영 DB에 구간으로 저장된 집은 0건이었다(12/8 확인). 로컬 DB에 남은 구간 기록은 함께 지운다.
DELETE FROM evaluations WHERE exclusive_area IS NULL;
ALTER TABLE evaluations DROP CONSTRAINT ck_evaluations_area;
ALTER TABLE evaluations DROP COLUMN area_band;
ALTER TABLE evaluations ALTER COLUMN exclusive_area SET NOT NULL;
ALTER TABLE evaluations ADD CONSTRAINT ck_evaluations_area CHECK (exclusive_area BETWEEN 10 AND 85);
