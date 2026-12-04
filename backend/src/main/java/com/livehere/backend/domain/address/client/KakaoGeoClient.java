package com.livehere.backend.domain.address.client;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/** 카카오 로컬 좌표 ↔ 주소 변환. 결과는 그 요청 안에서만 쓰고 저장하지 않는다 (카카오 정책) */
@Component
public class KakaoGeoClient {

    private final RestClient restClient;

    public KakaoGeoClient(RestClient.Builder builder,
            @Value("${spring.security.oauth2.client.registration.kakao.client-id}") String restApiKey) {
        this.restClient = builder.baseUrl("https://dapi.kakao.com")
                .defaultHeader("Authorization", "KakaoAK " + restApiKey).build();
    }

    /**
     * 좌표가 놓인 필지와 그 주소. 정상 응답의 documents가 비었을 때(강, 바다 등)만 empty.
     * 본문이나 필드가 빠진 비정상 응답은 "주소 없음"으로 숨기지 않고 예외로 올린다
     */
    public Optional<Addresses> coordToAddress(double lat, double lng) {
        Response response = restClient.get()
                .uri(uri -> uri.path("/v2/local/geo/coord2address.json")
                        .queryParam("x", lng).queryParam("y", lat).build())
                .retrieve().body(Response.class);
        if (response == null || response.documents() == null) {
            throw new IllegalStateException("카카오 좌표 변환 응답 형식 오류");
        }
        if (response.documents().isEmpty()) {
            return Optional.empty();
        }
        Document doc = response.documents().getFirst();
        Address jibun = doc.address();
        if (jibun == null || jibun.addressName() == null || jibun.mainAddressNo() == null) {
            throw new IllegalStateException("카카오 좌표 변환 응답에 지번 주소 없음");
        }
        Parcel parcel = new Parcel(jibun.region2depthName(), jibun.region3depthName(),
                "Y".equals(jibun.mountainYn()), toInt(jibun.mainAddressNo()), toInt(jibun.subAddressNo()));
        return Optional.of(new Addresses(jibun.addressName(),
                doc.roadAddress() == null ? null : doc.roadAddress().addressName(), parcel));
    }

    /**
     * 주소 → 좌표 (출퇴근 직장 좌표가 내비DB에 없을 때). 메모리에서만 쓰고 저장하지 않는다.
     * 결과가 없으면 empty, 본문이나 documents가 빠진 비정상 응답은 예외
     */
    public Optional<LatLng> addressToCoord(String address) {
        CoordResponse response = restClient.get()
                .uri(uri -> uri.path("/v2/local/search/address.json").queryParam("query", address).build())
                .retrieve().body(CoordResponse.class);
        if (response == null || response.documents() == null) {
            throw new IllegalStateException("카카오 주소 검색 응답 형식 오류");
        }
        return response.documents().stream().findFirst().map(d -> new LatLng(d.y(), d.x()));
    }

    public record LatLng(double lat, double lng) {
    }

    record CoordResponse(List<CoordDocument> documents) {
    }

    /** x = 경도, y = 위도 (문자열로 온다) */
    record CoordDocument(double x, double y) {
    }

    // 부번이 없으면 카카오는 빈 문자열을 준다
    private static int toInt(String value) {
        return value == null || value.isBlank() ? 0 : Integer.parseInt(value);
    }

    /** 도로명 주소는 없을 수 있다 */
    public record Addresses(String jibunAddress, String roadAddress, Parcel parcel) {
    }

    /** 필지: 시군구, 법정동, 산 여부, 본번, 부번 */
    public record Parcel(String sggName, String dongName, boolean mountain, int mainNo, int subNo) {
    }

    record Response(List<Document> documents) {
    }

    record Document(Address address, @JsonProperty("road_address") Address roadAddress) {
    }

    record Address(@JsonProperty("address_name") String addressName,
            @JsonProperty("region_2depth_name") String region2depthName,
            @JsonProperty("region_3depth_name") String region3depthName,
            @JsonProperty("mountain_yn") String mountainYn,
            @JsonProperty("main_address_no") String mainAddressNo,
            @JsonProperty("sub_address_no") String subAddressNo) {
    }
}
