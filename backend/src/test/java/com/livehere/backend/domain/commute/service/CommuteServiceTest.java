package com.livehere.backend.domain.commute.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.livehere.backend.domain.address.client.KakaoGeoClient;
import com.livehere.backend.domain.address.client.KakaoGeoClient.LatLng;
import com.livehere.backend.domain.commute.client.KakaoTransitClient;
import com.livehere.backend.domain.commute.client.KakaoTransitClient.Properties;
import com.livehere.backend.domain.commute.client.KakaoTransitClient.Route;
import com.livehere.backend.domain.commute.client.KakaoTransitClient.Step;
import com.livehere.backend.domain.commute.client.KakaoTransitClient.StepProperties;
import com.livehere.backend.domain.criteria.repository.UserCriteriaRepository;
import com.livehere.backend.global.exception.BusinessException;
import com.livehere.backend.global.exception.ErrorCode;
import java.net.ConnectException;
import java.net.http.HttpTimeoutException;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.ResourceAccessException;

class CommuteServiceTest {

    private static final String WORK_ADDRESS = "경기도 성남시 분당구 판교역로 235";
    // 신림역 → 강남역 실제 응답 모양 (12/4 실호출): 출발 쪽 걷기 326m는 step에 없고 전체 거리, 시간에만 들어 있다
    private static final Route SUBWAY = new Route(new Properties(1494, 10326, 0),
            List.of(new Step(new StepProperties("SUBWAY", 10000, 1080))));

    private final KakaoTransitClient transit = mock(KakaoTransitClient.class);
    private final KakaoGeoClient geo = mock(KakaoGeoClient.class);
    private final UserCriteriaRepository criteria = mock(UserCriteriaRepository.class);
    private final CommuteService service = new CommuteService(transit, geo, criteria);

    @Test
    void locatesWorkplaceByKakaoAddressSearch() {
        when(geo.addressToCoord(WORK_ADDRESS)).thenReturn(Optional.of(new LatLng(37.402, 127.1087)));
        when(transit.fastest(37.4932, 126.9297, 37.402, 127.1087)).thenReturn(Optional.of(SUBWAY));

        // 1494초 = 24.9 → 25분, 걷기 326m ÷ 80 = 4.1 → 4분, 25분 점수 100 + 5 × (−1) = 95
        assertThat(service.evaluate(37.4932, 126.9297, WORK_ADDRESS)).isEqualTo(new Commute(25, 4, 0, 95));
    }

    @Test
    void transferWalkingCountsAsWalking() {
        // 버스 1185m + 지하철 8900m를 빼면 걷기 343m (환승 205m 포함) → 4분
        Route bus = new Route(new Properties(1610, 10428, 1), List.of(
                new Step(new StepProperties("BUS", 1185, 214)),
                new Step(new StepProperties("WALKING", 205, 252)),
                new Step(new StepProperties("SUBWAY", 8900, 960))));

        assertThat(CommuteService.toCommute(bus)).isEqualTo(new Commute(27, 4, 1, 93));
    }

    @Test
    void allNullWhenWorkplaceCannotBeLocated() {
        when(geo.addressToCoord(WORK_ADDRESS)).thenReturn(Optional.empty());

        assertThat(service.evaluate(37.0, 127.0, WORK_ADDRESS)).isEqualTo(new Commute(null, null, null, null));
        verifyNoInteractions(transit);
    }

    @Test
    void allNullWhenAddressSearchQuotaExceeded() {
        when(geo.addressToCoord(WORK_ADDRESS)).thenThrow(
                HttpClientErrorException.create(HttpStatus.TOO_MANY_REQUESTS, "", null, null, null));

        assertThat(service.evaluate(37.0, 127.0, WORK_ADDRESS)).isEqualTo(new Commute(null, null, null, null));
        verifyNoInteractions(transit);
    }

    @Test
    void otherAddressSearchErrorsPropagate() {
        when(geo.addressToCoord(WORK_ADDRESS)).thenThrow(
                HttpClientErrorException.create(HttpStatus.UNAUTHORIZED, "", null, null, null));

        assertThatThrownBy(() -> service.evaluate(37.0, 127.0, WORK_ADDRESS))
                .isInstanceOf(HttpClientErrorException.class);
    }

    @Test
    void allNullWhenNoRoute() {
        when(geo.addressToCoord(WORK_ADDRESS)).thenReturn(Optional.of(new LatLng(37.1, 127.1)));
        when(transit.fastest(anyDouble(), anyDouble(), anyDouble(), anyDouble())).thenReturn(Optional.empty());

        assertThat(service.evaluate(37.0, 127.0, WORK_ADDRESS)).isEqualTo(new Commute(null, null, null, null));
    }

    @Test
    void allNullWhenKakaoTimesOut() {
        when(geo.addressToCoord(WORK_ADDRESS)).thenReturn(Optional.of(new LatLng(37.1, 127.1)));
        when(transit.fastest(anyDouble(), anyDouble(), anyDouble(), anyDouble())).thenThrow(
                new ResourceAccessException("I/O error", new HttpTimeoutException("request timed out")));

        assertThat(service.evaluate(37.0, 127.0, WORK_ADDRESS)).isEqualTo(new Commute(null, null, null, null));
    }

    @Test
    void otherIoErrorsPropagate() {
        when(geo.addressToCoord(WORK_ADDRESS)).thenThrow(
                new ResourceAccessException("I/O error", new ConnectException("refused")));

        assertThatThrownBy(() -> service.evaluate(37.0, 127.0, WORK_ADDRESS))
                .isInstanceOf(ResourceAccessException.class);
    }

    @Test
    void rejectsOutOfRangeCoordinate() {
        assertThatThrownBy(() -> service.evaluate(91, 127.0, WORK_ADDRESS)).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> service.evaluate(37.0, Double.NaN, WORK_ADDRESS))
                .isInstanceOf(BusinessException.class);
        verifyNoInteractions(transit, geo);
    }

    @Test
    void userWithoutCriteriaIsNotFound() {
        when(criteria.findById(1L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.evaluateForUser(1L, 37.0, 127.0))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.CRITERIA_NOT_FOUND));
    }
}
