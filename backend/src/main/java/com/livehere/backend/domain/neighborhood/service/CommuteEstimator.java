package com.livehere.backend.domain.neighborhood.service;

import com.livehere.backend.domain.neighborhood.station.StationTravelTimeService;
import com.livehere.backend.domain.neighborhood.station.StationTravelTimeService.Pair;
import com.livehere.backend.domain.neighborhood.station.SubwayStationService;
import com.livehere.backend.domain.neighborhood.station.SubwayStationService.Nearby;
import com.livehere.backend.domain.neighborhood.station.Geo;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.OptionalInt;
import org.springframework.stereotype.Component;

/**
 * 카카오 없이 출퇴근 시간 추정 (동네 추천 목록용). 출발점 → 역 → 역 → 회사.
 * 역까지(역에서) 가는 시간은 남일 공식: 직선거리 × 1.2(우회) 기준 1km 이하는 분당 75m로 걷고,
 * 1km를 넘으면 10분 + 분당 250m(버스, 자전거 등). 역 → 역은 서울교통공사 최단경로(캐시)에 역 안 이동, 대기 4분을 더한다.
 * 양쪽 가까운 역 2곳씩, 3km 이내만 보고 가장 빠른 조합을 쓴다. 기준점 좌표는 서버 밖으로 나가지 않는다.
 */
@Component
public class CommuteEstimator {

    static final double DETOUR = 1.2;
    static final double WALK_LIMIT_METERS = 1000;
    static final double WALK_METERS_PER_MINUTE = 75;
    static final double RIDE_BASE_MINUTES = 10;
    static final double RIDE_METERS_PER_MINUTE = 250;
    static final int STATIONS_PER_SIDE = 2;
    static final double STATION_MAX_METERS = 3000;
    static final double STATION_OVERHEAD_MINUTES = 4;

    private final SubwayStationService stationService;
    private final StationTravelTimeService travelTimeService;

    public CommuteEstimator(SubwayStationService stationService, StationTravelTimeService travelTimeService) {
        this.stationService = stationService;
        this.travelTimeService = travelTimeService;
    }

    public record Point(double lat, double lng) {
    }

    /** 출발점마다 회사까지 추정 분. 경로를 못 만들면 empty. 회사 쪽 역과 겹치는 쌍은 한 번만 묻는다 */
    public List<OptionalInt> estimate(List<Point> origins, Point workplace) {
        List<Nearby> workStations = stationService.nearest(workplace.lat(), workplace.lng(),
                STATIONS_PER_SIDE, STATION_MAX_METERS);
        List<List<Nearby>> originStations = origins.stream()
                .map(o -> stationService.nearest(o.lat(), o.lng(), STATIONS_PER_SIDE, STATION_MAX_METERS)).toList();
        List<Pair> pairs = new ArrayList<>();
        for (List<Nearby> from : originStations) {
            for (Nearby f : from) {
                for (Nearby w : workStations) {
                    pairs.add(new Pair(f.station().code(), w.station().code()));
                }
            }
        }
        Map<Pair, Integer> seconds = travelTimeService.seconds(pairs);
        List<OptionalInt> result = new ArrayList<>();
        for (int i = 0; i < origins.size(); i++) {
            Point origin = origins.get(i);
            double best = Double.MAX_VALUE;
            // 회사가 아주 가까우면 지하철 없이 바로 가는 편이 빠를 수 있다
            double direct = Geo.meters(origin.lat(), origin.lng(), workplace.lat(), workplace.lng());
            if (direct <= STATION_MAX_METERS) {
                best = accessMinutes(direct);
            }
            for (Nearby f : originStations.get(i)) {
                for (Nearby w : workStations) {
                    Integer rail = seconds.get(new Pair(f.station().code(), w.station().code()));
                    if (rail != null) {
                        double total = accessMinutes(f.straightMeters()) + rail / 60.0 + STATION_OVERHEAD_MINUTES
                                + accessMinutes(w.straightMeters());
                        best = Math.min(best, total);
                    }
                }
            }
            result.add(best == Double.MAX_VALUE ? OptionalInt.empty() : OptionalInt.of((int) Math.round(best)));
        }
        return result;
    }

    /** 남일 공식. 입력은 직선거리, 우회 1.2를 곱해 쓴다 */
    public static double accessMinutes(double straightMeters) {
        double meters = straightMeters * DETOUR;
        return meters <= WALK_LIMIT_METERS ? meters / WALK_METERS_PER_MINUTE
                : RIDE_BASE_MINUTES + meters / RIDE_METERS_PER_MINUTE;
    }
}
