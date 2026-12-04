package com.livehere.backend.domain.evaluation;

import com.livehere.backend.domain.address.client.KakaoGeoClient;
import com.livehere.backend.domain.amenity.dto.AmenityResponse;
import com.livehere.backend.domain.amenity.service.AmenityService;
import com.livehere.backend.domain.auth.jwt.JwtProvider;
import com.livehere.backend.domain.commute.service.Commute;
import com.livehere.backend.domain.commute.service.CommuteService;
import com.livehere.backend.domain.criteria.entity.UserCriteria;
import com.livehere.backend.domain.criteria.repository.UserCriteriaRepository;
import com.livehere.backend.domain.evaluation.entity.Evaluation;
import com.livehere.backend.domain.evaluation.repository.EvaluationRepository;
import com.livehere.backend.domain.rent.service.RentComparison;
import com.livehere.backend.domain.rent.service.RentComparisonService;
import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.domain.user.repository.UserRepository;
import com.livehere.backend.global.common.enums.*;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.ResourceAccessException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "spring.docker.compose.enabled=false")
@AutoConfigureMockMvc
@Transactional
class SavedEvaluationRecheckApiTest {
    private static final String HOME = "저장한 집 도로명 주소";
    private static final String WORK = "저장 당시 회사 도로명 주소";
    private static final String BUILDING = "9".repeat(25);
    // 합성 좌표. 카카오와 내비DB 값이 달라야 공급자 혼용을 탐지할 수 있다.
    private static final double KAKAO_LAT = 37.1;
    private static final double KAKAO_LNG = 127.1;
    private static final double NAVI_LAT = 37.9;
    private static final double NAVI_LNG = 127.9;
    @Autowired private MockMvc mvc;
    @Autowired private JwtProvider jwt;
    @Autowired private UserRepository users;
    @Autowired private UserCriteriaRepository criteria;
    @Autowired private EvaluationRepository evaluations;
    @Autowired private EntityManager em;
    @Autowired private JdbcTemplate jdbc;
    @MockitoBean private KakaoGeoClient geo;
    @MockitoBean private CommuteService commute;
    @MockitoBean private AmenityService amenity;
    @MockitoBean private RentComparisonService comparison;
    private User user;
    private Evaluation saved;
    private String token;

    @BeforeEach
    void setup() {
        user = users.save(User.builder().nickname("재평가").provider(Provider.KAKAO)
                .providerUserId("recheck-" + UUID.randomUUID()).build());
        token = "Bearer " + jwt.createAccessToken(user.getId());
        // 현재 내 기준은 저장 사본과 다르게 만들어 잘못된 기준 사용을 탐지한다.
        criteria.save(UserCriteria.builder().user(user).workplaceAddress("변경된 회사")
                .workplaceBuildingManagementNo("2".repeat(25)).buildingType(BuildingType.VILLA)
                .preset(Preset.CUSTOM).weightPrice((short)100).weightCommute((short)0)
                .weightAmenity((short)0).amenities(List.of()).build());
        saved = evaluations.save(Evaluation.builder().user(user).address(HOME)
                .buildingManagementNo(BUILDING).buildingType(BuildingType.OFFICETEL)
                .deposit(1000).monthlyRent(50).exclusiveArea(new BigDecimal("24"))
                .workplaceAddress(WORK).workplaceBuildingManagementNo("3".repeat(25))
                .preset(Preset.CUSTOM).weightPrice((short)20).weightCommute((short)50)
                .weightAmenity((short)30).amenities(List.of(AmenityType.MART)).build());
        jdbc.update("INSERT INTO building_centers (bd_mgt_sn, lat, lng, source_ym, created_at) VALUES (?, ?, ?, '202610', CURRENT_TIMESTAMP)",
                BUILDING, NAVI_LAT, NAVI_LNG);
        when(geo.addressToCoord(HOME)).thenReturn(Optional.of(new KakaoGeoClient.LatLng(KAKAO_LAT, KAKAO_LNG)));
        when(comparison.compare(anyDouble(), anyDouble(), any(), any(), any(), any()))
                .thenReturn(new RentComparison(500, BigDecimal.TEN, new BigDecimal("85"), List.of(), null));
        when(commute.evaluate(anyDouble(), anyDouble(), anyString())).thenReturn(new Commute(40, 5, 1, 79));
        when(amenity.evaluate(anyDouble(), anyDouble(), anyList())).thenReturn(new AmenityResponse(83, 1, 1, List.of()));
        em.flush();
    }

    private String url() {
        return "/api/me/evaluations/" + saved.getPublicId() + "/reevaluate";
    }

    private List<String> databaseSnapshot() {
        em.flush();
        // 모든 public 테이블의 행 내용을 비교한다. 테스트 트랜잭션 밖에 데이터를 남기지 않는다.
        return jdbc.queryForList("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename", String.class)
                .stream().flatMap(table -> jdbc.queryForList(
                        "SELECT row_to_json(t)::text FROM public.\"" + table.replace("\"", "\"\"")
                                + "\" t ORDER BY row_to_json(t)::text", String.class)
                        .stream().map(row -> table + ":" + row)).toList();
    }

    @Test
    void usesSavedCriteriaAndKeepsNaviCoordinatesInsidePriceOnlyWithoutWrites() throws Exception {
        var before = databaseSnapshot();
        mvc.perform(post(url()).header("Authorization", token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalScore").value(80.5))
                .andExpect(jsonPath("$.displayScore").value(81)).andExpect(jsonPath("$.verdict").value("GOOD"))
                .andExpect(jsonPath("$.weights.price").value(20))
                .andExpect(jsonPath("$.weights.commute").value(50))
                .andExpect(jsonPath("$.weights.amenity").value(30))
                .andExpect(jsonPath("$.price.priceScore").isEmpty())
                .andExpect(jsonPath("$..lat").isEmpty())
                .andExpect(jsonPath("$..lng").isEmpty())
                .andExpect(header().string("Cache-Control", containsString("no-store")));
        verify(geo).addressToCoord(HOME);
        verify(comparison).compare(eq(NAVI_LAT), eq(NAVI_LNG), eq(BuildingType.OFFICETEL),
                argThat(area -> area.compareTo(new BigDecimal("24")) == 0), isNull(), any());
        verify(commute).evaluate(KAKAO_LAT, KAKAO_LNG, WORK);
        verify(amenity).evaluate(KAKAO_LAT, KAKAO_LNG, List.of(AmenityType.MART));
        verifyNoMoreInteractions(geo, commute, amenity);
        assertThat(databaseSnapshot()).isEqualTo(before);
    }

    @Test
    void missingCurrentCriteriaDoesNotPreventUsingSavedSnapshot() throws Exception {
        criteria.deleteById(user.getId());
        mvc.perform(post(url()).header("Authorization", token)).andExpect(status().isOk());
        verify(commute).evaluate(KAKAO_LAT, KAKAO_LNG, WORK);
    }

    @Test
    void priceFallsBackToKakaoOnlyWhenNaviBuildingIsMissing() throws Exception {
        jdbc.update("DELETE FROM building_centers WHERE bd_mgt_sn = ?", BUILDING);
        mvc.perform(post(url()).header("Authorization", token)).andExpect(status().isOk());
        verify(comparison).compare(eq(KAKAO_LAT), eq(KAKAO_LNG), any(), any(), any(), any());
        verify(commute).evaluate(KAKAO_LAT, KAKAO_LNG, WORK);
    }

    @Test
    void missingKakaoCoordinatesRequestsAddressSearchAndKeepsRecord() throws Exception {
        var before = databaseSnapshot();
        when(geo.addressToCoord(HOME)).thenReturn(Optional.empty());
        mvc.perform(post(url()).header("Authorization", token))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("REEVALUATION_ADDRESS_NOT_FOUND"))
                .andExpect(jsonPath("$.message").value("집 주소의 위치를 찾을 수 없어요. 주소를 다시 검색해 주세요."))
                .andExpect(jsonPath("$.errors").doesNotExist());
        verifyNoInteractions(comparison, commute, amenity);
        mvc.perform(get("/api/me/evaluations/" + saved.getPublicId()).header("Authorization", token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.house.address").value(HOME));
        assertThat(databaseSnapshot()).isEqualTo(before);
    }

    @Test
    void houseGeocodingRateLimitReturnsRetryErrorWithoutLeakingProviderBody() throws Exception {
        var before = databaseSnapshot();
        when(geo.addressToCoord(HOME)).thenThrow(new HttpClientErrorException(HttpStatus.TOO_MANY_REQUESTS, "provider-secret"));
        mvc.perform(post(url()).header("Authorization", token))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("REEVALUATION_UNAVAILABLE"))
                .andExpect(jsonPath("$.message").value("집 위치 조회가 일시적으로 제한됐어요. 잠시 후 다시 시도해 주세요."))
                .andExpect(jsonPath("$.errors").doesNotExist())
                .andExpect(content().string(not(containsString("provider-secret"))));
        verifyNoInteractions(comparison, commute, amenity);
        assertThat(databaseSnapshot()).isEqualTo(before);
        doReturn(Optional.of(new KakaoGeoClient.LatLng(KAKAO_LAT, KAKAO_LNG))).when(geo).addressToCoord(HOME);
        mvc.perform(post(url()).header("Authorization", token)).andExpect(status().isOk());
        assertThat(databaseSnapshot()).isEqualTo(before);

    }

    @ParameterizedTest
    @ValueSource(strings = {"timeout", "malformed"})
    void upstreamFailurePreservesInputsAndDoesNotReturnPartialSuccess(String failure) throws Exception {
        var before = databaseSnapshot();
        when(geo.addressToCoord(HOME)).thenThrow(failure.equals("timeout")
                ? new ResourceAccessException("provider-secret") : new IllegalStateException("provider-secret"));
        mvc.perform(post(url()).header("Authorization", token))
                .andExpect(status().isInternalServerError()).andExpect(jsonPath("$.code").value("INTERNAL_ERROR"))
                .andExpect(content().string(not(containsString("provider-secret"))));
        verifyNoInteractions(comparison, commute, amenity);
        assertThat(databaseSnapshot()).isEqualTo(before);
    }

    @Test
    void invalidProviderCoordinatesCannotReachEvaluationClients() throws Exception {
        when(geo.addressToCoord(HOME)).thenReturn(Optional.of(new KakaoGeoClient.LatLng(Double.NaN, 127)));
        mvc.perform(post(url()).header("Authorization", token)).andExpect(status().isInternalServerError());
        verifyNoInteractions(comparison, commute, amenity);
    }

    @Test
    void downstreamFailurePreservesInputs() throws Exception {
        var before = databaseSnapshot();
        when(commute.evaluate(anyDouble(), anyDouble(), anyString())).thenThrow(new IllegalStateException("provider-secret"));
        mvc.perform(post(url()).header("Authorization", token))
                .andExpect(status().isInternalServerError()).andExpect(jsonPath("$.totalScore").doesNotExist());
        assertThat(databaseSnapshot()).isEqualTo(before);
    }

    @Test
    void allUnavailableScoresStayNull() throws Exception {
        when(commute.evaluate(anyDouble(), anyDouble(), anyString())).thenReturn(new Commute(null, null, null, null));
        when(amenity.evaluate(anyDouble(), anyDouble(), anyList())).thenReturn(new AmenityResponse(null, null, null, null));
        mvc.perform(post(url()).header("Authorization", token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalScore").isEmpty())
                .andExpect(jsonPath("$.verdict").isEmpty());
    }

    @Test
    void otherUserMissingRecordMalformedUuidAndAnonymousNeverCallProvider() throws Exception {
        var other = users.save(User.builder().nickname("다른").provider(Provider.GOOGLE)
                .providerUserId("other-" + UUID.randomUUID()).build());
        mvc.perform(post(url()).header("Authorization", "Bearer " + jwt.createAccessToken(other.getId())))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("EVALUATION_NOT_FOUND"));
        mvc.perform(post("/api/me/evaluations/" + UUID.randomUUID() + "/reevaluate").header("Authorization", token))
                .andExpect(status().isNotFound());
        mvc.perform(post("/api/me/evaluations/not-uuid/reevaluate").header("Authorization", token))
                .andExpect(status().isBadRequest());
        mvc.perform(post(url())).andExpect(status().isUnauthorized());
        verifyNoInteractions(geo, comparison, commute, amenity);
    }
}
