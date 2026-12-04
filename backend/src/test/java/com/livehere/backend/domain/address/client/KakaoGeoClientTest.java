package com.livehere.backend.domain.address.client;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import org.junit.jupiter.api.Test;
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
                          "address": {"address_name": "서울 관악구 봉천동 1522-22", "main_address_no": "1522"}}]}
                        """, MediaType.APPLICATION_JSON));

        assertThat(client.coordToAddress(37.4812, 126.9416)).contains(
                new KakaoGeoClient.Addresses("서울 관악구 봉천동 1522-22", "서울특별시 관악구 장군봉3길 33"));
    }

    @Test
    void roadAddressCanBeNull() {
        server.expect(queryParam("x", "127.0")).andRespond(withSuccess("""
                {"documents": [{"road_address": null, "address": {"address_name": "서울 관악구 봉천동 1"}}]}
                """, MediaType.APPLICATION_JSON));

        assertThat(client.coordToAddress(37.0, 127.0)).contains(new KakaoGeoClient.Addresses("서울 관악구 봉천동 1", null));
    }

    @Test
    void emptyWhenNoAddress() {
        server.expect(queryParam("x", "127.0")).andRespond(withSuccess("""
                {"meta": {"total_count": 0}, "documents": []}
                """, MediaType.APPLICATION_JSON));

        assertThat(client.coordToAddress(37.0, 127.0)).isEmpty();
    }
}
