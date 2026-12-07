package com.livehere.backend.domain.rent.service;

import com.livehere.backend.global.common.enums.AreaBand;
import com.livehere.backend.global.common.enums.BuildingType;
import java.math.BigDecimal;
import java.sql.Date;
import java.time.LocalDate;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 기준점 주변 법정동별 시세 (동네 추천). 반경 비교와 같은 조건(집 종류, 면적 ±20% 또는 구간, 최근 1년)으로
 * 동 전체 거래를 모아 중앙값을 내고, 거래 지번 좌표 평균(대표점)이 반경 안인 동만 남긴다.
 * 동 경계가 반경에 걸쳐도 그 동 거래는 전부 센다. 거래가 MIN_DEALS 미만인 동은 뺀다.
 */
@Service
@Transactional(readOnly = true)
public class DongRentService {

    static final int MIN_DEALS = RentComparisonService.MIN_DEALS;
    private static final double METERS_PER_DEGREE_LAT = 111_320;
    // 대표점이 반경 안이어도 동의 지번은 반경 밖에 있을 수 있어 동 코드를 찾을 때는 조금 넓게 본다
    private static final int SEARCH_MARGIN_METERS = 1000;

    private final JdbcTemplate jdbcTemplate;

    public DongRentService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public List<DongRent> nearbyDongs(double lat, double lng, int radiusMeters, BuildingType buildingType,
            BigDecimal area, AreaBand areaBand, LocalDate today) {
        BigDecimal[] areaRange = RentComparisonService.areaRange(area, areaBand);
        double search = radiusMeters + SEARCH_MARGIN_METERS;
        double dLat = search / METERS_PER_DEGREE_LAT;
        double dLng = search / (METERS_PER_DEGREE_LAT * Math.cos(Math.toRadians(lat)));
        return jdbcTemplate.query("""
                WITH near AS (
                    SELECT DISTINCT p.bjd_code FROM parcel_coords p
                    WHERE p.lat IS NOT NULL AND point(p.lng, p.lat) <@ box(point(?, ?), point(?, ?))
                ), dong AS (
                    SELECT p.bjd_code, min(d.sgg_code) AS sgg_code, min(d.umd_name) AS umd_name, count(*) AS deal_count,
                        percentile_cont(0.5) WITHIN GROUP (ORDER BY d.monthly_rent + d.deposit * ? / 100.0 / 12) AS median,
                        avg(p.lat) AS center_lat, avg(p.lng) AS center_lng
                    FROM near n
                    JOIN parcel_coords p ON p.bjd_code = n.bjd_code AND p.lat IS NOT NULL
                    JOIN rent_deals d ON d.parcel_coord_id = p.id
                    WHERE d.source_type = ?
                      AND d.deal_date >= ?
                      AND d.exclusive_area >= ?
                      AND (CAST(? AS numeric) IS NULL OR d.exclusive_area <= ?)
                    GROUP BY p.bjd_code
                    HAVING count(*) >= ?
                )
                SELECT * FROM dong
                WHERE 2 * 6371000 * asin(sqrt(power(sin(radians(center_lat - ?) / 2), 2)
                    + cos(radians(?)) * cos(radians(center_lat)) * power(sin(radians(center_lng - ?) / 2), 2))) <= ?
                ORDER BY bjd_code
                """, (rs, i) -> new DongRent(rs.getString("bjd_code"),
                        RentComparisonService.guName(rs.getString("sgg_code")), rs.getString("umd_name"),
                        rs.getInt("deal_count"), rs.getDouble("median"),
                        rs.getDouble("center_lat"), rs.getDouble("center_lng")),
                lng - dLng, lat - dLat, lng + dLng, lat + dLat,
                RentComparisonService.conversionRate(buildingType),
                RentComparisonService.sourceType(buildingType).name(), Date.valueOf(today.minusYears(1)),
                areaRange[0], areaRange[1], areaRange[1], MIN_DEALS,
                lat, lat, lng, radiusMeters);
    }
}
