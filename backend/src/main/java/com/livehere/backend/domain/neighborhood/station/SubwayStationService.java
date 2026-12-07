package com.livehere.backend.domain.neighborhood.station;

import java.util.Comparator;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * 가까운 지하철역 찾기. 역은 400여 개라 처음 한 번 읽어 메모리에 두고 거리를 직접 잰다.
 * 기준점(동 대표점, 회사 건물중심점)은 서버 안에서만 쓰고 역코드만 밖(서울교통공사)으로 나간다.
 */
@Service
public class SubwayStationService {

    private final JdbcTemplate jdbcTemplate;
    private volatile List<SubwayStation> stations;

    public SubwayStationService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    /** 직선거리가 maxMeters 이내인 역 중 가까운 순으로 limit개 */
    public List<Nearby> nearest(double lat, double lng, int limit, double maxMeters) {
        return all().stream()
                .map(s -> new Nearby(s, Geo.meters(lat, lng, s.lat(), s.lng())))
                .filter(n -> n.straightMeters() <= maxMeters)
                .sorted(Comparator.comparingDouble(Nearby::straightMeters))
                .limit(limit)
                .toList();
    }

    public List<SubwayStation> all() {
        List<SubwayStation> loaded = stations;
        if (loaded == null) {
            loaded = List.copyOf(jdbcTemplate.query(
                    "SELECT station_code, station_name, line_names, lat, lng FROM subway_stations",
                    (rs, i) -> new SubwayStation(rs.getString("station_code"), rs.getString("station_name"),
                            rs.getString("line_names"), rs.getDouble("lat"), rs.getDouble("lng"))));
            stations = loaded;
        }
        return loaded;
    }

    public record Nearby(SubwayStation station, double straightMeters) {
    }
}
