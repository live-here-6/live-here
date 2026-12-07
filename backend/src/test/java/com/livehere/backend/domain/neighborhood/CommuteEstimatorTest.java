package com.livehere.backend.domain.neighborhood;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.livehere.backend.domain.neighborhood.service.CommuteEstimator;
import com.livehere.backend.domain.neighborhood.service.CommuteEstimator.Point;
import com.livehere.backend.domain.neighborhood.station.StationTravelTimeService;
import com.livehere.backend.domain.neighborhood.station.StationTravelTimeService.Pair;
import com.livehere.backend.domain.neighborhood.station.SubwayStation;
import com.livehere.backend.domain.neighborhood.station.SubwayStationService;
import com.livehere.backend.domain.neighborhood.station.SubwayStationService.Nearby;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class CommuteEstimatorTest {

    private final SubwayStationService stations = mock(SubwayStationService.class);
    private final StationTravelTimeService times = mock(StationTravelTimeService.class);
    private final CommuteEstimator estimator = new CommuteEstimator(stations, times);

    @Test
    void accessFormulaWalksUpTo1kmThenRides() {
        // 500m × 1.2 = 600m → 600 / 75 = 8분
        assertThat(CommuteEstimator.accessMinutes(500)).isCloseTo(8.0, within(1e-9));
        // 1,000m × 1.2 = 1,200m → 10 + 1,200 / 250 = 14.8분
        assertThat(CommuteEstimator.accessMinutes(1000)).isCloseTo(14.8, within(1e-9));
    }

    @Test
    void picksFastestStationPairPlusOverhead() {
        Point origin = new Point(37.48, 126.93);
        Point work = new Point(37.50, 127.03);
        SubwayStation sillim = new SubwayStation("0230", "신림", "2호선", 0, 0);
        SubwayStation sillimLine = new SubwayStation("S408", "신림", "신림선", 0, 0);
        SubwayStation gangnam = new SubwayStation("0222", "강남", "2호선", 0, 0);
        when(stations.nearest(eq(origin.lat()), eq(origin.lng()), anyInt(), anyDouble()))
                .thenReturn(List.of(new Nearby(sillim, 375), new Nearby(sillimLine, 500)));
        when(stations.nearest(eq(work.lat()), eq(work.lng()), anyInt(), anyDouble()))
                .thenReturn(List.of(new Nearby(gangnam, 250)));
        when(times.seconds(anyCollection())).thenReturn(Map.of(
                new Pair("0230", "0222"), 1200, new Pair("S408", "0222"), 900));

        // 신림(2호선): 375m→6분 + 20분 + 4분 + 250m→4분 = 34분
        // 신림선: 500m→8분 + 15분 + 4분 + 4분 = 31분 → 더 빠른 쪽
        assertThat(estimator.estimate(List.of(origin), work)).singleElement()
                .satisfies(m -> assertThat(m).hasValue(31));
    }

    @Test
    void emptyWhenNoStationNearAndWorkplaceFar() {
        when(stations.nearest(anyDouble(), anyDouble(), anyInt(), anyDouble())).thenReturn(List.of());
        when(times.seconds(any())).thenReturn(Map.of());

        assertThat(estimator.estimate(List.of(new Point(37.0, 127.0)), new Point(37.5, 127.0)))
                .singleElement().satisfies(m -> assertThat(m).isEmpty());
    }
}
