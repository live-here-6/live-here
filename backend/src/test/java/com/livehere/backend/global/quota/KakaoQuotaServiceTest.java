package com.livehere.backend.global.quota;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.livehere.backend.global.exception.BusinessException;
import com.livehere.backend.global.exception.ErrorCode;
import com.livehere.backend.global.quota.KakaoQuota.Kind;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

class KakaoQuotaServiceTest {
    // 2026-12-10 23:58 KST
    private static final Instant START = Instant.parse("2026-12-10T14:58:00Z");

    private final MutableClock clock = new MutableClock(START);
    private final KakaoQuotaService service = new KakaoQuotaService(clock, 3, 2, 4);

    @Test
    void blocksCheckOverPerMinuteLimitAndAllowsAfterOneMinute() {
        service.consume(1L, Kind.CHECK);
        service.consume(1L, Kind.CHECK);
        assertError(() -> service.consume(1L, Kind.CHECK), ErrorCode.TOO_MANY_REQUESTS);

        clock.plus(Duration.ofSeconds(61));
        assertThatCode(() -> service.consume(1L, Kind.CHECK)).doesNotThrowAnyException();
    }

    @Test
    void blocksCheckOverDailyLimitUntilSeoulMidnight() {
        service.consume(1L, Kind.CHECK);
        service.consume(1L, Kind.CHECK);
        clock.plus(Duration.ofSeconds(61));
        service.consume(1L, Kind.CHECK);
        assertError(() -> service.consume(1L, Kind.CHECK), ErrorCode.DAILY_CHECK_LIMIT_EXCEEDED);

        // 00:00 KST가 지나면 다시 센다
        clock.plus(Duration.ofMinutes(1));
        assertThatCode(() -> service.consume(1L, Kind.CHECK)).doesNotThrowAnyException();
    }

    @Test
    void blockedRequestsDoNotCount() {
        service.consume(1L, Kind.CHECK);
        service.consume(1L, Kind.CHECK);
        assertError(() -> service.consume(1L, Kind.CHECK), ErrorCode.TOO_MANY_REQUESTS);
        assertError(() -> service.consume(1L, Kind.CHECK), ErrorCode.TOO_MANY_REQUESTS);

        // 막힌 두 번은 하루 횟수에 들어가지 않아 한 번 더 된다
        clock.plus(Duration.ofSeconds(61));
        assertThatCode(() -> service.consume(1L, Kind.CHECK)).doesNotThrowAnyException();
    }

    @Test
    void lookupHasOnlyPerMinuteLimitAndDoesNotUseCheckCount() {
        for (int i = 0; i < 4; i++) {
            service.consume(1L, Kind.LOOKUP);
        }
        assertError(() -> service.consume(1L, Kind.LOOKUP), ErrorCode.TOO_MANY_REQUESTS);
        assertThatCode(() -> service.consume(1L, Kind.CHECK)).doesNotThrowAnyException();
    }

    @Test
    void countsEachUserSeparately() {
        service.consume(1L, Kind.CHECK);
        service.consume(1L, Kind.CHECK);
        assertThatCode(() -> service.consume(2L, Kind.CHECK)).doesNotThrowAnyException();
    }

    @Test
    void refundGivesBackDailyAndMinuteCount() {
        service.consume(1L, Kind.CHECK);
        service.consume(1L, Kind.CHECK);
        service.refund(1L, Kind.CHECK);
        // 1분 한도 2번 중 1번을 돌려받아 한 번 더 된다
        assertThatCode(() -> service.consume(1L, Kind.CHECK)).doesNotThrowAnyException();
        clock.plus(Duration.ofSeconds(61));
        service.refund(1L, Kind.CHECK);
        // 하루 3번 중 1번을 돌려받아 두 번 더 된다
        service.consume(1L, Kind.CHECK);
        service.consume(1L, Kind.CHECK);
        assertError(() -> service.consume(1L, Kind.CHECK), ErrorCode.DAILY_CHECK_LIMIT_EXCEEDED);
    }

    @Test
    void forgetsUsersFromPastDays() {
        service.consume(1L, Kind.CHECK);
        clock.plus(Duration.ofMinutes(10));
        service.consume(2L, Kind.CHECK);

        service.forgetPastDays();

        assertThat(service.size()).isEqualTo(1);
    }

    private static void assertError(Runnable call, ErrorCode code) {
        assertThatThrownBy(call::run).isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode()).isEqualTo(code);
    }

    private static final class MutableClock extends Clock {
        private Instant now;

        private MutableClock(Instant now) {
            this.now = now;
        }

        void plus(Duration duration) {
            now = now.plus(duration);
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }
}
