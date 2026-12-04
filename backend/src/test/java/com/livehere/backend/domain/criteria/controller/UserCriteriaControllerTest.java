package com.livehere.backend.domain.criteria.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.livehere.backend.domain.auth.jwt.JwtProvider;
import com.livehere.backend.domain.criteria.repository.UserCriteriaRepository;
import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.domain.user.repository.UserRepository;
import com.livehere.backend.global.common.enums.Provider;
import jakarta.persistence.EntityManager;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestConstructor;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest(properties = "spring.docker.compose.enabled=false")
@AutoConfigureMockMvc
@TestConstructor(autowireMode = TestConstructor.AutowireMode.ALL)
@Transactional
class UserCriteriaControllerTest {

    private static final String PATH = "/api/me/criteria";
    private static final String REQUEST = """
            {
              "workplace": {"address": "테스트 도로 1", "buildingName": "테스트 건물", "bdMgtSn": "1111111111111111111111111"},
              "buildingType": "VILLA",
              "amenities": ["MART", "SUBWAY"],
              "preset": "CUSTOM",
              "weights": {"price": 40, "commute": 35, "amenity": 25}
            }
            """;

    private final MockMvc mockMvc;
    private final JwtProvider jwtProvider;
    private final UserRepository userRepository;
    private final UserCriteriaRepository criteriaRepository;
    private final EntityManager entityManager;
    private Long userId;
    private String token;

    UserCriteriaControllerTest(MockMvc mockMvc, JwtProvider jwtProvider, UserRepository userRepository,
            UserCriteriaRepository criteriaRepository, EntityManager entityManager) {
        this.mockMvc = mockMvc;
        this.jwtProvider = jwtProvider;
        this.userRepository = userRepository;
        this.criteriaRepository = criteriaRepository;
        this.entityManager = entityManager;
    }

    @BeforeEach
    void setUp() {
        User user = userRepository.save(User.builder().nickname("내기준")
                .provider(Provider.KAKAO).providerUserId("criteria-api-test").build());
        userId = user.getId();
        token = "Bearer " + jwtProvider.createAccessToken(userId);
    }

    @Test
    void missingCriteriaIsNotFound() throws Exception {
        mockMvc.perform(get(PATH).header("Authorization", token))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CRITERIA_NOT_FOUND"));
    }

    @Test
    void createsAndReadsCriteriaWithoutCoordinates() throws Exception {
        save(REQUEST);
        flushAndClear();
        mockMvc.perform(get(PATH).header("Authorization", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.workplace.address").value("테스트 도로 1"))
                .andExpect(jsonPath("$.workplace.buildingName").value("테스트 건물"))
                .andExpect(jsonPath("$.workplace.bdMgtSn").value("1".repeat(25)))
                .andExpect(jsonPath("$.workplace.lat").doesNotExist())
                .andExpect(jsonPath("$.workplace.lng").doesNotExist())
                .andExpect(jsonPath("$.buildingType").value("VILLA"))
                .andExpect(jsonPath("$.preset").value("CUSTOM"))
                .andExpect(jsonPath("$.amenities[0]").value("MART"))
                .andExpect(jsonPath("$.amenities[1]").value("SUBWAY"))
                .andExpect(jsonPath("$.weights.price").value(40));
        mockMvc.perform(get("/api/me").header("Authorization", token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.hasCriteria").value(true));
    }

    @Test
    void replacesAllFieldsAndReordersThenRemovesAmenities() throws Exception {
        save(REQUEST);
        flushAndClear();
        save(REQUEST.replace("테스트 도로 1", "다른 도로 2").replace("VILLA", "APARTMENT")
                .replace("\"테스트 건물\"", "null").replace("\"MART\", \"SUBWAY\"", "\"SUBWAY\", \"MART\""));
        flushAndClear();
        mockMvc.perform(get(PATH).header("Authorization", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.workplace.address").value("다른 도로 2"))
                .andExpect(jsonPath("$.workplace.buildingName").doesNotExist())
                .andExpect(jsonPath("$.buildingType").value("APARTMENT"))
                .andExpect(jsonPath("$.amenities[0]").value("SUBWAY"))
                .andExpect(jsonPath("$.amenities[1]").value("MART"));
        save(REQUEST.replace("[\"MART\", \"SUBWAY\"]", "[]")
                .replace("\"commute\": 35, \"amenity\": 25", "\"commute\": 60, \"amenity\": 0"));
        flushAndClear();
        mockMvc.perform(get(PATH).header("Authorization", token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.amenities").isEmpty());
        assertThat(criteriaRepository.findById(userId)).isPresent();
    }

    @Test
    void anotherUserHasIndependentCriteria() throws Exception {
        save(REQUEST);
        User other = userRepository.save(User.builder().nickname("다른사람")
                .provider(Provider.KAKAO).providerUserId("criteria-api-other").build());
        String otherToken = "Bearer " + jwtProvider.createAccessToken(other.getId());
        mockMvc.perform(get(PATH).header("Authorization", otherToken))
                .andExpect(status().isNotFound());
        // 본문에 다른 사용자 ID를 보내도 인증된 사용자의 기준만 저장한다.
        mockMvc.perform(put(PATH).header("Authorization", otherToken).contentType(MediaType.APPLICATION_JSON)
                        .content(REQUEST.replace("\"workplace\":", "\"userId\": " + userId + ", \"workplace\":")
                                .replace("테스트 도로 1", "다른 사용자 주소")))
                .andExpect(status().isNoContent());
        flushAndClear();
        mockMvc.perform(get(PATH).header("Authorization", token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.workplace.address").value("테스트 도로 1"));
        mockMvc.perform(get(PATH).header("Authorization", otherToken))
                .andExpect(status().isOk()).andExpect(jsonPath("$.workplace.address").value("다른 사용자 주소"));
    }

    @ParameterizedTest
    @MethodSource("invalidRequests")
    void rejectsInvalidInput(String request) throws Exception {
        mockMvc.perform(put(PATH).header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_INPUT"));
        assertThat(criteriaRepository.existsById(userId)).isFalse();
    }

    static Stream<String> invalidRequests() {
        return Stream.of(
                "{}",
                REQUEST.replace("테스트 도로 1", " "),
                REQUEST.replace("테스트 도로 1", "가".repeat(256)),
                REQUEST.replace("테스트 건물", "가".repeat(101)),
                REQUEST.replace("1".repeat(25), "123"),
                REQUEST.replace("1".repeat(25), "a".repeat(25)),
                REQUEST.replace("VILLA", "ANY"),
                REQUEST.replace("\"CUSTOM\"", "null"),
                REQUEST.replace("\"price\": 40", "\"price\": -5"),
                REQUEST.replace("\"price\": 40", "\"price\": 105"),
                REQUEST.replace("\"price\": 40", "\"price\": 41"),
                REQUEST.replace("\"price\": 40", "\"price\": 35"),
                REQUEST.replace("\"price\": 40", "\"price\": null"),
                REQUEST.replace("[\"MART\", \"SUBWAY\"]", "[\"MART\", \"MART\"]"),
                REQUEST.replace("[\"MART\", \"SUBWAY\"]", "[\"MART\", \"SUBWAY\", \"PARK\", \"GYM\"]"),
                REQUEST.replace("[\"MART\", \"SUBWAY\"]", "[null]"),
                REQUEST.replace("[\"MART\", \"SUBWAY\"]", "null"),
                REQUEST.replace("[\"MART\", \"SUBWAY\"]", "[]"),
                "{\"workplace\":{\"name\":\"기존 좌표 입력\",\"lat\":37.5,\"lng\":127.0}}");
    }

    @Test
    void noTokenIsUnauthorizedForBothEndpoints() throws Exception {
        mockMvc.perform(get(PATH)).andExpect(status().isUnauthorized());
        mockMvc.perform(put(PATH).contentType(MediaType.APPLICATION_JSON).content(REQUEST))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void deletedUserIsUnauthorizedForBothEndpoints() throws Exception {
        String deletedToken = "Bearer " + jwtProvider.createAccessToken(Long.MAX_VALUE);
        mockMvc.perform(get(PATH).header("Authorization", deletedToken))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mockMvc.perform(put(PATH).header("Authorization", deletedToken).contentType(MediaType.APPLICATION_JSON)
                        .content(REQUEST))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @ParameterizedTest
    @MethodSource("fieldErrorRequests")
    void complexValidationIncludesFieldName(String request, String field) throws Exception {
        mockMvc.perform(put(PATH).header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_INPUT"))
                .andExpect(jsonPath("$.errors[*].field", org.hamcrest.Matchers.hasItem(field)));
        assertThat(criteriaRepository.existsById(userId)).isFalse();
    }

    static Stream<org.junit.jupiter.params.provider.Arguments> fieldErrorRequests() {
        return Stream.of(
                org.junit.jupiter.params.provider.Arguments.of(
                        REQUEST.replace("\"price\": 40", "\"price\": 35"), "weights"),
                org.junit.jupiter.params.provider.Arguments.of(
                        REQUEST.replace("\"price\": 40", "\"price\": 41"), "weights.price"),
                org.junit.jupiter.params.provider.Arguments.of(
                        REQUEST.replace("\"commute\": 35", "\"commute\": 36"), "weights.commute"),
                org.junit.jupiter.params.provider.Arguments.of(
                        REQUEST.replace("\"amenity\": 25", "\"amenity\": 24"), "weights.amenity"),
                org.junit.jupiter.params.provider.Arguments.of(
                        REQUEST.replace("[\"MART\", \"SUBWAY\"]", "[\"MART\", \"MART\"]"), "amenities"),
                org.junit.jupiter.params.provider.Arguments.of(
                        REQUEST.replace("[\"MART\", \"SUBWAY\"]", "[]"), "weights.amenity"));
    }

    private void save(String request) throws Exception {
        mockMvc.perform(put(PATH).header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isNoContent()).andExpect(content().string(""));
    }

    private void flushAndClear() {
        entityManager.flush();
        entityManager.clear();
    }
}
