package com.livehere.backend.domain.neighborhood;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.hamcrest.Matchers.startsWith;

import com.livehere.backend.domain.neighborhood.station.SeoulMetroPathClient;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class SeoulMetroPathClientTest {

    private final RestClient.Builder builder = RestClient.builder();
    private final MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
    // 포털 Decoding 키에는 + / = 가 들어 있어 인코딩해서 보내야 한다
    // 2026-12-11 (금) 새벽 2시. 지금 시각을 보내면 지하철이 없어 0초가 온다
    private final Clock clock = Clock.fixed(Instant.parse("2026-12-10T17:00:00Z"), ZoneId.of("Asia/Seoul"));
    private final SeoulMetroPathClient client = new SeoulMetroPathClient(builder, "abc+def/=", clock);

    @Test
    void asksByStationCodeWithoutTimetableAndReadsTotalSeconds() {
        server.expect(requestTo(startsWith("https://apis.data.go.kr/B553766/path2/getShtrmPath2?serviceKey=abc%2Bdef%2F%3D&")))
                .andExpect(queryParam("dptreStn", "0239")).andExpect(queryParam("arvlStn", "0222"))
                .andExpect(queryParam("stationValueType", "code")).andExpect(queryParam("schInclYn", "N"))
                .andExpect(queryParam("searchType", "duration")).andExpect(queryParam("dataType", "JSON"))
                .andExpect(queryParam("searchDt", "2026-12-11%2008%3A00%3A00"))
                .andRespond(withSuccess("""
                        {"header": {"resultCode": "00", "resultMsg": "정상"},
                         "body": {"totalReqHr": 1920, "totalDstc": 15200, "trsitNmtm": 0, "paths": []}}
                        """, MediaType.APPLICATION_JSON));

        assertThat(client.seconds("0239", "0222")).hasValue(1920);
        server.verify();
    }

    @Test
    void sameStationIsZeroWithoutCall() {
        assertThat(client.seconds("0239", "0239")).hasValue(0);
        server.verify();
    }

    @Test
    void unknownStationIsNoRoute() {
        server.expect(queryParam("dptreStn", "9999")).andRespond(withSuccess(
                "{\"header\": {\"resultCode\": 10, \"resultMsg\": \"출발역명 또는 도착역명이 존재하지 않습니다.\"}}",
                MediaType.APPLICATION_JSON));

        assertThat(client.seconds("9999", "0222")).isEmpty();
    }

    @Test
    void unknownStationCodeIsNoRoute() {
        server.expect(queryParam("dptreStn", "0737")).andRespond(withSuccess(
                "{\"header\": {\"resultCode\": \"14\", \"resultMsg\": \"출발역코드 또는 도착역코드가 존재하지 않습니다.\"}}",
                MediaType.APPLICATION_JSON));

        assertThat(client.seconds("0737", "0222")).isEmpty();
    }

    @Test
    void zeroSecondsBetweenDifferentStationsIsNoRoute() {
        server.expect(queryParam("dptreStn", "4929")).andRespond(withSuccess(
                "{\"header\": {\"resultCode\": \"00\"}, \"body\": {\"totalReqHr\": 0, \"paths\": []}}",
                MediaType.APPLICATION_JSON));

        assertThat(client.seconds("4929", "0222")).isEmpty();
    }

    @Test
    void otherErrorsThrow() {
        server.expect(queryParam("dptreStn", "0239")).andRespond(withSuccess(
                "{\"header\": {\"resultCode\": 99, \"resultMsg\": \"서버 내부 오류입니다.\"}}", MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> client.seconds("0239", "0222")).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void weekendAsksNextMondayMorning() {
        // 2026-12-12 (토) 낮 → 12-14 (월) 오전 8시
        Clock saturday = Clock.fixed(Instant.parse("2026-12-12T03:00:00Z"), ZoneId.of("Asia/Seoul"));
        RestClient.Builder weekendBuilder = RestClient.builder();
        MockRestServiceServer weekendServer = MockRestServiceServer.bindTo(weekendBuilder).build();
        SeoulMetroPathClient weekendClient = new SeoulMetroPathClient(weekendBuilder, "key", saturday);
        weekendServer.expect(queryParam("searchDt", "2026-12-14%2008%3A00%3A00")).andRespond(withSuccess(
                "{\"header\": {\"resultCode\": \"00\"}, \"body\": {\"totalReqHr\": 600}}",
                MediaType.APPLICATION_JSON));

        assertThat(weekendClient.seconds("0239", "0222")).hasValue(600);
        weekendServer.verify();
    }
}
