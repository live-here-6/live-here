package com.livehere.backend.domain.address.client;

import java.util.List;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;

/** 행안부 도로명주소 검색 API. 키가 URL(예외 메시지, 로그)에 남지 않게 POST 본문으로 보낸다 */
@Component
public class JusoClient {

    private static final int PAGE_SIZE = 10;
    // 검색어 탓인 오류(한 글자, 특수문자, 너무 김 등)는 결과 없음으로 본다. 키·서버 오류(E0001, E0014, -999)만 예외
    private static final Set<String> KEYWORD_ERRORS = Set.of(
            "E0005", "E0006", "E0008", "E0009", "E0010", "E0011", "E0012", "E0013", "E0015");

    private final RestClient restClient;
    private final String apiKey;

    public JusoClient(RestClient.Builder builder, @Value("${app.juso.api-key:}") String apiKey) {
        this.restClient = builder.baseUrl("https://business.juso.go.kr").build();
        this.apiKey = apiKey;
    }

    /** 검색어에 맞는 주소 첫 페이지(최대 10개) */
    public List<Juso> search(String keyword) {
        var form = new LinkedMultiValueMap<String, String>();
        form.add("confmKey", apiKey);
        form.add("keyword", keyword);
        form.add("currentPage", "1");
        form.add("countPerPage", String.valueOf(PAGE_SIZE));
        form.add("resultType", "json");
        Response response = restClient.post().uri("/addrlink/addrLinkApi.do")
                .contentType(MediaType.APPLICATION_FORM_URLENCODED).body(form)
                .retrieve().body(Response.class);
        if (response == null || response.results() == null || response.results().common() == null) {
            throw new IllegalStateException("주소검색 응답 형식 오류");
        }
        Common common = response.results().common();
        if (KEYWORD_ERRORS.contains(common.errorCode())) {
            return List.of();
        }
        if (!"0".equals(common.errorCode())) {
            throw new IllegalStateException("주소검색 오류: " + common.errorCode() + " " + common.errorMessage());
        }
        return response.results().juso() == null ? List.of() : response.results().juso();
    }

    /**
     * 응답 필드 중 쓰는 것만. bdNm은 건물명이 없으면 빈 문자열.
     * 지번: sggNm 시군구, emdNm 법정동, mtYn 산 여부("0"/"1"), lnbrMnnm 본번, lnbrSlno 부번(없으면 "0")
     */
    public record Juso(String roadAddr, String jibunAddr, String bdNm, String bdMgtSn,
            String sggNm, String emdNm, String mtYn, String lnbrMnnm, String lnbrSlno) {
    }

    record Response(Results results) {
    }

    record Results(Common common, List<Juso> juso) {
    }

    record Common(String errorCode, String errorMessage) {
    }
}
