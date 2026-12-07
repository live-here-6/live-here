package com.livehere.backend.domain.commute.service;

import com.livehere.backend.domain.address.client.KakaoGeoClient;
import com.livehere.backend.domain.commute.client.KakaoTransitClient;
import com.livehere.backend.domain.commute.client.KakaoTransitClient.Route;
import com.livehere.backend.domain.criteria.entity.UserCriteria;
import com.livehere.backend.domain.criteria.repository.UserCriteriaRepository;
import com.livehere.backend.domain.score.ScoreCalculator;
import com.livehere.backend.global.exception.BusinessException;
import com.livehere.backend.global.exception.ErrorCode;
import java.math.BigDecimal;
import java.net.SocketTimeoutException;
import java.net.http.HttpTimeoutException;
import java.math.RoundingMode;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.ResourceAccessException;

/**
 * 집에서 직장까지 대중교통 시간과 출퇴근 점수. 평가 API도 이 서비스를 쓴다. 결과는 저장하지 않는다.
 * 직장 좌표는 저장된 직장 주소를 카카오로 그때만 바꾼다. 내비DB 좌표는 보안각서상 밖(카카오)으로 보내지 않는다
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class CommuteService {

    // 시설 도보 공식과 같은 걷는 속도 (분당 80m)
    private static final int WALK_METERS_PER_MINUTE = 80;

    private final KakaoTransitClient kakaoTransitClient;
    private final KakaoGeoClient kakaoGeoClient;
    private final UserCriteriaRepository userCriteriaRepository;

    /** 로그인 사용자의 나의 기준 직장으로. 기준이 없으면 404 CRITERIA_NOT_FOUND */
    public Commute evaluateForUser(Long userId, double fromLat, double fromLng) {
        UserCriteria criteria = userCriteriaRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.CRITERIA_NOT_FOUND));
        return evaluate(fromLat, fromLng, criteria.getWorkplaceAddress());
    }

    /** 저장한 집을 다시 평가할 때처럼 직장 주소를 직접 줄 때. 직장 좌표를 못 찾으면 모든 값이 null */
    public Commute evaluate(double fromLat, double fromLng, String workplaceAddress) {
        if (!Double.isFinite(fromLat) || !Double.isFinite(fromLng)
                || Math.abs(fromLat) > 90 || Math.abs(fromLng) > 180) {
            throw new BusinessException(ErrorCode.INVALID_INPUT);
        }
        try {
            return workplace(workplaceAddress)
                    .flatMap(to -> kakaoTransitClient.fastest(fromLat, fromLng, to.lat(), to.lng()))
                    .map(CommuteService::toCommute)
                    .orElse(Commute.NOT_FOUND);
        } catch (ResourceAccessException e) {
            // 카카오가 느려 타임아웃이 나면 한도 초과(429)와 같이 출퇴근만 빼고 평가한다. 연결 거부 같은 다른 오류는 그대로 500
            if (isTimeout(e)) {
                // 예외 메시지에는 집 좌표가 든 요청 URL이 있어 남기지 않는다
                log.warn("카카오 출퇴근 조회 타임아웃, 출퇴근 없이 평가");
                return Commute.NOT_FOUND;
            }
            throw e;
        }
    }

    // JDK HttpClient는 HttpTimeoutException(연결 타임아웃은 그 하위 클래스), 다른 클라이언트는 SocketTimeoutException을 낸다
    static boolean isTimeout(Throwable e) {
        for (Throwable t = e; t != null; t = t.getCause()) {
            if (t instanceof HttpTimeoutException || t instanceof SocketTimeoutException) {
                return true;
            }
        }
        return false;
    }

    // 주소 검색도 하루 한도(429)를 넘으면 경로 조회 한도와 같이 출퇴근만 빼고 평가한다
    private Optional<KakaoGeoClient.LatLng> workplace(String address) {
        try {
            return kakaoGeoClient.addressToCoord(address);
        } catch (HttpClientErrorException e) {
            if (e.getStatusCode().isSameCodeAs(HttpStatus.TOO_MANY_REQUESTS)) {
                return Optional.empty();
            }
            throw e;
        }
    }

    // totalTime은 걷기 포함 전체 시간. 걷는 거리 = 전체 거리 − 버스, 지하철 탄 거리 (출발, 도착 쪽 걷기는 step에 없다)
    static Commute toCommute(Route route) {
        int totalMinutes = divideHalfUp(route.properties().totalTime(), 60);
        int rideMeters = route.steps().stream().map(KakaoTransitClient.Step::properties)
                .filter(s -> !"WALKING".equals(s.type())).mapToInt(KakaoTransitClient.StepProperties::distance).sum();
        int walkMinutes = divideHalfUp(Math.max(0, route.properties().totalDistance() - rideMeters),
                WALK_METERS_PER_MINUTE);
        return new Commute(totalMinutes, walkMinutes, route.properties().transfers(),
                ScoreCalculator.commuteScore(totalMinutes));
    }

    private static int divideHalfUp(int a, int b) {
        return BigDecimal.valueOf(a).divide(BigDecimal.valueOf(b), 0, RoundingMode.HALF_UP).intValueExact();
    }
}
