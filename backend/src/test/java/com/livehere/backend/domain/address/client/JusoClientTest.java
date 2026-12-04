package com.livehere.backend.domain.address.client;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;

class JusoClientTest {

    private final RestClient.Builder builder = RestClient.builder();
    private final MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
    private final JusoClient client = new JusoClient(builder, "test-key");

    @Test
    void postsKeyInBodyNotUrl() {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("confmKey", "test-key");
        form.add("keyword", "서울 관악구 봉천동 1522-22");
        form.add("currentPage", "1");
        form.add("countPerPage", "10");
        form.add("resultType", "json");
        server.expect(requestTo("https://business.juso.go.kr/addrlink/addrLinkApi.do"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(content().formData(form))
                .andRespond(withSuccess("""
                        {"results": {"common": {"errorCode": "0", "errorMessage": "정상", "totalCount": "1"},
                          "juso": [{"roadAddr": "서울특별시 관악구 장군봉3길 33 (봉천동)",
                            "jibunAddr": "서울특별시 관악구 봉천동 1522-22", "bdNm": "",
                            "bdMgtSn": "1162010100115220022028589", "zipNo": "08784",
                            "sggNm": "관악구", "emdNm": "봉천동", "mtYn": "0", "lnbrMnnm": "1522", "lnbrSlno": "22"}]}}
                        """, MediaType.APPLICATION_JSON));

        assertThat(client.search("서울 관악구 봉천동 1522-22")).containsExactly(new JusoClient.Juso(
                "서울특별시 관악구 장군봉3길 33 (봉천동)", "서울특별시 관악구 봉천동 1522-22", "",
                "1162010100115220022028589", "관악구", "봉천동", "0", "1522", "22"));
    }

    @Test
    void throwsOnApiErrorCode() {
        server.expect(requestTo("https://business.juso.go.kr/addrlink/addrLinkApi.do")).andRespond(withSuccess("""
                {"results": {"common": {"errorCode": "E0001", "errorMessage": "승인되지 않은 KEY 입니다."}, "juso": null}}
                """, MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> client.search("봉천동"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("E0001")
                .hasMessageNotContaining("test-key");
    }

    @Test
    void returnsEmptyOnKeywordError() {
        server.expect(requestTo("https://business.juso.go.kr/addrlink/addrLinkApi.do")).andRespond(withSuccess("""
                {"results": {"common": {"errorCode": "E0008", "errorMessage": "검색어는 두글자 이상 입력되어야 합니다."}, "juso": null}}
                """, MediaType.APPLICATION_JSON));

        assertThat(client.search("강")).isEmpty();
    }
}
