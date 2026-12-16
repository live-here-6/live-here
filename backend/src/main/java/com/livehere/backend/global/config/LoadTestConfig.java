package com.livehere.backend.global.config;

import com.livehere.backend.domain.address.client.KakaoGeoClient;
import com.livehere.backend.domain.amenity.client.KakaoAmenityClient;
import com.livehere.backend.domain.commute.client.KakaoTransitClient;
import com.livehere.backend.global.common.enums.AmenityType;
import java.util.List;
import java.util.Optional;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.context.annotation.Profile;
import org.springframework.web.client.RestClient;

/** 집 평가에서 쓰는 카카오 조회만 고정 응답으로 바꾼다. DB 조회와 점수 계산은 그대로 실행한다. */
@Configuration
@Profile("load-test")
public class LoadTestConfig {

    @Bean
    @Primary
    KakaoGeoClient loadTestGeoClient() {
        return new KakaoGeoClient(RestClient.builder(), "") {
            @Override
            public Optional<LatLng> addressToCoord(String address) {
                return Optional.of(new LatLng(37.5665, 126.978));
            }

            @Override
            public Optional<Addresses> coordToAddress(double lat, double lng) {
                return Optional.empty();
            }
        };
    }

    @Bean
    @Primary
    KakaoTransitClient loadTestTransitClient() {
        return new KakaoTransitClient(RestClient.builder(), "") {
            @Override
            public Optional<Route> fastest(double fromLat, double fromLng, double toLat, double toLng) {
                var ride = new Step(new StepProperties("SUBWAY", 8000, 1500));
                return Optional.of(new Route(new Properties(1800, 8400, 0), List.of(ride)));
            }
        };
    }

    @Bean
    @Primary
    KakaoAmenityClient loadTestAmenityClient() {
        return new KakaoAmenityClient(RestClient.builder(), "") {
            @Override
            public Optional<Nearby> find(double lat, double lng, AmenityType type) {
                return Optional.of(new Nearby(400.0, 1, "테스트 시설", lat, lng, null, null, null));
            }
        };
    }
}
