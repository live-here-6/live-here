package com.livehere.backend.domain.amenity.controller;

import com.livehere.backend.global.quota.KakaoQuota;
import com.livehere.backend.global.quota.KakaoQuota.Kind;
import com.livehere.backend.domain.amenity.dto.AmenityResponse;
import com.livehere.backend.domain.amenity.dto.AmenityRequest;
import com.livehere.backend.domain.amenity.dto.AmenityRequestValidator;
import jakarta.validation.Valid;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.web.bind.WebDataBinder;
import org.springframework.web.bind.annotation.InitBinder;
import org.springframework.web.bind.annotation.ModelAttribute;
import com.livehere.backend.domain.amenity.service.AmenityService;
import com.livehere.backend.global.exception.ErrorResponseDto;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@SecurityRequirement(name = "bearerAuth")
@ApiResponses({
    @ApiResponse(responseCode = "400", description = "INVALID_INPUT: errors.field로 잘못된 입력 확인", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
    @ApiResponse(responseCode = "401", description = "UNAUTHORIZED / TOKEN_EXPIRED: access 토큰 확인 또는 갱신", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
    @ApiResponse(responseCode = "429", description = "TOO_MANY_REQUESTS: 1분 요청 횟수 초과", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
    @ApiResponse(responseCode = "500", description = "INTERNAL_ERROR: 처리 실패. 외부 응답 원문은 반환하지 않음", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class)))
})
@RestController
@RequestMapping("/api/amenities")
@RequiredArgsConstructor
@Tag(name = "Amenity", description = "주변 편의시설 조회·점수")
public class AmenityController {
    private final AmenityService amenityService;

    private final AmenityRequestValidator validator;

    @InitBinder
    void initBinder(WebDataBinder binder) {
        binder.addValidators(validator);
    }

    @ApiResponse(responseCode = "200", content = @Content(mediaType = "application/json", schema = @Schema(implementation = AmenityResponse.class)))
    @KakaoQuota(Kind.LOOKUP)
    @GetMapping
    @Operation(summary = "주변 편의시설 조회", description = "types는 우선순위순 최대 3개. 미선택 시 생략 가능. "
            + "도보 시간은 직선거리 × 1.3 ÷ 80의 추정값이며 실제 길찾기 결과가 아닙니다. 결과는 저장하지 않으며 no-store로 응답합니다. 시설 이름·좌표는 지도 표시 전용입니다. 429이면 최상위 네 필드 모두 null, 기타 오류는 500. 정상 시설 없음은 0점입니다.")
    public ResponseEntity<AmenityResponse> amenities(@ParameterObject @Valid @ModelAttribute AmenityRequest request) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(amenityService.evaluate(request.lat(),
                request.lng(), request.types() == null ? List.of() : request.types()));
    }
}
