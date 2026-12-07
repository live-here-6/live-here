package com.livehere.backend.domain.neighborhood.station;

import java.util.Map;
import java.util.OptionalInt;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * 서울교통공사 API 키가 없을 때 쓰는 대체값. 두 역의 직선거리 × 1.3을 평균 속도 30km/h로 달린다고 보고
 * 환승 한 번(5분)을 더한다. 실제 노선을 모르므로 개발과 테스트용이고 결과를 캐시하지 않는다.
 */
public class EstimatedStationTravelTimeClient implements StationTravelTimeClient {

    static final double DETOUR = 1.3;
    static final double METERS_PER_SECOND = 30_000 / 3600.0;
    static final int TRANSFER_SECONDS = 300;

    private final SubwayStationService stationService;

    public EstimatedStationTravelTimeClient(SubwayStationService stationService) {
        this.stationService = stationService;
    }

    @Override
    public OptionalInt seconds(String fromCode, String toCode) {
        Map<String, SubwayStation> byCode = stationService.all().stream()
                .collect(Collectors.toMap(SubwayStation::code, Function.identity()));
        SubwayStation from = byCode.get(fromCode);
        SubwayStation to = byCode.get(toCode);
        if (from == null || to == null) {
            return OptionalInt.empty();
        }
        if (fromCode.equals(toCode)) {
            return OptionalInt.of(0);
        }
        double meters = Geo.meters(from.lat(), from.lng(), to.lat(), to.lng()) * DETOUR;
        return OptionalInt.of((int) Math.round(meters / METERS_PER_SECOND) + TRANSFER_SECONDS);
    }

    @Override
    public boolean cacheable() {
        return false;
    }
}
