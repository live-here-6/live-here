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
class TotalEvaluationSwaggerTest {
    @Autowired private MockMvc mvc;

    @Test
    void publishedContractIncludesRequestResponsesAndAuthentication() throws Exception {
        mvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paths['/api/evaluations'].post.requestBody.required").value(true))
                .andExpect(jsonPath("$.paths['/api/evaluations'].post.security[0].bearerAuth").isArray())
                .andExpect(jsonPath("$.paths['/api/evaluations'].post.responses['200'].content['*/*'].schema['$ref']")
                        .value("#/components/schemas/TotalEvaluationResponse"))
                .andExpect(jsonPath("$.paths['/api/evaluations'].post.responses['400']").exists())
                .andExpect(jsonPath("$.paths['/api/evaluations'].post.responses['401']").exists())
                .andExpect(jsonPath("$.paths['/api/evaluations'].post.responses['404']").exists())
                .andExpect(jsonPath("$.paths['/api/evaluations'].post.responses['500']").exists())
                .andExpect(jsonPath("$.components.schemas.TotalEvaluationRequest.properties.lat.description")
                        .value("사용자가 선택한 집 위도. 외부 조회에 사용"))
                .andExpect(jsonPath("$.components.schemas.TotalEvaluationResponse.properties.totalScore.description")
                        .value("유효 점수를 재가중한 총점. 유효 비중이 없으면 null"));
    }
}
