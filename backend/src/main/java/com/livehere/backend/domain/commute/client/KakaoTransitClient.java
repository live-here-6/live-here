package com.livehere.backend.domain.commute.client;

import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

/**
 * 카카오맵 대중교통 경로 조회 (일 1,000건 무료, 초과 건당 10원). 결과는 저장하지 않는다 (카카오 정책).
 * 카카오모빌리티 제휴 API(apis-navi)와 다른 카카오맵 REST API다. 출발 시각 입력 없음
 */
@Component
public class KakaoTransitClient {

    private static final String OK = "OK";

    private final RestClient restClient;

    public KakaoTransitClient(RestClient.Builder builder,
            @Value("${spring.security.oauth2.client.registration.kakao.client-id}") String restApiKey) {
        this.restClient = builder.baseUrl("https://dapi.kakao.com")
                .defaultHeader("Authorization", "KakaoAK " + restApiKey).build();
    }

    /** 가장 빠른 경로. 경로가 없거나(너무 가까움, NO_RESULTS 등) 하루 한도를 넘었으면 empty */
    public Optional<Route> fastest(double fromLat, double fromLng, double toLat, double toLng) {
        Response response;
        try {
            response = restClient.get()
                    .uri(uri -> uri.path("/v2/routing/publictraffic")
                            .queryParam("start_x", fromLng).queryParam("start_y", fromLat)
                            .queryParam("end_x", toLng).queryParam("end_y", toLat).build())
                    .retrieve().body(Response.class);
        } catch (HttpClientErrorException e) {
            // 한도 초과는 그날 출퇴근만 빼고 평가하게 한다. 다른 오류는 그대로 올린다
            if (e.getStatusCode().isSameCodeAs(HttpStatus.TOO_MANY_REQUESTS)) {
                return Optional.empty();
            }
            throw e;
        }
        if (response == null || response.status() == null) {
            throw new IllegalStateException("카카오 대중교통 응답 형식 오류");
        }
        if (!OK.equals(response.status()) || response.routes() == null) {
            return Optional.empty();
        }
        return response.routes().stream().min(Comparator.comparingInt(r -> r.properties().totalTime()));
    }

    public record Route(Properties properties, List<Step> steps) {
    }

    /** totalTime 초, totalDistance 미터. totalTime에는 출발지 → 첫 정류장, 마지막 정류장 → 도착지 걷기도 들어 있다 */
    public record Properties(int totalTime, int totalDistance, int transfers) {
    }

    public record Step(StepProperties properties) {
    }

    /** type: BUS, SUBWAY, WALKING(환승 걷기). 출발지와 도착지 쪽 걷기는 step에 없다 */
    public record StepProperties(String type, int distance, int time) {
    }

    record Response(String status, List<Route> routes) {
    }
}
