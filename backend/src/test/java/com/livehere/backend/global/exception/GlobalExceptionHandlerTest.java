package com.livehere.backend.global.exception;

import com.livehere.backend.global.HealthController;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 오류 응답 계약만 본다. 인증 필터는 auth 테스트에서 따로 확인한다
@AutoConfigureMockMvc(addFilters = false)
@WebMvcTest(controllers = {HealthController.class, GlobalExceptionHandlerTest.TestController.class})
@Import({GlobalExceptionHandler.class, GlobalExceptionHandlerTest.TestController.class})
class GlobalExceptionHandlerTest {
    private final MockMvc mockMvc;

    @Autowired
    GlobalExceptionHandlerTest(MockMvc mockMvc) {
        this.mockMvc = mockMvc;
    }

    @ParameterizedTest
    @EnumSource(ErrorCode.class)
    void returnsApprovedBusinessErrorContract(ErrorCode code) throws Exception {
        var response = mockMvc.perform(get("/test/business").param("code", code.name()))
                .andExpect(status().is(code.getStatus().value()))
                .andExpect(jsonPath("$.code").value(code.getCode()))
                .andExpect(jsonPath("$.message").value(code.getMessage()));
        if (code == ErrorCode.INVALID_INPUT) {
            response.andExpect(jsonPath("$.errors").isEmpty());
        } else {
            response.andExpect(jsonPath("$.errors").doesNotExist())
                    .andExpect(jsonPath("$.*").isArray())
                    .andExpect(jsonPath("$.size()").value(2));
        }
    }

    @Test
    void returnsBodyValidationErrorsWithoutRejectedValues() throws Exception {
        mockMvc.perform(post("/test/body").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"\",\"amount\":-1,\"kind\":\"VALID\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_INPUT"))
                .andExpect(jsonPath("$.errors.length()").value(2))
                .andExpect(jsonPath("$.errors[?(@.field == 'name')].reason").isNotEmpty())
                .andExpect(jsonPath("$.errors[?(@.field == 'amount')].reason").isNotEmpty())
                .andExpect(content().string(not(containsString("rejectedValue"))))
                .andExpect(content().string(not(containsString("-1"))));
    }

    @Test
    void rejectsInvalidJsonAndEnumWithoutLeakingInput() throws Exception {
        for (String body : new String[]{"{secret-invalid-json", "{\"name\":\"ok\",\"amount\":1,\"kind\":\"secret-token\"}"}) {
            mockMvc.perform(post("/test/body").contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_INPUT"))
                    .andExpect(jsonPath("$.errors").isArray())
                    .andExpect(content().string(not(containsString("secret"))))
                    .andExpect(content().string(not(containsString("TestKind"))));
        }
    }

    @Test
    void rejectsMissingBodyParameterAndHeader() throws Exception {
        mockMvc.perform(post("/test/body").contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_INPUT"));
        mockMvc.perform(get("/test/number"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors[0].field").value("count"));
        mockMvc.perform(get("/test/header"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_INPUT"));
    }

    @Test
    void rejectsTypeMismatchAndQueryEnum() throws Exception {
        mockMvc.perform(get("/test/number").param("count", "secret-token"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors[0].field").value("count"))
                .andExpect(content().string(not(containsString("secret-token"))));
        mockMvc.perform(get("/test/business").param("code", "secret-token"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_INPUT"));
    }

    @Test
    void handlesMvcMethodValidation() throws Exception {
        mockMvc.perform(get("/test/number").param("count", "0"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_INPUT"))
                .andExpect(jsonPath("$.errors[0].field").value("count"));
    }

    @Test
    void protectsServerExceptionsAndReturnValueValidation() throws Exception {
        for (String endpoint : new String[]{"/test/unexpected", "/test/return-value"}) {
            mockMvc.perform(get(endpoint))
                    .andExpect(status().isInternalServerError())
                    .andExpect(jsonPath("$.code").value("INTERNAL_ERROR"))
                    .andExpect(jsonPath("$.message").value("서버 오류가 발생했어요. 잠시 후 다시 시도해 주세요"))
                    .andExpect(jsonPath("$.errors").doesNotExist())
                    .andExpect(content().string(not(containsString("secret"))))
                    .andExpect(content().string(not(containsString("Exception"))));
        }
    }

    @Test
    void preservesFrameworkStatusesAndAllowHeader() throws Exception {
        mockMvc.perform(get("/unknown-secret-path"))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.status").value(404))
                .andExpect(content().string(not(containsString("unknown-secret-path"))));
        mockMvc.perform(post("/api/health"))
                .andExpect(status().isMethodNotAllowed()).andExpect(header().string("Allow", "GET"));
        mockMvc.perform(post("/test/body").contentType(MediaType.TEXT_PLAIN).content("secret"))
                .andExpect(status().isUnsupportedMediaType());
        mockMvc.perform(get("/test/status"))
                .andExpect(status().isForbidden()).andExpect(content().string(not(containsString("secret"))));
        mockMvc.perform(get("/test/annotated-status"))
                .andExpect(status().isNotFound()).andExpect(content().string(not(containsString("secret"))));
    }

    @Test
    void preservesHealthAndValidRequests() throws Exception {
        mockMvc.perform(get("/api/health")).andExpect(status().isOk()).andExpect(content().string("ok"));
        mockMvc.perform(post("/test/body").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"ok\",\"amount\":1,\"kind\":\"VALID\"}"))
                .andExpect(status().isOk());
    }

    enum TestKind { VALID }

    record TestRequestDto(@NotBlank String name, @Min(0) Integer amount, TestKind kind) {
    }

    @ResponseStatus(HttpStatus.NOT_FOUND)
    static class AnnotatedException extends RuntimeException {
        AnnotatedException() {
            super("secret");
        }
    }

    @RestController
    static class TestController {
        @GetMapping("/test/business")
        void throwBusiness(@RequestParam ErrorCode code) { throw new BusinessException(code); }

        @PostMapping("/test/body")
        void validateBody(@Valid @RequestBody TestRequestDto body) {
        }

        @GetMapping("/test/number")
        void validateNumber(@RequestParam @Min(1) Integer count) {
        }

        @GetMapping("/test/header")
        void requireHeader(@RequestHeader("X-Test") String value) {
        }

        @GetMapping("/test/unexpected")
        void throwUnexpected() { throw new IllegalStateException("secret connection/password"); }

        @GetMapping("/test/return-value")
        @NotBlank
        String validateReturnValue() { return ""; }

        @GetMapping("/test/status")
        void throwStatus() { throw new ResponseStatusException(HttpStatus.FORBIDDEN, "secret"); }

        @GetMapping("/test/annotated-status")
        void throwAnnotatedStatus() { throw new AnnotatedException(); }
    }
}
