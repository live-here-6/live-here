package com.livehere.backend.domain.neighborhood.station;

import java.net.URI;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.OptionalInt;
import java.util.Set;
import lombok.extern.slf4j.Slf4j;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

/**
 * 서울교통공사 최단경로이동정보 (공공데이터포털 15143842, 무료, 이용허락범위 제한 없음, 개발계정 하루 10,000건).
 * 역코드로 묻고(stationValueType=code) 열차시간표 없이(schInclYn=N) 최소시간 경로의 totalReqHr(초)를 쓴다.
 * 보내는 값은 역코드 두 개와 검색일시뿐이다.
 * 검색일시는 평일 오전 8시로 고정한다. 지금 시각을 보내면 지하철이 안 다니는 새벽에는 모든 쌍이 0초(경로 없음)로 온다.
 */
@Slf4j
public class SeoulMetroPathClient implements StationTravelTimeClient {

    private static final String BASE_URL = "https://apis.data.go.kr/B553766/path2/getShtrmPath2";
    private static final DateTimeFormatter SEARCH_DT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    // 00 성공. 10 역명 없음, 14 역코드 없음은 경로 없음으로 본다. 나머지(입력 형식 오류, 99 서버 오류)는 예외
    private static final Set<String> NO_ROUTE = Set.of("10", "14");

    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
    private static final LocalTime COMMUTE_TIME = LocalTime.of(8, 0);

    private final RestClient restClient;
    private final String serviceKey;
    private final Clock clock;

    public SeoulMetroPathClient(RestClient.Builder builder, String serviceKey) {
        this(builder, serviceKey, Clock.system(SEOUL));
    }

    public SeoulMetroPathClient(RestClient.Builder builder, String serviceKey, Clock clock) {
        this.restClient = builder.build();
        this.serviceKey = serviceKey;
        this.clock = clock;
    }

    @Override
    public OptionalInt seconds(String fromCode, String toCode) {
        if (fromCode.equals(toCode)) {
            return OptionalInt.of(0);
        }
        // 실거래가 클라이언트와 같이 포털 키(Decoding 키, + / = 포함)를 값만 엄격하게 인코딩한다
        URI uri = UriComponentsBuilder.fromUriString(BASE_URL)
                .queryParam("serviceKey", "{key}").queryParam("dataType", "JSON")
                .queryParam("dptreStn", "{from}").queryParam("arvlStn", "{to}").queryParam("searchDt", "{dt}")
                .queryParam("searchType", "duration").queryParam("schInclYn", "N")
                .queryParam("stationValueType", "code")
                .encode().buildAndExpand(serviceKey, fromCode, toCode, searchDateTime(LocalDate.now(clock)).format(SEARCH_DT)).toUri();
        // 예외 메시지에는 키가 든 URL이 들어갈 수 있어 호출측은 예외 종류만 남긴다
        Response response = restClient.get().uri(uri).retrieve().body(Response.class);
        if (response == null || response.header() == null) {
            throw new IllegalStateException("서울교통공사 최단경로 응답 형식 오류");
        }
        String code = normalize(response.header().resultCode());
        if (NO_ROUTE.contains(code)) {
            log.warn("서울교통공사 최단경로 역 없음: {} → {}", fromCode, toCode);
            return OptionalInt.empty();
        }
        if (!"00".equals(code) || response.body() == null || response.body().totalReqHr() == null) {
            throw new IllegalStateException("서울교통공사 최단경로 오류 응답: " + code);
        }
        // 다른 역인데 0초면 경로를 못 찾은 것이다 (예: 김포골드라인 김포공항 4929 → 강남이 경로 없이 0초로 온다)
        if (response.body().totalReqHr() == 0) {
            log.warn("서울교통공사 최단경로 0초 응답: {} → {}", fromCode, toCode);
            return OptionalInt.empty();
        }
        return OptionalInt.of(response.body().totalReqHr());
    }

    /** 오늘이 평일이면 오늘, 주말이면 다음 월요일의 오전 8시. 주말 운행표(급행 없음 등)를 피한다 */
    static LocalDateTime searchDateTime(LocalDate today) {
        LocalDate day = today;
        while (day.getDayOfWeek() == DayOfWeek.SATURDAY || day.getDayOfWeek() == DayOfWeek.SUNDAY) {
            day = day.plusDays(1);
        }
        return day.atTime(COMMUTE_TIME);
    }

    // 명세의 resultCode는 정수(0)로도, 문자열("00")로도 적혀 있어 두 자리 문자열로 맞춘다
    static String normalize(String resultCode) {
        if (resultCode == null) {
            return "";
        }
        String trimmed = resultCode.trim();
        return trimmed.length() == 1 ? "0" + trimmed : trimmed;
    }

    @Override
    public boolean cacheable() {
        return true;
    }

    record Response(Header header, Body body) {
    }

    record Header(String resultCode, String resultMsg) {
    }

    record Body(Integer totalReqHr, Integer totalDstc, Integer trsitNmtm) {
    }
}
