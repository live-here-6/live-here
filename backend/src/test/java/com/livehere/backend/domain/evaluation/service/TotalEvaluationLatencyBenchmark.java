package com.livehere.backend.domain.evaluation.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.livehere.backend.domain.address.client.KakaoGeoClient;
import com.livehere.backend.domain.amenity.client.KakaoAmenityClient;
import com.livehere.backend.domain.amenity.service.AmenityService;
import com.livehere.backend.domain.commute.client.KakaoTransitClient;
import com.livehere.backend.domain.commute.service.CommuteService;
import com.livehere.backend.domain.criteria.dto.CriteriaResponse.Weights;
import com.livehere.backend.domain.criteria.repository.UserCriteriaRepository;
import com.livehere.backend.domain.criteria.service.UserCriteriaService;
import com.livehere.backend.domain.evaluation.dto.TotalEvaluationRequest;
import com.livehere.backend.domain.rent.service.PriceEvaluation;
import com.livehere.backend.domain.rent.service.PriceEvaluationService;
import com.livehere.backend.global.common.enums.AmenityType;
import com.livehere.backend.global.common.enums.BuildingType;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.math.BigDecimal;
import java.util.List;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.DefaultUriBuilderFactory;

/**
 * 총평가 응답 시간 측정. 카카오 대신 지연을 넣은 로컬 HTTP 스텁에 실제 RestClient(JDK HttpClient)로 호출한다.
 * 평소 빌드에서는 돌지 않는다: BENCHMARK=true ./gradlew test --tests '*TotalEvaluationLatencyBenchmark'
 */
@EnabledIfEnvironmentVariable(named = "BENCHMARK", matches = "true")
class TotalEvaluationLatencyBenchmark {
    // 가정한 카카오 지연: 장소/주소 검색 80ms, 대중교통 길찾기 300ms
    private static final int SEARCH_MS = 80;
    private static final int TRANSIT_MS = 300;
    private static final String TRANSIT = """
            {"status":"OK","routes":[{"properties":{"totalTime":1494,"totalDistance":10326,"transfers":0},
            "steps":[{"properties":{"type":"SUBWAY","distance":10000,"time":1080}}]}]}""";
    private static final String ADDRESS = """
            {"documents":[{"x":"127.1087","y":"37.402"}]}""";
    private static final String PLACES = """
            {"meta":{"total_count":3,"pageable_count":3,"is_end":true},
            "documents":[{"id":"1","distance":"300","category_name":"생활","place_name":"A","x":"127","y":"37.5"}]}""";

    @Test
    void measure() throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        // 스텁 자체가 병목이 되지 않게 요청마다 스레드를 쓴다
        server.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
        server.createContext("/", exchange -> {
            String path = exchange.getRequestURI().getPath();
            String body = path.contains("publictraffic") ? TRANSIT : path.contains("address") ? ADDRESS : PLACES;
            try {
                Thread.sleep(path.contains("publictraffic") ? TRANSIT_MS : SEARCH_MS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        server.start();
        try {
            String base = "http://127.0.0.1:" + server.getAddress().getPort();
            var amenity = new AmenityService(new KakaoAmenityClient(builder(base), "k"));
            var commute = new CommuteService(new KakaoTransitClient(builder(base), "k"),
                    new KakaoGeoClient(builder(base), "k"), mock(UserCriteriaRepository.class));
            var price = mock(PriceEvaluationService.class);
            var priceResult = mock(PriceEvaluation.class);
            when(priceResult.priceScore()).thenReturn(80);
            when(price.evaluate(any())).thenReturn(priceResult);
            var service = new TotalEvaluationService(mock(UserCriteriaService.class), price, commute, amenity);

            var request = new TotalEvaluationRequest(37.5, 127.0, null, BuildingType.OFFICETEL, 1000, 52, new BigDecimal("24"));
            var types = List.of(AmenityType.GYM, AmenityType.CONVENIENCE_STORE, AmenityType.PARK);
            var weights = new Weights((short) 40, (short) 30, (short) 30);

            for (int i = 0; i < 5; i++) {
                assertThat(service.evaluate(request, "판교역로 235", types, weights).totalScore()).isNotNull();
            }
            List<Long> millis = new ArrayList<>();
            for (int i = 0; i < 30; i++) {
                long start = System.nanoTime();
                service.evaluate(request, "판교역로 235", types, weights);
                millis.add(Duration.ofNanos(System.nanoTime() - start).toMillis());
            }
            millis.sort(null);
            System.out.printf("[benchmark] n=%d p50=%dms p95=%dms max=%dms%n", millis.size(),
                    millis.get(millis.size() / 2), millis.get((int) Math.ceil(millis.size() * 0.95) - 1),
                    millis.getLast());
        } finally {
            server.stop(0);
        }
    }

    private static RestClient.Builder builder(String base) {
        var factory = new JdkClientHttpRequestFactory();
        factory.setReadTimeout(Duration.ofSeconds(5));
        return RestClient.builder().requestFactory(factory).uriBuilderFactory(new DefaultUriBuilderFactory(base));
    }
}
