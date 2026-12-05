package com.livehere.backend.domain.rent.service;

import com.livehere.backend.domain.rent.entity.RentSourceType;
import com.livehere.backend.global.common.enums.AreaBand;
import com.livehere.backend.global.common.enums.BuildingType;
import java.math.BigDecimal;
import java.sql.Date;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 평가할 집 주변 실거래 시세. bbox로 지번을 고르고 haversine으로 반경 안만 남긴 뒤,
 * 최근 1년, 같은 집 종류, 면적 조건의 거래로 "월세로 치면" 중앙값을 낸다.
 * 순서: 500m → 1km → 자료 부족. 면적 조건은 넓히지 않는다.
 * 집 좌표는 메모리에서만 쓰고 저장하지 않는다. 거래 좌표(내비DB)는 결과에 넣지 않는다.
 */
@Service
@Transactional(readOnly = true)
public class RentComparisonService {

    static final int[] RADII_METERS = {500, 1000};
    static final int MIN_DEALS = 5;
    private static final double METERS_PER_DEGREE_LAT = 111_320;
    private static final BigDecimal AREA_TOLERANCE = new BigDecimal("0.2");

    // 시군구코드 → 구 이름 (서울 25개 구). 거래 지번 주소를 만들 때만 쓴다
    private static final Map<String, String> SEOUL_GU = Map.ofEntries(
            Map.entry("11110", "종로구"), Map.entry("11140", "중구"), Map.entry("11170", "용산구"),
            Map.entry("11200", "성동구"), Map.entry("11215", "광진구"), Map.entry("11230", "동대문구"),
            Map.entry("11260", "중랑구"), Map.entry("11290", "성북구"), Map.entry("11305", "강북구"),
            Map.entry("11320", "도봉구"), Map.entry("11350", "노원구"), Map.entry("11380", "은평구"),
            Map.entry("11410", "서대문구"), Map.entry("11440", "마포구"), Map.entry("11470", "양천구"),
            Map.entry("11500", "강서구"), Map.entry("11530", "구로구"), Map.entry("11545", "금천구"),
            Map.entry("11560", "영등포구"), Map.entry("11590", "동작구"), Map.entry("11620", "관악구"),
            Map.entry("11650", "서초구"), Map.entry("11680", "강남구"), Map.entry("11710", "송파구"),
            Map.entry("11740", "강동구"));

    private final JdbcTemplate jdbcTemplate;

    public RentComparisonService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    /**
     * @param area 전용면적 ㎡. "잘 모르겠어요"면 null이고 areaBand 구간 전체로 비교
     */
    public RentComparison compare(double lat, double lng, BuildingType buildingType,
            BigDecimal area, AreaBand areaBand, LocalDate today) {
        BigDecimal[] areaRange = areaRange(area, areaBand);
        RentComparison result = null;
        for (int radius : RADII_METERS) {
            List<ComparedDeal> deals = deals(lat, lng, radius, buildingType, areaRange, today.minusYears(1));
            Double median = deals.size() >= MIN_DEALS
                    ? median(deals.stream().map(ComparedDeal::convertedRent).toList()) : null;
            result = new RentComparison(radius, areaRange[0], areaRange[1], deals, median);
            if (result.enough()) {
                return result;
            }
        }
        return result;
    }

    // 면적 범위는 [min, max] 양끝 포함, max가 null이면 위로 제한 없음
    private List<ComparedDeal> deals(double lat, double lng, int radius, BuildingType buildingType,
            BigDecimal[] areaRange, LocalDate from) {
        double dLat = radius / METERS_PER_DEGREE_LAT;
        double dLng = radius / (METERS_PER_DEGREE_LAT * Math.cos(Math.toRadians(lat)));
        return jdbcTemplate.query("""
                SELECT d.sgg_code, d.umd_name, d.jibun, d.building_name, d.floor, d.exclusive_area,
                    d.contract_type, d.deposit, d.monthly_rent, d.deal_date,
                    d.monthly_rent + d.deposit * ? / 100.0 / 12 AS converted_rent
                FROM parcel_coords p
                JOIN rent_deals d ON d.parcel_coord_id = p.id
                WHERE p.lat IS NOT NULL
                  AND point(p.lng, p.lat) <@ box(point(?, ?), point(?, ?))
                  AND 2 * 6371000 * asin(sqrt(power(sin(radians(p.lat - ?) / 2), 2)
                      + cos(radians(?)) * cos(radians(p.lat)) * power(sin(radians(p.lng - ?) / 2), 2))) <= ?
                  AND d.source_type = ?
                  AND d.deal_date >= ?
                  AND d.exclusive_area >= ?
                  AND (CAST(? AS numeric) IS NULL OR d.exclusive_area <= ?)
                ORDER BY d.deal_date DESC, d.id DESC
                """, (rs, i) -> new ComparedDeal(
                        address(rs.getString("sgg_code"), rs.getString("umd_name"), rs.getString("jibun")),
                        rs.getString("building_name"), rs.getObject("floor", Integer.class),
                        rs.getBigDecimal("exclusive_area"), contractType(rs.getString("contract_type")),
                        rs.getInt("deposit"), rs.getInt("monthly_rent"), rs.getDouble("converted_rent"),
                        rs.getDate("deal_date").toLocalDate()),
                conversionRate(buildingType),
                lng - dLng, lat - dLat, lng + dLng, lat + dLat,
                lat, lat, lng, radius,
                sourceType(buildingType).name(), Date.valueOf(from),
                areaRange[0], areaRange[1], areaRange[1]);
    }

    /** 서울 구 이름. 서울 밖 코드면 null */
    static String guName(String sggCode) {
        return SEOUL_GU.get(sggCode);
    }

    static String address(String sggCode, String umdName, String jibun) {
        String gu = SEOUL_GU.get(sggCode);
        return "서울특별시 " + (gu == null ? "" : gu + " ") + umdName + " " + jibun;
    }

    // 국토부 contractType: 신규 / 갱신 / 빈 값
    static String contractType(String raw) {
        if ("신규".equals(raw)) {
            return "NEW";
        }
        return "갱신".equals(raw) ? "RENEWAL" : "UNKNOWN";
    }

    /** 전용면적 ±20%, 모르면 면적 구간 전체. [min, max], max가 null이면 위로 제한 없음 */
    static BigDecimal[] areaRange(BigDecimal area, AreaBand areaBand) {
        return area != null
                ? new BigDecimal[] {area.multiply(BigDecimal.ONE.subtract(AREA_TOLERANCE)),
                        area.multiply(BigDecimal.ONE.add(AREA_TOLERANCE))}
                : bandRange(areaBand);
    }

    // SMALL ~20 / MEDIUM 20~33 / LARGE 33~ (경계값 20, 33은 두 구간 모두에 들어감)
    static BigDecimal[] bandRange(AreaBand band) {
        return switch (band) {
            case SMALL -> new BigDecimal[] {BigDecimal.ZERO, new BigDecimal("20")};
            case MEDIUM -> new BigDecimal[] {new BigDecimal("20"), new BigDecimal("33")};
            case LARGE -> new BigDecimal[] {new BigDecimal("33"), null};
        };
    }

    // 전월세전환율(%). 한국부동산원 서울 2026년 9월 (12/3 결정). 프론트 집 입력 미리보기와 같은 값이어야 한다
    public static double conversionRate(BuildingType buildingType) {
        return switch (buildingType) {
            case APARTMENT -> 4.8;
            case VILLA -> 4.6;
            case OFFICETEL -> 6.1;
        };
    }

    static RentSourceType sourceType(BuildingType buildingType) {
        return switch (buildingType) {
            case APARTMENT -> RentSourceType.APT;
            case OFFICETEL -> RentSourceType.OFFICETEL;
            case VILLA -> RentSourceType.ROW_HOUSE;
        };
    }

    static double median(List<Double> values) {
        List<Double> sorted = values.stream().sorted().toList();
        int mid = sorted.size() / 2;
        return sorted.size() % 2 == 1 ? sorted.get(mid) : (sorted.get(mid - 1) + sorted.get(mid)) / 2;
    }
}
