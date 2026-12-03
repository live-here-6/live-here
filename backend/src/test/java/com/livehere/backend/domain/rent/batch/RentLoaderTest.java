package com.livehere.backend.domain.rent.batch;

import static org.assertj.core.api.Assertions.assertThat;

import com.livehere.backend.domain.rent.client.MolitRentClient;
import com.livehere.backend.domain.rent.entity.RentLoadStatus;
import com.livehere.backend.domain.rent.entity.RentSourceType;
import com.livehere.backend.domain.rent.repository.ParcelCoordRepository;
import com.livehere.backend.domain.rent.repository.RentLoadRunRepository;
import com.livehere.backend.global.config.JpaAuditingConfig;
import java.nio.file.Path;
import java.time.YearMonth;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestConstructor;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.web.client.RestClient;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(JpaAuditingConfig.class)
@TestConstructor(autowireMode = TestConstructor.AutowireMode.ALL)
class RentLoaderTest {

    private static final YearMonth YM = YearMonth.of(2026, 10);

    private final ParcelCoordRepository parcelCoordRepository;
    private final RentLoadRunRepository rentLoadRunRepository;
    private final JdbcTemplate jdbcTemplate;
    private final PlatformTransactionManager transactionManager;

    RentLoaderTest(ParcelCoordRepository parcelCoordRepository, RentLoadRunRepository rentLoadRunRepository,
            JdbcTemplate jdbcTemplate, PlatformTransactionManager transactionManager) {
        this.parcelCoordRepository = parcelCoordRepository;
        this.rentLoadRunRepository = rentLoadRunRepository;
        this.jdbcTemplate = jdbcTemplate;
        this.transactionManager = transactionManager;
    }

    @Test
    void loadMatchesParcelsAndRerunReplacesUnit(@TempDir Path dir) throws Exception {
        NaviDb navi = FakeNaviDb.load(dir);
        var loader = loader(new StubClient(List.of(
                deal("10", null), deal("10", null),   // 단지: 좌표 있음, 지번 한 번만 저장
                deal("11", null),                     // 중심점 없음 → NOT_FOUND
                deal("12", "0000001"),                // 내비DB에 없는 지번 → 도로명으로 찾음
                deal("12-*", null))));                // 지번 형식 이상 → 좌표 없이 저장

        loader.loadAll(navi, "202610", List.of(FakeNaviDb.SGG), List.of(YM));
        loader.loadAll(navi, "202610", List.of(FakeNaviDb.SGG), List.of(YM));

        assertThat(count("SELECT count(*) FROM rent_deals WHERE source_type = 'APT'")).isEqualTo(5);
        assertThat(count("SELECT count(*) FROM rent_deals WHERE parcel_coord_id IS NULL")).isEqualTo(3); // 12-* × 3종
        assertThat(count("SELECT count(*) FROM parcel_coords WHERE match_status = 'MATCHED'")).isEqualTo(2);
        assertThat(count("SELECT count(*) FROM parcel_coords WHERE match_status = 'NOT_FOUND'")).isEqualTo(1);
        var runs = rentLoadRunRepository.findAll();
        assertThat(runs).hasSize(3).allSatisfy(run -> {
            assertThat(run.getStatus()).isEqualTo(RentLoadStatus.SUCCESS);
            assertThat(run.getFetchedCount()).isEqualTo(5);
            assertThat(run.getMatchedCount()).isEqualTo(3);
        });
    }

    @Test
    void failedFetchKeepsPreviousDealsAndRecordsFailure(@TempDir Path dir) throws Exception {
        NaviDb navi = FakeNaviDb.load(dir);
        loader(new StubClient(List.of(deal("10", null)))).loadAll(navi, "202610", List.of(FakeNaviDb.SGG), List.of(YM));

        loader(new StubClient(null)).loadAll(navi, "202610", List.of(FakeNaviDb.SGG), List.of(YM));

        assertThat(count("SELECT count(*) FROM rent_deals")).isEqualTo(3);
        assertThat(rentLoadRunRepository.findAll()).hasSize(3).allSatisfy(run -> {
            assertThat(run.getStatus()).isEqualTo(RentLoadStatus.FAILED);
            assertThat(run.getErrorMessage()).contains("테스트 실패");
        });
    }

    private RentLoader loader(MolitRentClient client) {
        return new RentLoader(client, parcelCoordRepository, rentLoadRunRepository, jdbcTemplate, transactionManager);
    }

    private long count(String sql) {
        return jdbcTemplate.queryForObject(sql, Long.class);
    }

    private static Map<String, String> deal(String jibun, String roadCode) {
        var item = new java.util.HashMap<>(Map.of("umdNm", FakeNaviDb.UMD, "jibun", jibun,
                "dealYear", "2026", "dealMonth", "10", "dealDay", "5", "deposit", "1,000", "monthlyRent", "50"));
        if (roadCode != null) {
            item.put("roadnmcd", roadCode);
            item.put("roadnmbonbun", "5");
        }
        return item;
    }

    private static final class StubClient extends MolitRentClient {

        private final List<Map<String, String>> items;

        StubClient(List<Map<String, String>> items) {
            super(RestClient.builder(), "");
            this.items = items;
        }

        @Override
        public List<Map<String, String>> fetch(RentSourceType type, String sggCode, YearMonth dealYm) {
            if (items == null) {
                throw new IllegalStateException("테스트 실패");
            }
            return items;
        }
    }
}
