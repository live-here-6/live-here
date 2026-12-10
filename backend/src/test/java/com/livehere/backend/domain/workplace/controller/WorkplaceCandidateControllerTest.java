package com.livehere.backend.domain.workplace.controller;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.livehere.backend.domain.address.client.JusoClient;
import com.livehere.backend.domain.address.client.KakaoGeoClient;
import com.livehere.backend.domain.auth.jwt.JwtProvider;
import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.domain.user.repository.UserRepository;
import com.livehere.backend.global.common.enums.Provider;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest(properties = "spring.docker.compose.enabled=false")
@AutoConfigureMockMvc
@Transactional
class WorkplaceCandidateControllerTest {

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtProvider jwtProvider;
    @Autowired
    private UserRepository userRepository;
    // 실제 행안부를 부르지 않는다
    @MockitoBean
    private JusoClient jusoClient;
    @MockitoBean
    private KakaoGeoClient kakaoGeoClient;

    @BeforeEach
    void kakaoFindsEverything() {
        when(kakaoGeoClient.addressToCoord(anyString())).thenReturn(Optional.of(new KakaoGeoClient.LatLng(37.5, 127.0)));
    }

    @Test
    void returnsWorkplaceShape() throws Exception {
        when(jusoClient.search("테헤란로 152")).thenReturn(List.of(
                juso("서울특별시 강남구 테헤란로 152 (역삼동)", "강남파이낸스센터", "1168010100107370000000001"),
                juso("서울특별시 강남구 테헤란로 152-1 (역삼동)", "", "1168010100107370001000001")));

        mockMvc.perform(get("/api/workplace-candidates").param("query", " 테헤란로 152 ").header("Authorization", token()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].address").value("서울특별시 강남구 테헤란로 152 (역삼동)"))
                .andExpect(jsonPath("$[0].buildingName").value("강남파이낸스센터"))
                .andExpect(jsonPath("$[0].bdMgtSn").value("1168010100107370000000001"))
                .andExpect(jsonPath("$[1].buildingName").doesNotExist())
                .andExpect(jsonPath("$[0].jibunAddress").doesNotExist());
    }

    @Test
    void dropsAddressesKakaoCannotLocate() throws Exception {
        when(jusoClient.search("군자역")).thenReturn(List.of(
                juso("서울특별시 광진구 군자역5호선승강장 1", "", "1121510100100010000000001"),
                juso("서울특별시 광진구 천호대로 550 (능동)", "", "1121510100100010000000002")));
        when(kakaoGeoClient.addressToCoord("서울특별시 광진구 군자역5호선승강장 1")).thenReturn(Optional.empty());

        mockMvc.perform(get("/api/workplace-candidates").param("query", "군자역").header("Authorization", token()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].address").value("서울특별시 광진구 천호대로 550 (능동)"));
    }

    @Test
    void keepsCandidatesWhenKakaoFails() throws Exception {
        when(jusoClient.search("군자역")).thenReturn(List.of(
                juso("서울특별시 광진구 군자역5호선승강장 1", "", "1121510100100010000000001")));
        when(kakaoGeoClient.addressToCoord(anyString())).thenThrow(new IllegalStateException("카카오 오류"));

        mockMvc.perform(get("/api/workplace-candidates").param("query", "군자역").header("Authorization", token()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void rejectsBlankQuery() throws Exception {
        mockMvc.perform(get("/api/workplace-candidates").param("query", " ").header("Authorization", token()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_INPUT"));
    }

    @Test
    void returns500WhenJusoFails() throws Exception {
        when(jusoClient.search("테헤란로")).thenThrow(new IllegalStateException("주소검색 오류: E0001"));

        mockMvc.perform(get("/api/workplace-candidates").param("query", "테헤란로").header("Authorization", token()))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.code").value("INTERNAL_ERROR"));
    }

    @Test
    void requiresLogin() throws Exception {
        mockMvc.perform(get("/api/workplace-candidates").param("query", "테헤란로")).andExpect(status().isUnauthorized());
    }

    private static JusoClient.Juso juso(String roadAddr, String bdNm, String bdMgtSn) {
        return new JusoClient.Juso(roadAddr, null, bdNm, bdMgtSn, null, null, null, null, null);
    }

    private String token() {
        User user = userRepository.save(User.builder()
                .nickname("회사검색").provider(Provider.KAKAO).providerUserId("kakao-workplace-search").build());
        return "Bearer " + jwtProvider.createAccessToken(user.getId());
    }
}
