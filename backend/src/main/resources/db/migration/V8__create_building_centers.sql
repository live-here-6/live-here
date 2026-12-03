-- 건물관리번호(행안부 주소검색 bdMgtSn = 내비DB 건물관리번호) → 건물중심점 (내비DB, WGS84).
-- 시세 비교용 집 좌표를 찾는 데만 쓰고 화면에 내보내지 않는다 (보안각서). 지번 단위 평균인 parcel_coords와 키가 달라 따로 둔다.
CREATE TABLE building_centers (
    bd_mgt_sn  char(25)         PRIMARY KEY,
    lat        double precision NOT NULL,
    lng        double precision NOT NULL,
    source_ym  char(6)          NOT NULL,
    created_at timestamptz      NOT NULL
);
