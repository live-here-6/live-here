package com.livehere.backend.global;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Health", description = "서버 상태 확인")
public class HealthController {

    @GetMapping("/api/health")
    @Operation(summary = "서버 상태 확인", description = "서버가 요청에 응답할 수 있는지 확인합니다.")
    @ApiResponse(responseCode = "200", description = "서버 정상 응답",
            content = @Content(mediaType = "text/plain", schema = @Schema(type = "string", example = "ok")))
    public String health() {
        return "ok";
    }
}
