package com.livehere.backend.domain.rent.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import com.livehere.backend.global.common.enums.AreaBand;
import com.livehere.backend.global.common.enums.BuildingType;
import com.livehere.backend.global.config.JpaAuditingConfig;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestConstructor;

// 좌표는 모두 지어낸 값 (내비DB 데이터 아님). 위도 0.001도 ≈ 111m
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(JpaAuditingConfig.class)
@TestConstructor(autowireMode = TestConstructor.AutowireMode.ALL)
class RentComparisonServiceTest {

    private static final double LAT = 37.0;
    private static final double LNG = 127.0;
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 3);

    private final RentComparisonService service;
    private final JdbcTemplate jdbcTemplate;
    private int nextMainNo = 1;

    // 서비스를 직접 만들어 다른 리포지토리 테스트와 같은 테스트 컨텍스트(DB 커넥션 풀)를 함께 쓴다
    RentComparisonServiceTest(JdbcTemplate jdbcTemplate) {
        this.service = new RentComparisonService(jdbcTemplate);
        this.jdbcTemplate = jdbcTemplate;
    }

    @Test
    void useMedianWithin500mWhenEnoughDeals() {
        long near = parcel(LAT + 0.003, LNG);   // 약 334m
        for (int rent : List.of(40, 50, 60, 70, 80)) {
            deal(near, "ROW_HOUSE", "24.00", TODAY.minusMonths(1), 1200, rent); // 빌라 4.6%: rent + 4.6
        }
        deal(near, "APT", "24.00", TODAY.minusMonths(1), 0, 999);              // 다른 종류
        deal(near, "ROW_HOUSE", "24.00", TODAY.minusYears(2), 0, 999);         // 1년 넘음
        deal(near, "ROW_HOUSE", "40.00", TODAY.minusMonths(1), 0, 999);        // 면적 밖
        deal(parcel(LAT + 0.0049, LNG + 0.0049), "ROW_HOUSE", "24.00", TODAY, 0, 999); // bbox 안, 반경 밖(약 680m)

        var result = service.compare(LAT, LNG, BuildingType.VILLA, new BigDecimal("24"), null, TODAY);

        assertThat(result.radiusMeters()).isEqualTo(500);
        assertThat(result.dealCount()).isEqualTo(5);
        assertThat(result.medianConvertedRent()).isCloseTo(64.6, within(1e-9));
        assertThat(result.areaMin()).isEqualByComparingTo("19.2");
        assertThat(result.areaMax()).isEqualByComparingTo("28.8");
        assertThat(result.deals().get(0)).satisfies(d -> {
            assertThat(d.address()).isEqualTo("서울특별시 테스트동 1-0");
            assertThat(d.contractType()).isEqualTo("UNKNOWN");
            assertThat(d.deposit()).isEqualTo(1200);
            assertThat(d.convertedRent()).isCloseTo(d.monthlyRent() + 4.6, within(1e-9));
        });
    }

    @Test
    void widenTo1kmThenGiveUp() {
        long far = parcel(LAT + 0.008, LNG);    // 약 890m
        for (int rent : List.of(40, 50, 60, 70, 80, 90)) {
            deal(far, "OFFICETEL", "18.00", TODAY.minusMonths(2), 0, rent);
        }

        var small = service.compare(LAT, LNG, BuildingType.OFFICETEL, null, AreaBand.SMALL, TODAY);
        assertThat(small.radiusMeters()).isEqualTo(1000);
        assertThat(small.dealCount()).isEqualTo(6);
        assertThat(small.medianConvertedRent()).isEqualTo(65.0);

        var medium = service.compare(LAT, LNG, BuildingType.OFFICETEL, null, AreaBand.MEDIUM, TODAY);
        assertThat(medium.enough()).isFalse();
        assertThat(medium.radiusMeters()).isEqualTo(1000);
        assertThat(medium.dealCount()).isZero();
    }

    @Test
    void notFoundParcelIsIgnored() {
        jdbcTemplate.update("""
                INSERT INTO parcel_coords (bjd_code, main_no, match_status, source, source_ym, created_at)
                VALUES ('1100010100', 999, 'NOT_FOUND', 'JUSO_NAVI', '202610', CURRENT_TIMESTAMP)
                """);

        assertThat(service.compare(LAT, LNG, BuildingType.APARTMENT, null, AreaBand.LARGE, TODAY).dealCount())
                .isZero();
    }

    @Test
    void conversionRateByBuildingType() {
        assertThat(RentComparisonService.conversionRate(BuildingType.APARTMENT)).isEqualTo(4.8);
        assertThat(RentComparisonService.conversionRate(BuildingType.VILLA)).isEqualTo(4.6);
        assertThat(RentComparisonService.conversionRate(BuildingType.OFFICETEL)).isEqualTo(6.1);
    }

    @Test
    void addressAndContractType() {
        assertThat(RentComparisonService.address("11620", "봉천동", "1-2")).isEqualTo("서울특별시 관악구 봉천동 1-2");
        assertThat(RentComparisonService.contractType("신규")).isEqualTo("NEW");
        assertThat(RentComparisonService.contractType("갱신")).isEqualTo("RENEWAL");
        assertThat(RentComparisonService.contractType(null)).isEqualTo("UNKNOWN");
    }

    @Test
    void medianOfEvenCount() {
        assertThat(RentComparisonService.median(List.of(4.0, 1.0, 3.0, 2.0))).isEqualTo(2.5);
    }

    private long parcel(double lat, double lng) {
        return jdbcTemplate.queryForObject("""
                INSERT INTO parcel_coords (bjd_code, main_no, lat, lng, match_status, source, source_ym, created_at)
                VALUES ('1100010100', ?, ?, ?, 'MATCHED', 'JUSO_NAVI', '202610', CURRENT_TIMESTAMP) RETURNING id
                """, Long.class, nextMainNo++, lat, lng);
    }

    private void deal(long parcelId, String type, String area, LocalDate date, int deposit, int monthlyRent) {
        jdbcTemplate.update("""
                INSERT INTO rent_deals (source_type, sgg_code, umd_name, jibun, parcel_coord_id, exclusive_area,
                    deal_date, deposit, monthly_rent, created_at)
                VALUES (?, '11000', '테스트동', '1-0', ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                """, type, parcelId, new BigDecimal(area), java.sql.Date.valueOf(date), deposit, monthlyRent);
    }
}
