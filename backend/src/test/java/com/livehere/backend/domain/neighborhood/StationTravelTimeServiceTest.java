package com.livehere.backend.domain.neighborhood;

import static org.assertj.core.api.Assertions.assertThat;

import com.livehere.backend.domain.neighborhood.station.StationTravelTimeClient;
import com.livehere.backend.domain.neighborhood.station.StationTravelTimeService;
import com.livehere.backend.domain.neighborhood.station.StationTravelTimeService.Pair;
import com.livehere.backend.global.config.JpaAuditingConfig;
import java.util.List;
import java.util.Map;
import java.util.OptionalInt;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestConstructor;

// 역코드는 V12에 들어 있는 실제 코드 (0239 홍대입구 2호선, 0222 강남 2호선, 0230 신림 2호선)
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(JpaAuditingConfig.class)
@TestConstructor(autowireMode = TestConstructor.AutowireMode.ALL)
class StationTravelTimeServiceTest {

    private final JdbcTemplate jdbcTemplate;

    StationTravelTimeServiceTest(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Test
    void asksOnlyMissingPairsOnceAndCachesThem() {
        CountingClient client = new CountingClient(true, false);
        var service = new StationTravelTimeService(jdbcTemplate, client);
        Pair hongdaeToGangnam = new Pair("0239", "0222");
        Pair sillimToGangnam = new Pair("0230", "0222");

        Map<Pair, Integer> first = service.seconds(List.of(hongdaeToGangnam, sillimToGangnam, hongdaeToGangnam));
        Map<Pair, Integer> second = service.seconds(List.of(hongdaeToGangnam, sillimToGangnam));

        assertThat(first).containsEntry(hongdaeToGangnam, 1800).containsEntry(sillimToGangnam, 1800);
        assertThat(second).isEqualTo(first);
        assertThat(client.calls.get()).isEqualTo(2);
        assertThat(jdbcTemplate.queryForObject("SELECT count(*) FROM station_travel_times", Integer.class))
                .isEqualTo(2);
    }

    @Test
    void estimatesAreNotCached() {
        CountingClient client = new CountingClient(false, false);
        var service = new StationTravelTimeService(jdbcTemplate, client);

        service.seconds(List.of(new Pair("0239", "0222")));
        service.seconds(List.of(new Pair("0239", "0222")));

        assertThat(client.calls.get()).isEqualTo(2);
        assertThat(jdbcTemplate.queryForObject("SELECT count(*) FROM station_travel_times", Integer.class))
                .isZero();
    }

    @Test
    void failedPairIsLeftOutAndAskedAgainNextTime() {
        CountingClient client = new CountingClient(true, true);
        var service = new StationTravelTimeService(jdbcTemplate, client);

        assertThat(service.seconds(List.of(new Pair("0239", "0222")))).isEmpty();
        assertThat(service.seconds(List.of(new Pair("0239", "0222")))).isEmpty();
        assertThat(client.calls.get()).isEqualTo(2);
    }

    private static final class CountingClient implements StationTravelTimeClient {
        private final boolean cacheable;
        private final boolean fail;
        private final AtomicInteger calls = new AtomicInteger();

        CountingClient(boolean cacheable, boolean fail) {
            this.cacheable = cacheable;
            this.fail = fail;
        }

        @Override
        public OptionalInt seconds(String fromCode, String toCode) {
            calls.incrementAndGet();
            if (fail) {
                throw new IllegalStateException("키 승인 전");
            }
            return OptionalInt.of(1800);
        }

        @Override
        public boolean cacheable() {
            return cacheable;
        }
    }
}
