package com.livehere.backend.domain.amenity;

import com.livehere.backend.domain.amenity.client.KakaoAmenityClient;
import com.livehere.backend.domain.amenity.controller.AmenityController;
import com.livehere.backend.domain.amenity.dto.AmenityRequestValidator;
import com.livehere.backend.domain.amenity.service.AmenityService;
import com.livehere.backend.global.exception.GlobalExceptionHandler;
import java.net.SocketTimeoutException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.client.RestClient;

import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class AmenityApiTest {
    private MockRestServiceServer upstream;
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        var builder = RestClient.builder();
        upstream = MockRestServiceServer.bindTo(builder).build();
        mvc = MockMvcBuilders.standaloneSetup(new AmenityController(
                new AmenityService(new KakaoAmenityClient(builder, "test-key")), new AmenityRequestValidator()))
                .setControllerAdvice(new GlobalExceptionHandler()).build();
    }

    private String response(String documents, int total) {
        return "{\"meta\":{\"total_count\":" + total + ",\"pageable_count\":" + total
                + ",\"is_end\":true},\"documents\":[" + documents + "]}";
    }

    private String place(String id, int distance, String category) {
        return place(id, distance, category, "127.001", "37.002");
    }

    private String place(String id, int distance, String category, String x, String y) {
        return "{\"id\":\"" + id + "\",\"distance\":\"" + distance
                + "\",\"category_name\":\"" + category + "\",\"place_name\":\"" + id + " 지점\""
                + ",\"x\":\"" + x + "\",\"y\":\"" + y + "\"}";
    }

    @Test
    void noSelectionDoesNotCallProvider() throws Exception {
        mvc.perform(get("/api/amenities").param("lat", "37").param("lng", "127"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.amenityScore").isEmpty())
                .andExpect(jsonPath("$.items").isEmpty()).andExpect(jsonPath("$.totalCount").value(0));
        upstream.verify();
    }

    @ParameterizedTest
    @CsvSource({"lat,NaN", "lat,91", "lng,Infinity", "lng,-181", "types,GYM GYM",
            "types,UNKNOWN", "lat,abc"})
    void invalidInputReturnsField(String field, String value) throws Exception {
        var request = get("/api/amenities").param("lat", "37").param("lng", "127");
        request.queryParam(field, value);
        // Replace rather than append the existing coordinate.
        if (field.equals("lat") || field.equals("lng")) {
            request = get("/api/amenities").param("lat", field.equals("lat") ? value : "37")
                    .param("lng", field.equals("lng") ? value : "127");
        }
        mvc.perform(request).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_INPUT"))
                .andExpect(jsonPath("$.errors[0].field").value(field));
        upstream.verify();
    }

    @ParameterizedTest
    @ValueSource(strings = {"GYM,GYM", "GYM,PARK,DAISO,MART"})
    void duplicateAndTooManyTypes(String types) throws Exception {
        mvc.perform(get("/api/amenities").param("lat", "37").param("lng", "127").param("types", types))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors[0].field").value("types"));
        upstream.verify();
    }

    @Test
    void missingLatitude() throws Exception {
        mvc.perform(get("/api/amenities").param("lng", "127"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors[0].field").value("lat"));
    }

    @ParameterizedTest
    @CsvSource({"CONVENIENCE_STORE,CS2", "HOSPITAL,HP8", "PHARMACY,PM9", "SUBWAY,SW8", "BANK,BK9", "CAFE,CE7"})
    void categoryNearestAndCountUseDifferentRadii(String type, String category) throws Exception {
        upstream.expect(queryParam("radius", "1500")).andExpect(queryParam("category_group_code", category))
                .andExpect(queryParam("x", "127.0")).andExpect(queryParam("y", "37.0"))
                .andExpect(queryParam("sort", "distance")).andExpect(header("Authorization", "KakaoAK test-key"))
                .andRespond(withSuccess(response(place("1", 200, "시설"), 1), MediaType.APPLICATION_JSON));
        upstream.expect(queryParam("radius", "500"))
                .andRespond(withSuccess(response(place("1", 200, "시설"), 120), MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/amenities").param("lat", "37").param("lng", "127").param("types", type))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].countWithin500m").value(120))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.items[0].placeName").value("1 지점"))
                .andExpect(jsonPath("$.items[0].lat").value(37.002))
                .andExpect(jsonPath("$.items[0].lng").value(127.001))
                .andExpect(jsonPath("$.items[0].nearestWalkMinutes").value(3))
                .andExpect(jsonPath("$.amenityScore").value(100));
        upstream.verify();
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', nullValues = "NULL", value = {
            "서울 마포구 예시로 1|서울 마포구 예시동 1|http://place.map.kakao.com/123|서울 마포구 예시로 1|http://place.map.kakao.com/123",
            "|서울 마포구 예시동 1|https://place.map.kakao.com/9|서울 마포구 예시동 1|https://place.map.kakao.com/9",
            "' '|' '|javascript:alert(1)|NULL|NULL",
            "||https://evil.example/place.map.kakao.com/1|NULL|NULL"})
    void detailFieldsForMapOnly(String road, String jibun, String url, String address, String placeUrl) throws Exception {
        String doc = "{\"id\":\"b\",\"distance\":\"300\",\"category_name\":\"문화,예술 > 도서 > 서점\","
                + "\"place_name\":\"예시문고\",\"x\":\"127.001\",\"y\":\"37.002\",\"road_address_name\":" + json(road)
                + ",\"address_name\":" + json(jibun) + ",\"place_url\":" + json(url) + "}";
        upstream.expect(queryParam("radius", "1500")).andRespond(withSuccess(response(doc, 1), MediaType.APPLICATION_JSON));
        upstream.expect(queryParam("radius", "500")).andRespond(withSuccess(response(doc, 1), MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/amenities").param("lat", "37").param("lng", "127").param("types", "BOOKSTORE"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].categoryName").value("도서 > 서점"))
                .andExpect(address == null ? jsonPath("$.items[0].address").isEmpty() : jsonPath("$.items[0].address").value(address))
                .andExpect(placeUrl == null ? jsonPath("$.items[0].placeUrl").isEmpty() : jsonPath("$.items[0].placeUrl").value(placeUrl));
        upstream.verify();
    }

    private static String json(String value) {
        return value == null ? "null" : "\"" + value + "\"";
    }

    @ParameterizedTest
    @CsvSource({"GYM,헬스장", "PARK,공원", "DAISO,다이소", "LIBRARY,도서관"})
    void emptySearchIsZeroNotFailure(String type, String keyword) throws Exception {
        upstream.expect(queryParam("query", java.net.URLEncoder.encode(keyword, java.nio.charset.StandardCharsets.UTF_8)))
                .andRespond(withSuccess(response("", 0), MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/amenities").param("lat", "37").param("lng", "127").param("types", type))
                .andExpect(status().isOk()).andExpect(jsonPath("$.amenityScore").value(0))
                .andExpect(jsonPath("$.items[0].nearestWalkMinutes").isEmpty())
                .andExpect(jsonPath("$.items[0].placeName").isEmpty())
                .andExpect(jsonPath("$.items[0].lat").isEmpty()).andExpect(jsonPath("$.items[0].lng").isEmpty())
                .andExpect(jsonPath("$.items[0].categoryName").isEmpty()).andExpect(jsonPath("$.items[0].placeUrl").isEmpty())
                .andExpect(jsonPath("$.items[0].status").value("FAR"));
        upstream.verify();
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {"COIN_LAUNDRY|빨래방|가정,생활 > 세탁소 > 셀프빨래방",
            "BATHHOUSE|목욕탕|가정,생활 > 목욕탕,사우나 > 찜질방",
            "BAKERY|베이커리|음식점 > 간식 > 제과,베이커리 > 파리바게뜨", "LIBRARY|도서관|교육 > 도서관",
            "GYM|헬스장|스포츠,레저 > 스포츠시설 > 헬스클럽", "PARK|공원|여행 > 공원 > 도시근린공원",
            "ANIMAL_HOSPITAL|동물병원|의료,건강 > 동물병원",
            "SIDE_DISH|반찬가게|가정,생활 > 식품판매 > 반찬가게",
            "PILATES|필라테스|스포츠,레저 > 요가,필라테스 > 필라테스",
            "STUDY_CAFE|스터디카페|서비스,산업 > 전문대행 > 공간대여 > 스터디카페,스터디룸",
            "OLIVE_YOUNG|올리브영|가정,생활 > 드럭스토어 > 올리브영", "BOOKSTORE|서점|문화,예술 > 도서 > 서점",
            "POST_OFFICE|우체국|사회,공공기관 > 행정기관 > 과학기술정보통신부 > 우편취급국"})
    void keywordTypesKeepOnlyMatchingCategory(String type, String keyword, String category) throws Exception {
        String query = java.net.URLEncoder.encode(keyword, java.nio.charset.StandardCharsets.UTF_8);
        String body = response(place("other", 30, "가정,생활 > 세탁소") + "," + place("hit", 400, category), 2);
        upstream.expect(queryParam("radius", "1500")).andExpect(queryParam("query", query))
                .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));
        upstream.expect(queryParam("radius", "500")).andExpect(queryParam("query", query))
                .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/amenities").param("lat", "37").param("lng", "127").param("types", type))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].placeName").value("hit 지점"))
                .andExpect(jsonPath("$.items[0].countWithin500m").value(1));
        upstream.verify();
    }

    @Test
    void hospitalSkipsAnimalHospital() throws Exception {
        upstream.expect(queryParam("radius", "1500")).andExpect(queryParam("category_group_code", "HP8"))
                .andRespond(withSuccess(response(place("vet", 240, "의료,건강 > 동물병원") + ","
                        + place("clinic", 280, "의료,건강 > 병원 > 내과"), 2), MediaType.APPLICATION_JSON));
        upstream.expect(queryParam("radius", "500"))
                .andRespond(withSuccess(response(place("vet", 240, "의료,건강 > 동물병원"), 7), MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/amenities").param("lat", "37").param("lng", "127").param("types", "HOSPITAL"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].placeName").value("clinic 지점"));
        upstream.verify();
    }

    @Test
    void martUsesCloserOfLargeMartAndChainOrOrganicSupermarket() throws Exception {
        String query = java.net.URLEncoder.encode("슈퍼마켓", java.nio.charset.StandardCharsets.UTF_8);
        // 업종이 그냥 "슈퍼마켓"뿐인 곳(건물 안 매점 등)은 더 가까워도 빼고, 유기농슈퍼와 대형슈퍼만 남긴다
        String supers = response(place("corner", 50, "가정,생활 > 슈퍼마켓").replace("corner 지점", "메트라이프 코너마") + ","
                + place("organic", 300, "가정,생활 > 슈퍼마켓 > 유기농슈퍼 > 오아시스마켓") + ","
                + place("big", 450, "가정,생활 > 슈퍼마켓 > 대형슈퍼"), 3);
        upstream.expect(queryParam("radius", "1500")).andExpect(queryParam("category_group_code", "MT1"))
                .andRespond(withSuccess(response(place("big", 450, "가정,생활 > 슈퍼마켓 > 대형슈퍼"), 1),
                        MediaType.APPLICATION_JSON));
        upstream.expect(queryParam("radius", "1500")).andExpect(queryParam("query", query))
                .andRespond(withSuccess(supers, MediaType.APPLICATION_JSON));
        upstream.expect(queryParam("radius", "500")).andExpect(queryParam("category_group_code", "MT1"))
                .andRespond(withSuccess(response(place("big", 450, "가정,생활 > 슈퍼마켓 > 대형슈퍼"), 1),
                        MediaType.APPLICATION_JSON));
        upstream.expect(queryParam("radius", "500")).andExpect(queryParam("query", query))
                .andRespond(withSuccess(supers, MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/amenities").param("lat", "37").param("lng", "127").param("types", "MART"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].placeName").value("organic 지점"))
                .andExpect(jsonPath("$.items[0].countWithin500m").value(2));
        upstream.verify();
    }

    @Test
    void bookstoreSkipsRacingFormAndPrintShops() throws Exception {
        String query = java.net.URLEncoder.encode("서점", java.nio.charset.StandardCharsets.UTF_8);
        String body = response(place("racing", 100, "문화,예술 > 도서 > 서점").replace("racing 지점", "유신예상종합지") + ","
                + place("paper", 150, "문화,예술 > 도서 > 서점").replace("paper 지점", "동아일보 풍납성내독자센터") + ","
                + place("books", 400, "문화,예술 > 도서 > 서점 > 중고서점"), 3);
        upstream.expect(queryParam("radius", "1500")).andExpect(queryParam("query", query))
                .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));
        upstream.expect(queryParam("radius", "500")).andExpect(queryParam("query", query))
                .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/amenities").param("lat", "37").param("lng", "127").param("types", "BOOKSTORE"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].placeName").value("books 지점"))
                .andExpect(jsonPath("$.items[0].countWithin500m").value(1));
        upstream.verify();
    }

    @Test
    void libraryFiltersCafeAndCountsAllPages() throws Exception {
        upstream.expect(queryParam("radius", "1500")).andRespond(withSuccess(
                response(place("cafe", 20, "음식점 > 카페") + "," + place("lib", 500, "교육 > 도서관"), 2),
                MediaType.APPLICATION_JSON));
        upstream.expect(queryParam("page", "1")).andExpect(queryParam("radius", "500"))
                .andRespond(withSuccess("{\"meta\":{\"total_count\":3,\"pageable_count\":3,\"is_end\":false},"
                        + "\"documents\":[" + place("cafe", 20, "음식점 > 카페") + "," + place("lib", 500, "도서관") + "]}",
                        MediaType.APPLICATION_JSON));
        upstream.expect(queryParam("page", "2")).andRespond(withSuccess(
                response(place("lib2", 500, "도서관"), 3), MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/amenities").param("lat", "37").param("lng", "127").param("types", "LIBRARY"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].nearestWalkMinutes").value(8))
                .andExpect(jsonPath("$.items[0].placeName").value("lib 지점"))
                .andExpect(jsonPath("$.items[0].countWithin500m").value(2));
        upstream.verify();
    }

    @Test
    void unsortedKeywordResultPicksClosestPlace() throws Exception {
        upstream.expect(queryParam("radius", "1500")).andRespond(withSuccess(
                response(place("far", 358, "공원") + "," + place("near", 334, "공원"), 2), MediaType.APPLICATION_JSON));
        upstream.expect(queryParam("radius", "500")).andRespond(withSuccess(
                response(place("far", 358, "공원") + "," + place("near", 334, "공원"), 2), MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/amenities").param("lat", "37").param("lng", "127").param("types", "PARK"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].placeName").value("near 지점"))
                .andExpect(jsonPath("$.items[0].nearestWalkMinutes").value(5))
                .andExpect(jsonPath("$.items[0].countWithin500m").value(2));
        upstream.verify();
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "{}", "{\"documents\":[]}", "{\"meta\":{},\"documents\":[]}",
            "{\"meta\":{\"total_count\":0,\"pageable_count\":0,\"is_end\":true},\"documents\":[null]}"})
    void malformedResponsesAreNotZeroScores(String body) throws Exception {
        upstream.expect(queryParam("radius", "1500")).andRespond(withSuccess(body, MediaType.APPLICATION_JSON));
        assertProviderFailure(500, "INTERNAL_ERROR");
    }

    @ParameterizedTest
    @CsvSource({"abc,37", "127,NaN", "181,37", "127,91"})
    void malformedNearestCoordinateIsFailure(String x, String y) throws Exception {
        upstream.expect(queryParam("radius", "1500")).andRespond(withSuccess(
                response(place("1", 200, "스포츠,레저 > 스포츠시설 > 헬스클럽", x, y), 1), MediaType.APPLICATION_JSON));
        assertProviderFailure(500, "INTERNAL_ERROR");
    }

    @ParameterizedTest
    @ValueSource(ints = {401, 403, 500, 503})
    void upstreamHttpErrorsAreSanitized(int code) throws Exception {
        upstream.expect(queryParam("radius", "1500"))
                .andRespond(withStatus(HttpStatus.valueOf(code)).body("secret-provider-details"));
        assertProviderFailure(500, "INTERNAL_ERROR");
    }

    @Test
    void timeoutUsesCommonInternalError() throws Exception {
        upstream.expect(queryParam("radius", "1500")).andRespond(withException(new SocketTimeoutException("secret")));
        assertProviderFailure(500, "INTERNAL_ERROR");
    }

    @Test
    void quotaOnSecondFacilityDiscardsPartialScores() throws Exception {
        // 시설 종류별 검색이 동시에 나가 도착 순서가 매번 달라서, 이 테스트만 순서 없이 종류로 구분한다
        var builder = RestClient.builder();
        upstream = MockRestServiceServer.bindTo(builder).ignoreExpectOrder(true).build();
        mvc = MockMvcBuilders.standaloneSetup(new AmenityController(
                new AmenityService(new KakaoAmenityClient(builder, "test-key")), new AmenityRequestValidator()))
                .setControllerAdvice(new GlobalExceptionHandler()).build();
        upstream.expect(queryParam("radius", "1500")).andExpect(queryParam("category_group_code", "CS2"))
                .andRespond(withSuccess(response(place("1", 200, "??"), 1), MediaType.APPLICATION_JSON));
        upstream.expect(queryParam("radius", "500")).andExpect(queryParam("category_group_code", "CS2"))
                .andRespond(withSuccess(response(place("1", 200, "??"), 1), MediaType.APPLICATION_JSON));
        upstream.expect(queryParam("radius", "1500"))
                .andExpect(queryParam("query", java.net.URLEncoder.encode("헬스장", java.nio.charset.StandardCharsets.UTF_8)))
                .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS));
        mvc.perform(get("/api/amenities").param("lat", "37").param("lng", "127").param("types", "CONVENIENCE_STORE,GYM"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.amenityScore").isEmpty())
                .andExpect(jsonPath("$.satisfiedCount").isEmpty()).andExpect(jsonPath("$.totalCount").isEmpty())
                .andExpect(jsonPath("$.items").isEmpty());
        upstream.verify();
    }

    @Test
    void quotaDuringCountAlsoReturnsUnrated() throws Exception {
        upstream.expect(queryParam("radius", "1500")).andRespond(withSuccess(
                response(place("1", 200, "??"), 1), MediaType.APPLICATION_JSON));
        upstream.expect(queryParam("radius", "500")).andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS));
        mvc.perform(get("/api/amenities").param("lat", "37").param("lng", "127").param("types", "PHARMACY"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.amenityScore").isEmpty())
                .andExpect(jsonPath("$.items").isEmpty());
        upstream.verify();
    }

    private void assertProviderFailure(int status, String code) throws Exception {
        mvc.perform(get("/api/amenities").param("lat", "37").param("lng", "127").param("types", "GYM"))
                .andExpect(status().is(status)).andExpect(jsonPath("$.code").value(code))
                .andExpect(jsonPath("$.items").doesNotExist())
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("secret"))));
        upstream.verify();
    }
}
