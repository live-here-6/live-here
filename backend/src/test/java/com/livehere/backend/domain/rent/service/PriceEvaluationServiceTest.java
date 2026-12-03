package com.livehere.backend.domain.rent.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;

import com.livehere.backend.global.common.enums.AreaBand;
import com.livehere.backend.global.common.enums.BuildingType;
import com.livehere.backend.global.config.JpaAuditingConfig;
import com.livehere.backend.global.exception.BusinessException;
import java.math.BigDecimal;
import java.sql.Date;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestConstructor;

// 좌표, 건물관리번호는 모두 지어낸 값 (내비DB 데이터 아님). 위도 0.001도 ≈ 111m
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(JpaAuditingConfig.class)
@TestConstructor(autowireMode = TestConstructor.AutowireMode.ALL)
class PriceEvaluationServiceTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 3);
    // 거래가 모인 곳 (37.0, 127.0)과 거래가 없는 곳 (37.1, 127.0)
    private static final double NEAR_LAT = 37.0;
    private static final double FAR_LAT = 37.1;
    private static final double LNG = 127.0;
    private static final String BUILDING_NEAR_DEALS = "1100000000000000000000001";

    private final JdbcTemplate jdbcTemplate;
    private final PriceEvaluationService service;

    PriceEvaluationServiceTest(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
        this.service = new PriceEvaluationService(new BuildingCenterService(jdbcTemplate),
                new RentComparisonService(jdbcTemplate));
    }

    @BeforeEach
    void setUp() {
        jdbcTemplate.update("""
                INSERT INTO building_centers (bd_mgt_sn, lat, lng, source_ym, created_at)
                VALUES (?, ?, ?, '202610', CURRENT_TIMESTAMP)
                """, BUILDING_NEAR_DEALS, NEAR_LAT + 0.001, LNG);
        long parcel = jdbcTemplate.queryForObject("""
                INSERT INTO parcel_coords (bjd_code, main_no, lat, lng, match_status, source, source_ym, created_at)
                VALUES ('1162010100', 1, ?, ?, 'MATCHED', 'JUSO_NAVI', '202610', CURRENT_TIMESTAMP) RETURNING id
                """, Long.class, NEAR_LAT, LNG);
        // 오피스텔 6.1%: 보증금 1200 → +6.1. 환산 46.1, 56.1, 66.1, 76.1, 86.1 → 중앙값 66.1
        for (int rent : List.of(40, 50, 60, 70, 80)) {
            jdbcTemplate.update("""
                    INSERT INTO rent_deals (source_type, sgg_code, umd_name, jibun, parcel_coord_id, exclusive_area,
                        deal_date, deposit, monthly_rent, contract_type, created_at)
                    VALUES ('OFFICETEL', '11620', '봉천동', '1', ?, 24, ?, 1200, ?, '신규', CURRENT_TIMESTAMP)
                    """, parcel, Date.valueOf(TODAY.minusMonths(1)), rent);
        }
    }

    @Test
    void useBuildingCenterWhenFound() {
        // 요청 좌표는 거래 없는 곳이지만 건물관리번호의 내비DB 중심점으로 비교한다
        var result = service.evaluate(request(FAR_LAT, BUILDING_NEAR_DEALS, new BigDecimal("24"), null, 1200, 54),
                TODAY);

        assertThat(result.dealCount()).isEqualTo(5);
        assertThat(result.radiusMeters()).isEqualTo(500);
        assertThat(result.medianConvertedRent()).isCloseTo(66.1, within(1e-9));
        // 입력 54 + 6.1 = 60.1 → diffRate (60.1 - 66.1) / 66.1 = -9.08% → -9.1 → 점수 98.2 → 98
        assertThat(result.inputConvertedRent()).isCloseTo(60.1, within(1e-9));
        assertThat(result.diffRate()).isEqualByComparingTo("-9.1");
        assertThat(result.priceScore()).isEqualTo(98);
        assertThat(result.areaMin()).isEqualByComparingTo("19.2");
        assertThat(result.deals()).hasSize(5).allSatisfy(d -> {
            assertThat(d.address()).isEqualTo("서울특별시 관악구 봉천동 1");
            assertThat(d.contractType()).isEqualTo("NEW");
        });
    }

    @Test
    void fallBackToRequestCoordinateWhenBuildingMissing() {
        var unknownBuilding = service.evaluate(
                request(NEAR_LAT, "1100000000000000000000999", null, AreaBand.MEDIUM, 1200, 60), TODAY);
        var pin = service.evaluate(request(NEAR_LAT, null, null, AreaBand.MEDIUM, 1200, 60), TODAY);

        assertThat(unknownBuilding.dealCount()).isEqualTo(5);
        assertThat(pin.priceScore()).isEqualTo(unknownBuilding.priceScore()).isNotNull();
        assertThat(unknownBuilding.areaMax()).isEqualByComparingTo("33");
    }

    @Test
    void notEnoughDealsGivesNullScore() {
        var result = service.evaluate(request(FAR_LAT, null, new BigDecimal("24"), null, 0, 50), TODAY);

        assertThat(result.priceScore()).isNull();
        assertThat(result.medianConvertedRent()).isNull();
        assertThat(result.diffRate()).isNull();
        assertThat(result.dealCount()).isZero();
        assertThat(result.radiusMeters()).isEqualTo(1000);
        assertThat(result.inputConvertedRent()).isEqualTo(50.0);
    }

    @Test
    void rejectInvalidInput() {
        assertInvalid(request(NEAR_LAT, null, null, null, 0, 50));                          // 면적 둘 다 없음
        assertInvalid(request(NEAR_LAT, null, new BigDecimal("24"), AreaBand.SMALL, 0, 50)); // 둘 다 있음
        assertInvalid(request(NEAR_LAT, null, new BigDecimal("9.99"), null, 0, 50));
        assertInvalid(request(NEAR_LAT, null, new BigDecimal("85.01"), null, 0, 50));
        assertInvalid(request(NEAR_LAT, null, new BigDecimal("24"), null, -1, 50));
        assertInvalid(new PriceEvaluationRequest(Double.NaN, LNG, null, BuildingType.OFFICETEL,
                new BigDecimal("24"), null, 0, 50));
        assertInvalid(new PriceEvaluationRequest(NEAR_LAT, LNG, null, null, new BigDecimal("24"), null, 0, 50));
    }

    private void assertInvalid(PriceEvaluationRequest request) {
        assertThatThrownBy(() -> service.evaluate(request, TODAY)).isInstanceOf(BusinessException.class);
    }

    private static PriceEvaluationRequest request(double lat, String bdMgtSn, BigDecimal area, AreaBand band,
            int deposit, int monthlyRent) {
        return new PriceEvaluationRequest(lat, LNG, bdMgtSn, BuildingType.OFFICETEL, area, band, deposit,
                monthlyRent);
    }
}
