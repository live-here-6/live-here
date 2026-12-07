package com.livehere.backend.domain.neighborhood.station;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.client.RestClient;

/** 키가 있으면 서울교통공사 API, 없으면(로컬, 테스트) 직선거리 추정값을 쓴다 */
@Slf4j
@Configuration
public class StationTravelTimeConfig {

    @Bean
    StationTravelTimeClient stationTravelTimeClient(RestClient.Builder builder,
            @Value("${app.seoul-metro.api-key:}") String apiKey, SubwayStationService stationService) {
        if (apiKey == null || apiKey.isBlank()) {
            log.info("서울교통공사 API 키가 없어 역간 시간을 직선거리로 추정합니다");
            return new EstimatedStationTravelTimeClient(stationService);
        }
        return new SeoulMetroPathClient(builder, apiKey);
    }
}
