package com.livehere.backend.domain.address.client;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/** 카카오 로컬 좌표 → 주소 변환. 결과는 행안부 검색어로만 쓰고 저장하지 않는다 (카카오 정책) */
@Component
public class KakaoGeoClient {

    private final RestClient restClient;

    public KakaoGeoClient(RestClient.Builder builder,
            @Value("${spring.security.oauth2.client.registration.kakao.client-id}") String restApiKey) {
        this.restClient = builder.baseUrl("https://dapi.kakao.com")
                .defaultHeader("Authorization", "KakaoAK " + restApiKey).build();
    }

    /** 좌표의 지번 주소와 도로명 주소. 도로명은 없을 수 있다. 바다처럼 주소가 없으면 empty */
    public Optional<Addresses> coordToAddress(double lat, double lng) {
        Response response = restClient.get()
                .uri(uri -> uri.path("/v2/local/geo/coord2address.json")
                        .queryParam("x", lng).queryParam("y", lat).build())
                .retrieve().body(Response.class);
        if (response == null || response.documents() == null || response.documents().isEmpty()) {
            return Optional.empty();
        }
        Document doc = response.documents().getFirst();
        return Optional.of(new Addresses(doc.address() == null ? null : doc.address().addressName(),
                doc.roadAddress() == null ? null : doc.roadAddress().addressName()));
    }

    public record Addresses(String jibunAddress, String roadAddress) {
    }

    record Response(List<Document> documents) {
    }

    record Document(Address address, @JsonProperty("road_address") Address roadAddress) {
    }

    record Address(@JsonProperty("address_name") String addressName) {
    }
}
