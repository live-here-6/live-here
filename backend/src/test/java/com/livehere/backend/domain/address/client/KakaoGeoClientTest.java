package com.livehere.backend.domain.address.client;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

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
}
