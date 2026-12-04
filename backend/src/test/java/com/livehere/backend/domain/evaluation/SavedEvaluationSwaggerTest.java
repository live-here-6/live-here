package com.livehere.backend.domain.evaluation;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"spring.profiles.active=local", "spring.docker.compose.enabled=false"})
@AutoConfigureMockMvc
class SavedEvaluationSwaggerTest {
    @Autowired private MockMvc mvc;

    @Test
    void generatedContractHasAuthResponsesAndNoScoresInSavedModel() throws Exception {
        mvc.perform(get("/v3/api-docs")).andExpect(status().isOk())
                .andExpect(jsonPath("$.paths['/api/me/evaluations'].post.responses['201']").exists())
                .andExpect(jsonPath("$.paths['/api/me/evaluations'].post.security[0].bearerAuth").isArray())
                .andExpect(jsonPath("$.paths['/api/me/evaluations'].post.responses['409']").exists())
                .andExpect(jsonPath("$.paths['/api/me/evaluations/{id}'].delete.responses['204']").exists())
                .andExpect(jsonPath("$.components.schemas.SavedEvaluationRequest.properties.bdMgtSn").exists())
                .andExpect(jsonPath("$.components.schemas.SavedEvaluationRequest.required", org.hamcrest.Matchers.hasItems("appliedWeights", "appliedPreset")))
                .andExpect(jsonPath("$.components.schemas.SavedEvaluationRequest.properties.appliedWeights").exists())
                .andExpect(jsonPath("$.components.schemas.SavedEvaluationRequest.properties.appliedPreset").exists())
                .andExpect(jsonPath("$.components.schemas.SavedEvaluationRequest.properties.lat").doesNotExist())
                .andExpect(jsonPath("$.components.schemas.SavedEvaluationResponse.properties.totalScore").doesNotExist());
    }

    @Test
    void recheckContractUsesStoredIdAndSameTotalResponse() throws Exception {
        mvc.perform(get("/v3/api-docs")).andExpect(status().isOk())
                .andExpect(jsonPath("$.paths['/api/me/evaluations/{id}/reevaluate'].post.security[0].bearerAuth").isArray())
                .andExpect(jsonPath("$.paths['/api/me/evaluations/{id}/reevaluate'].post.requestBody").doesNotExist())
                .andExpect(jsonPath("$.paths['/api/me/evaluations/{id}/reevaluate'].post.responses['200'].content['application/json'].schema['$ref']")
                        .value("#/components/schemas/TotalEvaluationResponse"))
                .andExpect(jsonPath("$.paths['/api/me/evaluations/{id}/reevaluate'].post.responses['422'].description",
                        org.hamcrest.Matchers.containsString("REEVALUATION_ADDRESS_NOT_FOUND")))
                .andExpect(jsonPath("$.paths['/api/me/evaluations/{id}/reevaluate'].post.responses['503'].description",
                        org.hamcrest.Matchers.containsString("REEVALUATION_UNAVAILABLE")))
                .andExpect(jsonPath("$.paths['/api/me/evaluations/{id}/reevaluate'].post.responses['404']").exists());
    }
}
