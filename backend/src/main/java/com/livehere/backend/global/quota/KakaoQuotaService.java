package com.livehere.backend.global.quota;

import com.livehere.backend.global.exception.BusinessException;
import com.livehere.backend.global.exception.ErrorCode;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.scheduling.annotation.Scheduled;

/**
 * 사람별 카카오 호출 횟수. 서버가 한 대라 메모리에 둔다 (배포하면 그날 횟수는 0부터 다시 센다).
 * 하루 한도는 한국 시간 자정에 초기화하고, 분당 한도는 최근 1분 동안 횟수로 센다. 빈은 KakaoQuotaConfig가 만든다
 */
public class KakaoQuotaService {
    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
    private static final Duration WINDOW = Duration.ofMinutes(1);

    private final Clock clock;
    private final int dailyCheckLimit;
    private final int checkPerMinute;
    private final int lookupPerMinute;
    private final Map<Long, Usage> usages = new ConcurrentHashMap<>();

    public KakaoQuotaService(int dailyCheckLimit, int checkPerMinute, int lookupPerMinute) {
        this(Clock.system(SEOUL), dailyCheckLimit, checkPerMinute, lookupPerMinute);
    }

    KakaoQuotaService(Clock clock, int dailyCheckLimit, int checkPerMinute, int lookupPerMinute) {
        this.clock = clock;
        this.dailyCheckLimit = dailyCheckLimit;
        this.checkPerMinute = checkPerMinute;
        this.lookupPerMinute = lookupPerMinute;
    }

    /** 한도 안이면 한 번 센다. 넘으면 세지 않고 429를 던진다 */
    public void consume(Long userId, KakaoQuota.Kind kind) {
        Usage usage = usages.computeIfAbsent(userId, id -> new Usage());
        Instant now = clock.instant();
        LocalDate today = LocalDate.ofInstant(now, SEOUL);
        synchronized (usage) {
            if (kind == KakaoQuota.Kind.CHECK) {
                if (!today.equals(usage.day)) {
                    usage.day = today;
                    usage.dailyChecks = 0;
                }
                if (usage.dailyChecks >= dailyCheckLimit) {
                    throw new BusinessException(ErrorCode.DAILY_CHECK_LIMIT_EXCEEDED);
                }
                take(usage.recentChecks, now, checkPerMinute);
                usage.dailyChecks++;
            } else {
                take(usage.recentLookups, now, lookupPerMinute);
            }
        }
    }

    /**
     * 카카오를 부르기 전에 끝난 요청(입력 오류, 기준 없음 등 4xx)은 센 것을 돌려준다.
     * 같은 사람의 요청이 겹치면 마지막 기록을 돌려주지만, 횟수는 같아서 결과는 같다
     */
    public void refund(Long userId, KakaoQuota.Kind kind) {
        Usage usage = usages.get(userId);
        if (usage == null) {
            return;
        }
        LocalDate today = LocalDate.ofInstant(clock.instant(), SEOUL);
        synchronized (usage) {
            if (kind == KakaoQuota.Kind.CHECK) {
                if (today.equals(usage.day) && usage.dailyChecks > 0) {
                    usage.dailyChecks--;
                }
                usage.recentChecks.pollLast();
            } else {
                usage.recentLookups.pollLast();
            }
        }
    }

    private static void take(Deque<Instant> recent, Instant now, int limit) {
        Instant from = now.minus(WINDOW);
        while (!recent.isEmpty() && !recent.peekFirst().isAfter(from)) {
            recent.pollFirst();
        }
        if (recent.size() >= limit) {
            throw new BusinessException(ErrorCode.TOO_MANY_REQUESTS);
        }
        recent.addLast(now);
    }

    /** 지난 날 기록만 남은 사람은 지운다. 횟수를 다 지워도 오늘 한도에는 영향이 없다 */
    @Scheduled(cron = "0 10 0 * * *", zone = "Asia/Seoul")
    void forgetPastDays() {
        Instant from = clock.instant().minus(WINDOW);
        LocalDate today = LocalDate.ofInstant(clock.instant(), SEOUL);
        usages.entrySet().removeIf(entry -> {
            Usage usage = entry.getValue();
            synchronized (usage) {
                return !today.equals(usage.day) && usage.idleSince(from);
            }
        });
    }

    int size() {
        return usages.size();
    }

    private static final class Usage {
        private LocalDate day;
        private int dailyChecks;
        private final Deque<Instant> recentChecks = new ArrayDeque<>();
        private final Deque<Instant> recentLookups = new ArrayDeque<>();

        private boolean idleSince(Instant from) {
            return (recentChecks.isEmpty() || !recentChecks.peekLast().isAfter(from))
                    && (recentLookups.isEmpty() || !recentLookups.peekLast().isAfter(from));
        }
    }
}
