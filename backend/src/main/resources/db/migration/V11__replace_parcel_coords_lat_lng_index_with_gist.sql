-- 반경 비교의 사각형 조회를 2차원 공간 인덱스로 바꾼다.
-- B-tree (lat, lng)는 위도 범위로만 좁히고 경도는 그 안을 다 훑어서, 서울을 가로지르는 위도 띠 전체를 읽었다.
-- 쿼리는 point(lng, lat) <@ box(...) 조건으로 바뀌어 기존 인덱스를 더 쓰지 않으므로 함께 지운다.
CREATE INDEX idx_parcel_coords_point ON parcel_coords USING gist (point(lng, lat)) WHERE lat IS NOT NULL;
DROP INDEX idx_parcel_coords_lat_lng;
