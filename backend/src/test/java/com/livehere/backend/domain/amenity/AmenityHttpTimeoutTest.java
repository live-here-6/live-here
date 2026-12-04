package com.livehere.backend.domain.amenity;

import com.livehere.backend.domain.amenity.client.KakaoAmenityClient;
import com.livehere.backend.global.common.enums.AmenityType;
import org.springframework.web.client.ResourceAccessException;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.DefaultUriBuilderFactory;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AmenityHttpTimeoutTest {
    @Test
    void actualHttpReadTimeoutIsMappedWithoutCallingExternalService() throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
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
            var factory = new JdkClientHttpRequestFactory();
            factory.setReadTimeout(Duration.ofMillis(100));
            var builder = RestClient.builder().requestFactory(factory).uriBuilderFactory(
                    new DefaultUriBuilderFactory("http://127.0.0.1:" + server.getAddress().getPort()));
            var client = new KakaoAmenityClient(builder, "test-key");
            assertThatThrownBy(() -> client.find(37, 127, AmenityType.GYM))
                    .isInstanceOf(ResourceAccessException.class);
        } finally {
            server.stop(0);
        }
    }
}
