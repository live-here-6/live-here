package com.livehere.backend.domain.address.client;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriUtils;

class KakaoGeoClientTest {

    private final RestClient.Builder builder = RestClient.builder();
    private final MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
    private final KakaoGeoClient client = new KakaoGeoClient(builder, "test-key");

    @Test
    void sendsLngAsXAndReadsBothAddresses() {
        server.expect(queryParam("x", "126.9416")).andExpect(queryParam("y", "37.4812"))
                .andExpect(header("Authorization", "KakaoAK test-key"))
                .andRespond(withSuccess("""
                        {"meta": {"total_count": 1}, "documents": [{
                          "road_address": {"address_name": "서울특별시 관악구 장군봉3길 33", "building_name": ""},
                          "address": {"address_name": "서울 관악구 봉천동 1522-22", "region_2depth_name": "관악구",
                            "region_3depth_name": "봉천동", "mountain_yn": "N", "main_address_no": "1522",
                            "sub_address_no": "22"}}]}
                        """, MediaType.APPLICATION_JSON));

        assertThat(client.coordToAddress(37.4812, 126.9416)).contains(
                new KakaoGeoClient.Addresses("서울 관악구 봉천동 1522-22", "서울특별시 관악구 장군봉3길 33",
                        new KakaoGeoClient.Parcel("관악구", "봉천동", false, 1522, 22)));
    }

    @Test
    void roadAddressCanBeNull() {
        server.expect(queryParam("x", "127.0")).andRespond(withSuccess("""
                {"documents": [{"road_address": null, "address": {"address_name": "서울 관악구 봉천동 산1",
                  "region_2depth_name": "관악구", "region_3depth_name": "봉천동", "mountain_yn": "Y",
                  "main_address_no": "1", "sub_address_no": ""}}]}
                """, MediaType.APPLICATION_JSON));

        // 부번이 빈 문자열이면 0
        assertThat(client.coordToAddress(37.0, 127.0)).contains(new KakaoGeoClient.Addresses("서울 관악구 봉천동 산1", null,
                new KakaoGeoClient.Parcel("관악구", "봉천동", true, 1, 0)));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "{}", "{\"documents\": null}", "{\"documents\": [{\"road_address\": null}]}"})
    void malformedResponseIsErrorNotNoAddress(String body) {
        server.expect(queryParam("x", "127.0")).andRespond(withSuccess(body, MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> client.coordToAddress(37.0, 127.0)).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void emptyOnlyWhenDocumentsIsEmptyArray() {
        server.expect(queryParam("x", "127.0")).andRespond(withSuccess("""
                {"meta": {"total_count": 0}, "documents": []}
                """, MediaType.APPLICATION_JSON));

        assertThat(client.coordToAddress(37.0, 127.0)).isEmpty();
    }

    @Test
    void addressToCoordReadsStringXy() {
        server.expect(queryParam("query", encoded("경기도 성남시 분당구 판교역로 235"))).andRespond(withSuccess("""
                {"meta": {"total_count": 1}, "documents": [{"address_name": "경기 성남시 분당구 판교역로 235",
                  "x": "127.108690978068", "y": "37.402048486442"}]}
                """, MediaType.APPLICATION_JSON));

        assertThat(client.addressToCoord("경기도 성남시 분당구 판교역로 235"))
                .contains(new KakaoGeoClient.LatLng(37.402048486442, 127.108690978068));
    }

    @Test
    void addressToCoordEmptyOnlyForEmptyDocuments() {
        server.expect(queryParam("query", encoded("없는 주소"))).andRespond(withSuccess(
                "{\"meta\": {\"total_count\": 0}, \"documents\": []}", MediaType.APPLICATION_JSON));
        server.expect(queryParam("query", encoded("깨진 응답"))).andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));

        assertThat(client.addressToCoord("없는 주소")).isEmpty();
        assertThatThrownBy(() -> client.addressToCoord("깨진 응답")).isInstanceOf(IllegalStateException.class);
    }

    // 요청 URL에는 UTF-8로 인코딩된 값이 들어간다
    private static String encoded(String value) {
        return UriUtils.encode(value, StandardCharsets.UTF_8);
    }
}
