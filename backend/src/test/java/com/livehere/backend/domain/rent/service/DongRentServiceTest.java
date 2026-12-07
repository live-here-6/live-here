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

// 좌표는 모두 지어낸 값 (내비DB 데이터 아님). 위도 0.01도 ≈ 1.1km
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(JpaAuditingConfig.class)
@TestConstructor(autowireMode = TestConstructor.AutowireMode.ALL)
class DongRentServiceTest {

    private static final double LAT = 37.0;
    private static final double LNG = 127.0;
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 3);

    private final DongRentService service;
    private final JdbcTemplate jdbcTemplate;
    private int nextMainNo = 1;

    DongRentServiceTest(JdbcTemplate jdbcTemplate) {
        this.service = new DongRentService(jdbcTemplate);
        this.jdbcTemplate = jdbcTemplate;
    }

    @Test
    void groupsByDongWithMedianAndCenterInsideRadius() {
        // A동: 대표점 약 1.1km 북쪽, 조건에 맞는 거래 5건 (지번 두 곳)
        long a1 = parcel("1162010100", LAT + 0.009, LNG);
        long a2 = parcel("1162010100", LAT + 0.011, LNG);
        for (int rent : List.of(40, 50, 60)) {
            deal(a1, "봉천동", "ROW_HOUSE", "24.00", TODAY.minusMonths(2), 0, rent);
        }
        for (int rent : List.of(70, 80)) {
            deal(a2, "봉천동", "ROW_HOUSE", "24.00", TODAY.minusMonths(2), 0, rent);
        }
        deal(a1, "봉천동", "APT", "24.00", TODAY.minusMonths(2), 0, 999);         // 다른 종류
        deal(a1, "봉천동", "ROW_HOUSE", "50.00", TODAY.minusMonths(2), 0, 999);   // 면적 밖
        deal(a1, "봉천동", "ROW_HOUSE", "24.00", TODAY.minusYears(2), 0, 999);    // 1년 넘음
        // B동: 반경 안이지만 거래 4건 → 제외
        long b = parcel("1162010200", LAT - 0.01, LNG);
        for (int i = 0; i < 4; i++) {
            deal(b, "신림동", "ROW_HOUSE", "24.00", TODAY.minusMonths(1), 0, 50);
        }
        // C동: 거래는 충분하지만 대표점이 약 3.6km → 제외
        long c = parcel("1162010300", LAT + 0.0325, LNG);
        for (int i = 0; i < 5; i++) {
            deal(c, "남현동", "ROW_HOUSE", "24.00", TODAY.minusMonths(1), 0, 50);
        }

        var dongs = service.nearbyDongs(LAT, LNG, 3000, BuildingType.VILLA, new BigDecimal("24"), null, TODAY);

        assertThat(dongs).hasSize(1);
        DongRent a = dongs.getFirst();
        assertThat(a.bjdCode()).isEqualTo("1162010100");
        assertThat(a.sggName()).isEqualTo("관악구");
        assertThat(a.dongName()).isEqualTo("봉천동");
        assertThat(a.dealCount()).isEqualTo(5);
        assertThat(a.medianConvertedRent()).isCloseTo(60.0, within(1e-9));
        // 거래 가중 평균: (0.009×3 + 0.011×2) / 5 = 0.0098
        assertThat(a.centerLat()).isCloseTo(LAT + 0.0098, within(1e-9));
    }

    @Test
    void areaBandUsesWholeBand() {
        long p = parcel("1162010100", LAT + 0.005, LNG);
        for (String area : List.of("12.00", "15.00", "18.00", "19.00", "20.00")) {
            deal(p, "봉천동", "OFFICETEL", area, TODAY.minusMonths(1), 1200, 50); // 오피스텔 6.1%: 50 + 6.1
        }

        var dongs = service.nearbyDongs(LAT, LNG, 3000, BuildingType.OFFICETEL, null, AreaBand.SMALL, TODAY);

        assertThat(dongs).singleElement().satisfies(d -> {
            assertThat(d.dealCount()).isEqualTo(5);
            assertThat(d.medianConvertedRent()).isCloseTo(56.1, within(1e-9));
        });
    }

    private long parcel(String bjdCode, double lat, double lng) {
        return jdbcTemplate.queryForObject("""
                INSERT INTO parcel_coords (bjd_code, main_no, lat, lng, match_status, source, source_ym, created_at)
                VALUES (?, ?, ?, ?, 'MATCHED', 'JUSO_NAVI', '202610', CURRENT_TIMESTAMP) RETURNING id
                """, Long.class, bjdCode, nextMainNo++, lat, lng);
    }

    private void deal(long parcelId, String dong, String type, String area, LocalDate date, int deposit,
            int monthlyRent) {
        jdbcTemplate.update("""
                INSERT INTO rent_deals (source_type, sgg_code, umd_name, jibun, parcel_coord_id, exclusive_area,
                    deal_date, deposit, monthly_rent, created_at)
                VALUES (?, '11620', ?, '1-0', ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                """, type, dong, parcelId, new BigDecimal(area), java.sql.Date.valueOf(date), deposit, monthlyRent);
    }
}
