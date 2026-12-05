package com.livehere.backend.domain.neighborhood.station;

import com.livehere.backend.global.common.Parallel;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.OptionalInt;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Stream;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * 역 → 역 소요시간. DB 캐시에 있으면 그대로 쓰고, 없는 쌍만 API를 동시에 불러 캐시에 넣는다.
 * 같은 쌍은 사용자와 상관없이 같으므로 한 번 물은 쌍은 다시 묻지 않는다 (개발계정 하루 10,000건).
 */
@Slf4j
@Service
public class StationTravelTimeService {

    private final JdbcTemplate jdbcTemplate;
    private final StationTravelTimeClient client;

    public StationTravelTimeService(JdbcTemplate jdbcTemplate, StationTravelTimeClient client) {
        this.jdbcTemplate = jdbcTemplate;
        this.client = client;
    }

    /** 쌍 → 초. 경로가 없는 쌍은 결과에 없다 */
    public Map<Pair, Integer> seconds(Collection<Pair> pairs) {
        List<Pair> unique = List.copyOf(new LinkedHashSet<>(pairs));
        Map<Pair, Integer> result = new HashMap<>();
        if (unique.isEmpty()) {
            return result;
        }
        if (client.cacheable()) {
            result.putAll(cached(unique));
        }
        List<Pair> missing = unique.stream().filter(p -> !result.containsKey(p)).toList();
        List<CompletableFuture<OptionalInt>> calls = missing.stream()
                .map(p -> Parallel.start(() -> safeSeconds(p))).toList();
        List<Object[]> inserts = new ArrayList<>();
        Timestamp now = Timestamp.from(Instant.now());
        for (int i = 0; i < missing.size(); i++) {
            OptionalInt seconds = Parallel.join(calls.get(i));
            if (seconds.isPresent()) {
                Pair pair = missing.get(i);
                result.put(pair, seconds.getAsInt());
                inserts.add(new Object[] {pair.fromCode(), pair.toCode(), seconds.getAsInt(), now});
            }
        }
        if (client.cacheable() && !inserts.isEmpty()) {
            // 동시에 같은 쌍을 처음 물은 요청이 있어도 먼저 넣은 값을 남긴다
            jdbcTemplate.batchUpdate("""
                    INSERT INTO station_travel_times (from_code, to_code, seconds, created_at)
                    VALUES (?, ?, ?, ?) ON CONFLICT (from_code, to_code) DO NOTHING
                    """, inserts);
        }
        return result;
    }

    // 키가 아직 승인 전이거나 API가 잠시 실패해도 추천 전체를 500으로 만들지 않고 그 쌍만 비운다 (출퇴근 빼고 채점).
    // 실패한 쌍은 캐시하지 않으므로 다음 요청에서 다시 묻는다
    private OptionalInt safeSeconds(Pair pair) {
        try {
            return client.seconds(pair.fromCode(), pair.toCode());
        } catch (RuntimeException e) {
            log.warn("역간 소요시간 조회 실패 {} → {}: {}", pair.fromCode(), pair.toCode(), e.getClass().getSimpleName());
            return OptionalInt.empty();
        }
    }

    private Map<Pair, Integer> cached(List<Pair> pairs) {
        Map<Pair, Integer> found = new HashMap<>();
        String placeholders = String.join(",", pairs.stream().map(p -> "(?, ?)").toList());
        Object[] args = pairs.stream().flatMap(p -> Stream.of(p.fromCode(), p.toCode())).toArray();
        jdbcTemplate.query("SELECT from_code, to_code, seconds FROM station_travel_times WHERE (from_code, to_code) IN ("
                + placeholders + ")", rs -> {
                    found.put(new Pair(rs.getString("from_code"), rs.getString("to_code")), rs.getInt("seconds"));
                }, args);
        return found;
    }

    public record Pair(String fromCode, String toCode) {
    }
}
