package com.livehere.backend.domain.commute;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import com.livehere.backend.domain.address.client.KakaoGeoClient;
import com.livehere.backend.domain.commute.client.KakaoTransitClient;
import com.livehere.backend.domain.commute.service.Commute;
import com.livehere.backend.domain.commute.service.CommuteService;
import com.livehere.backend.domain.criteria.repository.UserCriteriaRepository;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.DefaultUriBuilderFactory;

class CommuteHttpTimeoutTest {
    @Test
    void actualTransitReadTimeoutLeavesCommuteOut() throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v2/local/search/address.json", exchange -> {
            byte[] body = "{\"documents\":[{\"x\":\"127.1\",\"y\":\"37.4\"}]}".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        server.createContext("/v2/routing/publictraffic", exchange -> {
            try {
                Thread.sleep(500);
                exchange.sendResponseHeaders(200, -1);
            } catch (InterruptedException exception) {
                Thread.currentThread().interrupt();
            } finally {
                exchange.close();
            }
        });
        server.start();
        try {
            String base = "http://127.0.0.1:" + server.getAddress().getPort();
            var service = new CommuteService(new KakaoTransitClient(builder(base), "test-key"),
                    new KakaoGeoClient(builder(base), "test-key"), mock(UserCriteriaRepository.class));

            assertThat(service.evaluate(37.5, 127.0, "판교역로 235")).isEqualTo(new Commute(null, null, null, null));
        } finally {
            server.stop(0);
        }
    }

    private static RestClient.Builder builder(String base) {
        var factory = new JdkClientHttpRequestFactory();
        factory.setReadTimeout(Duration.ofMillis(100));
        return RestClient.builder().requestFactory(factory).uriBuilderFactory(new DefaultUriBuilderFactory(base));
    }
}
