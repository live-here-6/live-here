package com.livehere.backend.domain.evaluation.controller;

import com.livehere.backend.domain.auth.resolver.LoginUser;
import com.livehere.backend.domain.evaluation.dto.SavedEvaluationRequest;
import com.livehere.backend.domain.evaluation.dto.SavedNicknameRequest;
import com.livehere.backend.domain.evaluation.dto.SavedNicknamesRequest;
import com.livehere.backend.domain.evaluation.dto.SavedEvaluationRequestValidator;
import org.springframework.web.bind.WebDataBinder;
import com.livehere.backend.domain.evaluation.dto.SavedEvaluationResponse;
import com.livehere.backend.domain.evaluation.service.SavedEvaluationService;
import com.livehere.backend.global.exception.ErrorResponseDto;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/me/evaluations")
@RequiredArgsConstructor
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "SavedEvaluation", description = "저장한 집 입력 관리")
@ApiResponses({
        @ApiResponse(responseCode = "400", description = "INVALID_INPUT. 시설 미선택인데 생활 비중이 양수이면 errors.field=appliedWeights.amenity", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
        @ApiResponse(responseCode = "401", description = "UNAUTHORIZED / TOKEN_EXPIRED", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
        @ApiResponse(responseCode = "404", description = "EVALUATION_NOT_FOUND 또는 저장 시 CRITERIA_NOT_FOUND", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
        @ApiResponse(responseCode = "409", description = "EVALUATION_ALREADY_EXISTS / EVALUATION_LIMIT_EXCEEDED", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
        @ApiResponse(responseCode = "500", description = "INTERNAL_ERROR", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class)))
})
public class SavedEvaluationController {
    private final SavedEvaluationService service;
    private final SavedEvaluationRequestValidator validator;

    @InitBinder
    void initBinder(WebDataBinder binder) {
        if (binder.getTarget() instanceof SavedEvaluationRequest) {
            binder.addValidators(validator);
        }
    }

    @PostMapping
    @Operation(summary = "집 입력 저장", description = "회사·시설은 저장 시점의 내 기준에서, 비중·프리셋은 요청의 appliedWeights/appliedPreset에서 복사합니다. 요청 필드는 필수이며 내 기준은 변경하지 않습니다. 최대 100개. 동일 집 입력과 동일 기준 사본은 중복 409. 좌표·점수는 저장하지 않습니다.")
    @ApiResponse(responseCode = "201", content = @Content(mediaType = "application/json", schema = @Schema(implementation = SavedEvaluationResponse.class)))
    public ResponseEntity<SavedEvaluationResponse> save(@Parameter(hidden = true) @LoginUser Long userId,
            @Valid @RequestBody SavedEvaluationRequest request) {
        var result = service.save(userId, request);
        return ResponseEntity.created(URI.create("/api/me/evaluations/" + result.id()))
                .cacheControl(CacheControl.noStore()).body(result);
    }

    @GetMapping
    @Operation(summary = "저장한 집 목록", description = "최신 저장순. page는 0부터, size는 1~100. 점수·실시간 조회 없음.")
    @ApiResponse(responseCode = "200", content = @Content(mediaType = "application/json", schema = @Schema(implementation = SavedEvaluationResponse.Page.class)))
    public ResponseEntity<SavedEvaluationResponse.Page> list(@Parameter(hidden = true) @LoginUser Long userId,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "10") int size) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.list(userId, page, size));
    }

    @GetMapping("/{id}")
    @Operation(summary = "저장 입력 상세", description = "외부 API를 호출하지 않아 재평가 장애 중에도 입력값 확인 가능. 타인·없는 ID는 모두 404.")
    @ApiResponse(responseCode = "200", content = @Content(mediaType = "application/json", schema = @Schema(implementation = SavedEvaluationResponse.class)))
    public ResponseEntity<SavedEvaluationResponse> get(@Parameter(hidden = true) @LoginUser Long userId,
            @PathVariable UUID id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.get(userId, id));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "저장한 집 삭제")
    @ApiResponse(responseCode = "204", content = @Content)
    public ResponseEntity<Void> delete(@Parameter(hidden = true) @LoginUser Long userId, @PathVariable UUID id) {
        service.delete(userId, List.of(id));
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/{id}/nickname")
    @Operation(summary = "저장한 집 별명 수정", description = "최대 20자. null/공백은 별명만 삭제하며 저장한 집과 기준은 유지합니다. 타인·없는 ID는 404.")
    public ResponseEntity<SavedEvaluationResponse> updateNickname(
            @Parameter(hidden = true) @LoginUser Long userId, @PathVariable UUID id,
            @Valid @RequestBody SavedNicknameRequest request) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(service.updateNickname(userId, id, request.nickname()));
    }

    @PatchMapping("/nickname")
    @Operation(summary = "같은 집 별명 한 번에 수정", description = "같은 집으로 묶인 기록들의 별명을 한 트랜잭션으로 바꿉니다. ids 1~100개, 중복은 400, 타인·없는 ID가 섞이면 404이며 아무것도 바꾸지 않습니다. 별명 규칙은 단건 수정과 같습니다.")
    @ApiResponse(responseCode = "204", content = @Content)
    public ResponseEntity<Void> updateNicknames(@Parameter(hidden = true) @LoginUser Long userId,
            @Valid @RequestBody SavedNicknamesRequest request) {
        service.updateNicknames(userId, request.ids(), request.nickname());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping
    @Operation(summary = "선택한 집 일괄 삭제", description = "ids는 쉼표 구분 UUID 1~100개. 중복은 400, 타인·없는 ID가 섞이면 404이며 전체 삭제 취소.")
    @ApiResponse(responseCode = "204", content = @Content)
    public ResponseEntity<Void> deleteSelected(@Parameter(hidden = true) @LoginUser Long userId,
            @RequestParam List<UUID> ids) {
        service.delete(userId, ids);
        return ResponseEntity.noContent().build();
    }
}
