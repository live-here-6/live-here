package com.livehere.backend.domain.evaluation;

import com.livehere.backend.domain.amenity.dto.AmenityResponse;
import com.livehere.backend.domain.amenity.service.AmenityService;
import com.livehere.backend.domain.auth.jwt.JwtProvider;
import com.livehere.backend.domain.commute.service.Commute;
import com.livehere.backend.domain.commute.service.CommuteService;
import com.livehere.backend.domain.criteria.entity.UserCriteria;
import com.livehere.backend.domain.criteria.repository.UserCriteriaRepository;
import com.livehere.backend.domain.evaluation.repository.EvaluationRepository;
import com.livehere.backend.domain.rent.service.PriceEvaluation;
import com.livehere.backend.domain.rent.service.PriceEvaluationRequest;
import com.livehere.backend.domain.rent.service.PriceEvaluationService;
import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.domain.user.repository.UserRepository;
import com.livehere.backend.global.common.enums.*;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "spring.docker.compose.enabled=false")
@AutoConfigureMockMvc
@Transactional
class TotalEvaluationApiTest {
    private static final String REQUEST = """
            {"lat":37.5665,"lng":126.978,"buildingType":"OFFICETEL","deposit":1000,
             "monthlyRent":52,"exclusiveArea":24,"bdMgtSn":"1111111111111111111111111"}
            """;
    @Autowired private MockMvc mvc;
    @Autowired private JwtProvider jwt;
    @Autowired private UserRepository users;
    @Autowired private UserCriteriaRepository criteria;
    @Autowired private EvaluationRepository evaluations;
    @MockitoBean private PriceEvaluationService price;
    @MockitoBean private CommuteService commute;
    @MockitoBean private AmenityService amenity;
    private User user;
    private String token;

    @BeforeEach
    void setUp() {
        user = users.save(User.builder().nickname("평가").provider(Provider.KAKAO)
                .providerUserId("total-test").build());
        token = "Bearer " + jwt.createAccessToken(user.getId());
    }

    private void saveCriteria() {
        criteria.save(UserCriteria.builder().user(user).workplaceAddress("테스트 회사 주소")
                .workplaceBuildingManagementNo("2".repeat(25)).buildingType(BuildingType.VILLA)
                .preset(Preset.CUSTOM).weightPrice((short) 40).weightCommute((short) 35).weightAmenity((short) 25)
                .amenities(List.of(AmenityType.MART)).build());
    }

    private void scores(Integer p, Integer c, Integer a) {
        when(price.evaluate(any())).thenReturn(new PriceEvaluation(p, null, 55.0, null,
                0, 1000, BigDecimal.TEN, new BigDecimal("85"), List.of()));
        when(commute.evaluate(anyDouble(), anyDouble(), anyString())).thenReturn(new Commute(null, null, null, c));
        when(amenity.evaluate(anyDouble(), anyDouble(), anyList())).thenReturn(new AmenityResponse(a, null, null, null));
    }

    @Test
    void combinesUsingOwnCriteriaWithoutPersistingResult() throws Exception {
        saveCriteria();
        scores(56, 79, 83);
        long count = evaluations.count();
        mvc.perform(post("/api/evaluations").header("Authorization", token)
                .contentType(MediaType.APPLICATION_JSON).content(REQUEST))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalScore").value(70.8))
                .andExpect(jsonPath("$.displayScore").value(71)).andExpect(jsonPath("$.verdict").value("MAYBE"))
                .andExpect(jsonPath("$.weights.price").value(40))
                .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("no-store")));
        verify(price).evaluate(new PriceEvaluationRequest(37.5665, 126.978, "1".repeat(25),
                BuildingType.OFFICETEL, new BigDecimal("24"), null, 1000, 52));
        verify(commute).evaluate(37.5665, 126.978, "테스트 회사 주소");
        verify(amenity).evaluate(37.5665, 126.978, List.of(AmenityType.MART));
        assertThat(evaluations.count()).isEqualTo(count);
    }

    @ParameterizedTest
    @CsvSource(value = {"null,79,83,80.67,81,GOOD", "0,79,83,48.4,48,PASS",
            "56,null,83,66.38,66,MAYBE", "56,79,null,66.73,67,MAYBE"}, nullValues = "null")
    void missingScoresAreExcludedButZeroIsIncluded(Integer p, Integer c, Integer a,
            double total, int display, String verdict) throws Exception {
        saveCriteria();
        scores(p, c, a);
        mvc.perform(post("/api/evaluations").header("Authorization", token)
                .contentType(MediaType.APPLICATION_JSON).content(REQUEST))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalScore").value(total))
                .andExpect(jsonPath("$.displayScore").value(display)).andExpect(jsonPath("$.verdict").value(verdict));
    }

    @Test
    void allMissingReturnsUnratedNotZero() throws Exception {
        saveCriteria();
        scores(null, null, null);
        mvc.perform(post("/api/evaluations").header("Authorization", token)
                .contentType(MediaType.APPLICATION_JSON).content(REQUEST))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalScore").isEmpty())
                .andExpect(jsonPath("$.displayScore").isEmpty()).andExpect(jsonPath("$.verdict").isEmpty());
    }

    @Test
    void zeroWeightScoresCannotCreateVerdict() throws Exception {
        saveCriteria();
        var saved = criteria.findById(user.getId()).orElseThrow();
        saved.updateCriteria("테스트 회사 주소", null, "2".repeat(25), BuildingType.VILLA, Preset.CUSTOM,
                (short) 100, (short) 0, (short) 0, List.of(AmenityType.MART));
        scores(null, 100, 100);
        mvc.perform(post("/api/evaluations").header("Authorization", token)
                .contentType(MediaType.APPLICATION_JSON).content(REQUEST))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalScore").isEmpty());
    }

    @Test
    void otherUsersCriteriaCannotBeUsed() throws Exception {
        User other = users.save(User.builder().nickname("다른사용자").provider(Provider.KAKAO)
                .providerUserId("other-total-test").build());
        saveCriteria();
        mvc.perform(post("/api/evaluations").header("Authorization", "Bearer " + jwt.createAccessToken(other.getId()))
                .contentType(MediaType.APPLICATION_JSON).content(REQUEST))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("CRITERIA_NOT_FOUND"));
        verifyNoInteractions(price, commute, amenity);
    }

    @Test
    void anonymousIsRejectedBeforeExternalCalls() throws Exception {
        mvc.perform(post("/api/evaluations").contentType(MediaType.APPLICATION_JSON).content(REQUEST))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        verifyNoInteractions(price, commute, amenity);
    }

    @Test
    void providerFailureIsNotConvertedToMissingScore() throws Exception {
        saveCriteria();
        scores(56, 79, 83);
        when(commute.evaluate(anyDouble(), anyDouble(), anyString()))
                .thenThrow(new IllegalStateException("provider-secret-payload"));
        mvc.perform(post("/api/evaluations").header("Authorization", token)
                .contentType(MediaType.APPLICATION_JSON).content(REQUEST))
                .andExpect(status().isInternalServerError()).andExpect(jsonPath("$.code").value("INTERNAL_ERROR"))
                .andExpect(jsonPath("$.totalScore").doesNotExist())
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("secret"))));
    }

    @ParameterizedTest
    @CsvSource({"lat,91", "lng,-181", "lat,null", "deposit,-1", "deposit,null",
            "monthlyRent,-1", "exclusiveArea,9.99", "exclusiveArea,85.01", "exclusiveArea,null"})
    void invalidInputContainsFieldAndDoesNotCallProvider(String field, String value) throws Exception {
        String original = switch (field) {
            case "lat" -> "37.5665";
            case "lng" -> "126.978";
            case "deposit" -> "1000";
            case "monthlyRent" -> "52";
            default -> "24";
        };
        String request = REQUEST.replace("\"" + field + "\":" + original, "\"" + field + "\":" + value);
        mvc.perform(post("/api/evaluations").header("Authorization", token)
                .contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_INPUT"))
                .andExpect(jsonPath("$.errors[*].field").value(org.hamcrest.Matchers.hasItem(field)));
        verifyNoInteractions(price, commute, amenity);
    }

    @Test
    void zeroDepositAndZeroRentAreRejected() throws Exception {
        String request = REQUEST.replace("\"deposit\":1000", "\"deposit\":0")
                .replace("\"monthlyRent\":52", "\"monthlyRent\":0");
        mvc.perform(post("/api/evaluations").header("Authorization", token)
                .contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_INPUT"));
        verifyNoInteractions(price, commute, amenity);
    }

    @Test
    void bothAreaInputsAreRejected() throws Exception {
        String request = REQUEST.replace("\"exclusiveArea\":24", "\"exclusiveArea\":24,\"areaBand\":\"SMALL\"");
        mvc.perform(post("/api/evaluations").header("Authorization", token)
                .contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors[*].field").value(org.hamcrest.Matchers.hasItems("exclusiveArea", "areaBand")));
        verifyNoInteractions(price, commute, amenity);
    }

    @Test
    void areaBandAlternativeIsPassedToPriceService() throws Exception {
        saveCriteria();
        scores(56, 79, 83);
        mvc.perform(post("/api/evaluations").header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                .content(REQUEST.replace("\"exclusiveArea\":24", "\"areaBand\":\"MEDIUM\"")))
                .andExpect(status().isOk());
        verify(price).evaluate(argThat(r -> r.exclusiveArea() == null && r.areaBand() == AreaBand.MEDIUM));
    }
}
