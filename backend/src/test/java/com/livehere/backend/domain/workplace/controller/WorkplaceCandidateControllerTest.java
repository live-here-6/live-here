package com.livehere.backend.domain.workplace.controller;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.livehere.backend.domain.address.client.JusoClient;
import com.livehere.backend.domain.auth.jwt.JwtProvider;
import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.domain.user.repository.UserRepository;
import com.livehere.backend.global.common.enums.Provider;
import java.util.List;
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

    @Test
    void returnsWorkplaceShape() throws Exception {
        when(jusoClient.search("테헤란로 152")).thenReturn(List.of(
                new JusoClient.Juso("서울특별시 강남구 테헤란로 152 (역삼동)", "서울특별시 강남구 역삼동 737",
                        "강남파이낸스센터", "1168010100107370000000001", null, null, null, null, null),
                juso("서울특별시 강남구 테헤란로 152-1 (역삼동)", "", "1168010100107370001000001")));

        mockMvc.perform(get("/api/workplace-candidates").param("query", " 테헤란로 152 ").header("Authorization", token()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].address").value("서울특별시 강남구 테헤란로 152 (역삼동)"))
                .andExpect(jsonPath("$[0].buildingName").value("강남파이낸스센터"))
                .andExpect(jsonPath("$[0].bdMgtSn").value("1168010100107370000000001"))
                .andExpect(jsonPath("$[1].buildingName").doesNotExist())
                .andExpect(jsonPath("$[0].jibunAddress").value("서울특별시 강남구 역삼동 737"))
                .andExpect(jsonPath("$[1].jibunAddress").doesNotExist());
    }

    // 카카오가 도로명으로 못 찾는 승강장 주소도 지번은 찾는다 (12/10 군자역 실호출). 프론트가 지번으로 다시 찾는다
    @Test
    void returnsJibunAddressForStationPlatform() throws Exception {
        when(jusoClient.search("군자역")).thenReturn(List.of(new JusoClient.Juso(
                "서울특별시 광진구 군자역5호선승강장 1 (중곡동)", "서울특별시 광진구 중곡동 661", "",
                "1121510100106610000000001", null, null, null, null, null)));

        mockMvc.perform(get("/api/workplace-candidates").param("query", "군자역").header("Authorization", token()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].address").value("서울특별시 광진구 군자역5호선승강장 1 (중곡동)"))
                .andExpect(jsonPath("$[0].jibunAddress").value("서울특별시 광진구 중곡동 661"));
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
