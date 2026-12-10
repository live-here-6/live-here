package com.livehere.backend.domain.evaluation;

import com.livehere.backend.domain.auth.jwt.JwtProvider;
import com.livehere.backend.domain.criteria.dto.CriteriaRequest;
import com.livehere.backend.domain.criteria.entity.UserCriteria;
import com.livehere.backend.domain.criteria.repository.UserCriteriaRepository;
import com.livehere.backend.domain.evaluation.dto.SavedEvaluationRequest;
import com.livehere.backend.domain.evaluation.repository.EvaluationRepository;
import com.livehere.backend.domain.evaluation.service.SavedEvaluationService;
import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.domain.user.repository.UserRepository;
import com.livehere.backend.global.common.enums.*;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "spring.docker.compose.enabled=false")
@AutoConfigureMockMvc
@Transactional
class SavedEvaluationApiTest {
    @Test
    void nicknameCanBeUpdatedAndClearedWithoutDeletingHouse() throws Exception {
        var saved = service.save(user.getId(), request(1000));
        mvc.perform(patch("/api/me/evaluations/" + saved.id() + "/nickname")
                        .header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nickname\":\"  햇살집  \"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.nickname").value("햇살집"));
        em.flush();
        em.clear();
        mvc.perform(get("/api/me/evaluations").header("Authorization", token))
                .andExpect(jsonPath("$.items[0].nickname").value("햇살집"));
        mvc.perform(patch("/api/me/evaluations/" + saved.id() + "/nickname")
                        .header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nickname\":null}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.nickname").isEmpty());
        assertThat(repository.countByUserId(user.getId())).isEqualTo(1);
        assertThat(service.get(user.getId(), saved.id()).house()).isEqualTo(saved.house());
    }

    @Test
    void nicknameRejectsTooLongInputAndOtherUsersRecord() throws Exception {
        var saved = service.save(user.getId(), request(1000));
        mvc.perform(patch("/api/me/evaluations/" + saved.id() + "/nickname")
                        .header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nickname\":\"" + "가".repeat(21) + "\"}"))
                .andExpect(status().isBadRequest());
        var other = users.save(User.builder().nickname("다른 사용자").provider(Provider.KAKAO)
                .providerUserId("nickname-" + UUID.randomUUID()).build());
        mvc.perform(patch("/api/me/evaluations/" + saved.id() + "/nickname")
                        .header("Authorization", "Bearer " + jwt.createAccessToken(other.getId()))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"nickname\":\"변경\"}"))
                .andExpect(status().isNotFound());
        assertThat(service.get(user.getId(), saved.id()).nickname()).isNull();
    }

    @Test
    void sameHouseNicknamesChangeTogetherOrNotAtAll() throws Exception {
        var first = service.save(user.getId(), request(1000));
        var second = service.save(user.getId(), request(2000));
        mvc.perform(patch("/api/me/evaluations/nickname")
                        .header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"ids\":[\"" + first.id() + "\",\"" + second.id() + "\"],\"nickname\":\"  역 앞 집  \"}"))
                .andExpect(status().isNoContent());
        em.flush();
        em.clear();
        assertThat(service.get(user.getId(), first.id()).nickname()).isEqualTo("역 앞 집");
        assertThat(service.get(user.getId(), second.id()).nickname()).isEqualTo("역 앞 집");

        // 남의 기록이나 없는 ID가 하나라도 섞이면 아무것도 바꾸지 않는다
        var other = users.save(User.builder().nickname("다른 사용자").provider(Provider.KAKAO)
                .providerUserId("nicknames-" + UUID.randomUUID()).build());
        mvc.perform(patch("/api/me/evaluations/nickname")
                        .header("Authorization", "Bearer " + jwt.createAccessToken(other.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"ids\":[\"" + first.id() + "\"],\"nickname\":\"바뀜\"}"))
                .andExpect(status().isNotFound());
        mvc.perform(patch("/api/me/evaluations/nickname")
                        .header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"ids\":[\"" + first.id() + "\",\"" + UUID.randomUUID() + "\"],\"nickname\":\"바뀜\"}"))
                .andExpect(status().isNotFound());
        em.flush();
        em.clear();
        assertThat(service.get(user.getId(), first.id()).nickname()).isEqualTo("역 앞 집");

        // 중복 ID, 빈 목록, 21자는 400
        mvc.perform(patch("/api/me/evaluations/nickname")
                        .header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"ids\":[\"" + first.id() + "\",\"" + first.id() + "\"],\"nickname\":\"바뀜\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(patch("/api/me/evaluations/nickname")
                        .header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"ids\":[],\"nickname\":\"바뀜\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(patch("/api/me/evaluations/nickname")
                        .header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"ids\":[\"" + first.id() + "\"],\"nickname\":\"" + "가".repeat(21) + "\"}"))
                .andExpect(status().isBadRequest());

        // 공백은 별명 삭제
        mvc.perform(patch("/api/me/evaluations/nickname")
                        .header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"ids\":[\"" + first.id() + "\",\"" + second.id() + "\"],\"nickname\":\"  \"}"))
                .andExpect(status().isNoContent());
        em.flush();
        em.clear();
        assertThat(service.get(user.getId(), first.id()).nickname()).isNull();
        assertThat(service.get(user.getId(), second.id()).nickname()).isNull();
    }

    private static final String BODY = """
            {"address":"집 도로 1","bdMgtSn":"1111111111111111111111111","buildingType":"VILLA",
             "deposit":1000,"monthlyRent":50,"exclusiveArea":24,"appliedWeights":{"price":40,"commute":35,"amenity":25},"appliedPreset":"CUSTOM"}
            """;
    @Autowired private MockMvc mvc;
    @Autowired private JwtProvider jwt;
    @Autowired private UserRepository users;
    @Autowired private UserCriteriaRepository criteria;
    @Autowired private EvaluationRepository repository;
    @Autowired private SavedEvaluationService service;
    @Autowired private EntityManager em;
    private User user;
    private String token;

    @BeforeEach
    void setup() {
        user = users.save(User.builder().nickname("저장").provider(Provider.KAKAO)
                .providerUserId("saved-" + UUID.randomUUID()).build());
        token = "Bearer " + jwt.createAccessToken(user.getId());
        criteria.save(UserCriteria.builder().user(user).workplaceAddress("회사 도로 2")
                .workplaceBuildingManagementNo("2".repeat(25)).buildingType(BuildingType.VILLA)
                .preset(Preset.CUSTOM).weightPrice((short)40).weightCommute((short)35).weightAmenity((short)25)
                .amenities(List.of(AmenityType.MART)).build());
    }

    static SavedEvaluationRequest request(int deposit) {
        return new SavedEvaluationRequest("집 도로 1", null, "1".repeat(25), BuildingType.VILLA,
                deposit, 50, new BigDecimal("24"), new CriteriaRequest.Weights((short)40, (short)35, (short)25), Preset.CUSTOM);
    }

    @Test
    void saveReturnsPublicIdLocationAndOnlyInputs() throws Exception {
        mvc.perform(post("/api/me/evaluations").header("Authorization", token)
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", startsWith("/api/me/evaluations/")))
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(jsonPath("$.id").isString())
                .andExpect(jsonPath("$.createdAt").exists())
                .andExpect(jsonPath("$.house.bdMgtSn").value("1".repeat(25)))
                .andExpect(jsonPath("$.criteria.weights.price").value(40))
                .andExpect(jsonPath("$..lat").isEmpty())
                .andExpect(jsonPath("$..totalScore").isEmpty());
        assertThat(repository.countByUserId(user.getId())).isEqualTo(1);
    }

    @Test
    void snapshotSurvivesCriteriaChangeAndDetailDoesNotRecalculate() throws Exception {
        var saved = service.save(user.getId(), request(1000));
        criteria.findById(user.getId()).orElseThrow().updateCriteria("새 회사", null, "3".repeat(25),
                BuildingType.VILLA, Preset.CUSTOM, (short)50, (short)50, (short)0, List.of());
        em.flush();
        em.clear();
        mvc.perform(get("/api/me/evaluations/" + saved.id()).header("Authorization", token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.criteria.workplace.address").value("회사 도로 2"))
                .andExpect(jsonPath("$.criteria.weights.price").value(40))
                .andExpect(jsonPath("$.criteria.amenities[0]").value("MART"));
    }

    @Test
    void duplicateNormalizesHouseWhitespaceAndAreaScale() throws Exception {
        service.save(user.getId(), request(1000));
        mvc.perform(post("/api/me/evaluations").header("Authorization", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(BODY.replace("집 도로 1", "  집 도로 1  ").replace(":24", ":24.00")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EVALUATION_ALREADY_EXISTS"));
        assertThat(repository.countByUserId(user.getId())).isEqualTo(1);
    }

    @Test
    void changedPriceIsNotDuplicateAndListingIsOwnedAndPaged() throws Exception {
        service.save(user.getId(), request(1000));
        var second = service.save(user.getId(), request(1001));
        mvc.perform(get("/api/me/evaluations?page=0&size=1").header("Authorization", token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.totalPages").value(2)).andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].id").value(second.id().toString()))
                .andExpect(jsonPath("$.items[0].criteria.preset").value("CUSTOM"))
                .andExpect(jsonPath("$.items[0].criteria.weights.price").value(40))
                .andExpect(jsonPath("$.items[0].criteria.workplace.address").value("회사 도로 2"));
    }

    @Test
    void otherUserCannotReadDeleteOrListSavedHouse() throws Exception {
        var saved = service.save(user.getId(), request(1000));
        User other = users.save(User.builder().nickname("다른").provider(Provider.GOOGLE)
                .providerUserId("other-" + UUID.randomUUID()).build());
        String otherToken = "Bearer " + jwt.createAccessToken(other.getId());
        mvc.perform(get("/api/me/evaluations/" + saved.id()).header("Authorization", otherToken))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("EVALUATION_NOT_FOUND"));
        mvc.perform(delete("/api/me/evaluations/" + saved.id()).header("Authorization", otherToken))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/me/evaluations").header("Authorization", otherToken))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(0));
        assertThat(repository.countByUserId(user.getId())).isEqualTo(1);
    }

    @Test
    void bulkDeleteIsAllOrNothingAndSingleDeleteRemovesAmenities() throws Exception {
        var saved = service.save(user.getId(), request(1000));
        mvc.perform(delete("/api/me/evaluations").param("ids", saved.id() + "," + UUID.randomUUID())
                        .header("Authorization", token))
                .andExpect(status().isNotFound());
        assertThat(repository.findByPublicIdAndUserId(saved.id(), user.getId())).isPresent();
        mvc.perform(delete("/api/me/evaluations/" + saved.id()).header("Authorization", token))
                .andExpect(status().isNoContent());
        em.flush();
        assertThat(repository.countByUserId(user.getId())).isZero();
    }

    @Test
    void selectedDeleteAndEmptyOrRepeatedIds() throws Exception {
        var a = service.save(user.getId(), request(1000));
        var b = service.save(user.getId(), request(1001));
        mvc.perform(delete("/api/me/evaluations").param("ids", a.id() + "," + a.id()).header("Authorization", token))
                .andExpect(status().isBadRequest());
        mvc.perform(delete("/api/me/evaluations").param("ids", "").header("Authorization", token))
                .andExpect(status().isBadRequest());
        mvc.perform(delete("/api/me/evaluations").param("ids", a.id() + "," + b.id()).header("Authorization", token))
                .andExpect(status().isNoContent());
        assertThat(repository.countByUserId(user.getId())).isZero();
    }

    @ParameterizedTest
    @ValueSource(strings = {"{}", "{\"address\":\"\"}",
            "{\"address\":\"집\",\"bdMgtSn\":\"1\",\"buildingType\":\"VILLA\",\"deposit\":-1,\"monthlyRent\":50}",
            "{\"address\":\"집\",\"bdMgtSn\":\"1111111111111111111111111\",\"buildingType\":\"VILLA\",\"deposit\":1,\"monthlyRent\":50,\"exclusiveArea\":24.001}",
            "{\"address\":\"집\",\"bdMgtSn\":\"1111111111111111111111111\",\"buildingType\":\"VILLA\",\"deposit\":1,\"monthlyRent\":50}"})
    void invalidInputHasFieldsAndDoesNotWrite(String body) throws Exception {
        mvc.perform(post("/api/me/evaluations").header("Authorization", token)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_INPUT"))
                .andExpect(jsonPath("$.errors").isNotEmpty());
        assertThat(repository.countByUserId(user.getId())).isZero();
    }

    @Test
    void missingCriteriaAndAnonymousAreRejected() throws Exception {
        criteria.deleteById(user.getId());
        mvc.perform(post("/api/me/evaluations").header("Authorization", token)
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("CRITERIA_NOT_FOUND"));
        mvc.perform(post("/api/me/evaluations").contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isUnauthorized());
    }

    @ParameterizedTest
    @ValueSource(strings = {"page=-1", "size=0", "size=101"})
    void invalidPagination(String query) throws Exception {
        mvc.perform(get("/api/me/evaluations?" + query).header("Authorization", token))
                .andExpect(status().isBadRequest());
    }

    @Test
    void savesAppliedWeightsWithoutChangingMyCriteriaAndKeepsThemAfterCriteriaUpdate() throws Exception {
        String changed = BODY.replace("\"price\":40,\"commute\":35,\"amenity\":25",
                "\"price\":20,\"commute\":50,\"amenity\":30");
        var response = mvc.perform(post("/api/me/evaluations").header("Authorization", token)
                        .contentType(MediaType.APPLICATION_JSON).content(changed))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.criteria.weights.price").value(20))
                .andExpect(jsonPath("$.criteria.weights.commute").value(50))
                .andExpect(jsonPath("$.criteria.weights.amenity").value(30))
                .andExpect(jsonPath("$.criteria.preset").value("CUSTOM")).andReturn();
        String location = response.getResponse().getHeader("Location");
        em.flush();
        em.clear();
        var mine = criteria.findById(user.getId()).orElseThrow();
        assertThat(mine.getWeightPrice()).isEqualTo((short)40);
        assertThat(mine.getWeightCommute()).isEqualTo((short)35);
        assertThat(mine.getWeightAmenity()).isEqualTo((short)25);
        mine.updateCriteria("새 회사", null, "3".repeat(25), BuildingType.VILLA, Preset.CUSTOM,
                (short)50, (short)50, (short)0, List.of());
        em.flush();
        em.clear();
        mvc.perform(get(location).header("Authorization", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.criteria.weights.price").value(20))
                .andExpect(jsonPath("$.criteria.workplace.address").value("회사 도로 2"));
    }

    @Test
    void sameHouseDifferentAppliedWeightsIsDifferentRecord() throws Exception {
        service.save(user.getId(), request(1000));
        mvc.perform(post("/api/me/evaluations").header("Authorization", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(BODY.replace("\"price\":40,\"commute\":35,\"amenity\":25",
                                "\"price\":20,\"commute\":50,\"amenity\":30")))
                .andExpect(status().isCreated());
        assertThat(repository.countByUserId(user.getId())).isEqualTo(2);
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{\"price\":20,\"commute\":50,\"amenity\":25}",
            "{\"price\":21,\"commute\":49,\"amenity\":30}",
            "{\"price\":-5,\"commute\":75,\"amenity\":30}",
            "{\"price\":105,\"commute\":0,\"amenity\":-5}",
            "{\"price\":null,\"commute\":50,\"amenity\":50}",
            "null"})
    void invalidAppliedWeightsHaveFieldErrorsAndDoNotPersist(String weights) throws Exception {
        mvc.perform(post("/api/me/evaluations").header("Authorization", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(BODY.replace("{\"price\":40,\"commute\":35,\"amenity\":25}", weights)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_INPUT"))
                .andExpect(jsonPath("$.errors[*].field", hasItem(startsWith("appliedWeights"))));
        assertThat(repository.countByUserId(user.getId())).isZero();
    }

    @Test
    void missingAppliedPresetOrWeightsIsNotSilentlyReplacedWithMyCriteria() throws Exception {
        for (String body : List.of(BODY.replace(",\"appliedPreset\":\"CUSTOM\"", ""),
                BODY.replace(",\"appliedWeights\":{\"price\":40,\"commute\":35,\"amenity\":25}", ""))) {
            mvc.perform(post("/api/me/evaluations").header("Authorization", token)
                            .contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isBadRequest());
        }
        assertThat(repository.countByUserId(user.getId())).isZero();
    }

    @Test
    void noAmenitiesRejectsPositiveAppliedAmenityWeight() throws Exception {
        criteria.findById(user.getId()).orElseThrow().updateCriteria("회사", null, "2".repeat(25),
                BuildingType.VILLA, Preset.CUSTOM, (short)50, (short)50, (short)0, List.of());
        mvc.perform(post("/api/me/evaluations").header("Authorization", token)
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_INPUT"))
                .andExpect(jsonPath("$.errors[0].field").value("appliedWeights.amenity"))
                .andExpect(jsonPath("$.errors[0].reason").value("시설 미선택 시 생활 비중은 0이어야 합니다."));
        assertThat(repository.countByUserId(user.getId())).isZero();
    }
    @Test
    void noAmenitiesAllowsZeroAppliedAmenityWeight() throws Exception {
        criteria.findById(user.getId()).orElseThrow().updateCriteria("회사", null, "2".repeat(25),
                BuildingType.VILLA, Preset.CUSTOM, (short)50, (short)50, (short)0, List.of());
        mvc.perform(post("/api/me/evaluations").header("Authorization", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(BODY.replace("\"price\":40,\"commute\":35,\"amenity\":25",
                                "\"price\":50,\"commute\":50,\"amenity\":0")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.criteria.weights.amenity").value(0))
                .andExpect(jsonPath("$.criteria.amenities").isEmpty());
        assertThat(repository.countByUserId(user.getId())).isEqualTo(1);
    }
}
