package com.livehere.backend.domain.commute.client;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.livehere.backend.domain.commute.client.KakaoTransitClient.Properties;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

class KakaoTransitClientTest {

    private final RestClient.Builder builder = RestClient.builder();
    private final MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
    private final KakaoTransitClient client = new KakaoTransitClient(builder, "test-key");

    @Test
    void sendsLngAsXAndPicksFastestRoute() {
        server.expect(queryParam("start_x", "126.9294")).andExpect(queryParam("start_y", "37.4842"))
                .andExpect(queryParam("end_x", "127.0276")).andExpect(queryParam("end_y", "37.4979"))
                .andExpect(header("Authorization", "KakaoAK test-key"))
                .andRespond(withSuccess("""
                        {"status": "OK", "properties": {"total": 2}, "routes": [
                          {"properties": {"type": "BUS", "totalDistance": 8300, "totalTime": 2280, "transfers": 1,
                             "fare": {"value": 1500}}, "steps": []},
                          {"properties": {"type": "SUBWAY", "totalDistance": 10047, "totalTime": 1182, "transfers": 0},
                           "steps": [{"properties": {"type": "SUBWAY", "distance": 10000, "time": 1080,
                             "guidance": "2호선 (신림 > 강남)"}}]}]}
                        """, MediaType.APPLICATION_JSON));

        var route = client.fastest(37.4842, 126.9294, 37.4979, 127.0276).orElseThrow();

        assertThat(route.properties()).isEqualTo(new Properties(1182, 10047, 0));
        assertThat(route.steps()).hasSize(1);
        server.verify();
    }

    @ParameterizedTest
    @ValueSource(strings = {"NO_RESULTS", "EQUAL_POINTS", "STARTNODES_NULL", "ENDNODES_NULL"})
    void emptyOnlyWhenNoRoute(String status) {
        server.expect(queryParam("start_x", "127.0")).andRespond(withSuccess(
                "{\"status\": \"" + status + "\", \"properties\": {\"total\": 0}}", MediaType.APPLICATION_JSON));

        assertThat(client.fastest(37.0, 127.0, 37.0001, 127.0)).isEmpty();
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "{\"status\": \"INVALID_REQUEST\"}",
        "{\"status\": \"UNKNOWN_NEW_STATUS\"}",
        "{\"status\": \"OK\", \"properties\": {\"total\": 1}}",
        "{\"status\": \"OK\", \"routes\": []}"})
    void badRequestOrMalformedOkIsError(String body) {
        server.expect(queryParam("start_x", "127.0")).andRespond(withSuccess(body, MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> client.fastest(37.0, 127.0, 37.1, 127.1)).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void emptyWhenDailyQuotaExceeded() {
        server.expect(queryParam("start_x", "127.0")).andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS));

        assertThat(client.fastest(37.0, 127.0, 37.1, 127.1)).isEmpty();
    }

    @Test
    void otherHttpErrorsPropagate() {
        server.expect(queryParam("start_x", "127.0")).andRespond(withStatus(HttpStatus.UNAUTHORIZED));

        assertThatThrownBy(() -> client.fastest(37.0, 127.0, 37.1, 127.1))
                .isInstanceOf(HttpClientErrorException.class);
    }

    @Test
    void missingStatusIsError() {
        server.expect(queryParam("start_x", "127.0")).andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> client.fastest(37.0, 127.0, 37.1, 127.1)).isInstanceOf(IllegalStateException.class);
    }
}
