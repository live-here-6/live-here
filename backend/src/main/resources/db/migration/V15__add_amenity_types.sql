-- 생활시설 12개 추가 (#215): 은행, 카페, 코인세탁소, 목욕탕, 빵집, 동물병원, 반찬가게, 필라테스, 스터디카페, 올리브영, 서점, 우체국. 기존 값은 그대로 둔다.
ALTER TABLE user_criteria_amenities DROP CONSTRAINT ck_user_criteria_amenity_type;
ALTER TABLE user_criteria_amenities ADD CONSTRAINT ck_user_criteria_amenity_type CHECK (amenity_type IN (
    'CONVENIENCE_STORE', 'MART', 'DAISO', 'HOSPITAL', 'PHARMACY', 'PARK', 'GYM', 'LIBRARY', 'SUBWAY',
    'BANK', 'CAFE', 'COIN_LAUNDRY', 'BATHHOUSE', 'BAKERY', 'ANIMAL_HOSPITAL', 'SIDE_DISH',
    'PILATES', 'STUDY_CAFE', 'OLIVE_YOUNG', 'BOOKSTORE', 'POST_OFFICE'
));
ALTER TABLE evaluation_amenities DROP CONSTRAINT ck_evaluation_amenity_type;
ALTER TABLE evaluation_amenities ADD CONSTRAINT ck_evaluation_amenity_type CHECK (amenity_type IN (
    'CONVENIENCE_STORE', 'MART', 'DAISO', 'HOSPITAL', 'PHARMACY', 'PARK', 'GYM', 'LIBRARY', 'SUBWAY',
    'BANK', 'CAFE', 'COIN_LAUNDRY', 'BATHHOUSE', 'BAKERY', 'ANIMAL_HOSPITAL', 'SIDE_DISH',
    'PILATES', 'STUDY_CAFE', 'OLIVE_YOUNG', 'BOOKSTORE', 'POST_OFFICE'
));
