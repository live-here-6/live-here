package com.livehere.backend.domain.address.controller;

import com.livehere.backend.global.quota.KakaoQuota;
import com.livehere.backend.global.quota.KakaoQuota.Kind;
import com.livehere.backend.domain.address.service.AddressCandidate;
import com.livehere.backend.domain.address.service.AddressCandidateService;
import com.livehere.backend.global.exception.ErrorResponseDto;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@SecurityRequirement(name = "bearerAuth")
@ApiResponses({
    @ApiResponse(responseCode = "400", description = "INVALID_INPUT: errors.field로 잘못된 입력 확인", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
    @ApiResponse(responseCode = "401", description = "UNAUTHORIZED / TOKEN_EXPIRED: access 토큰 확인 또는 갱신", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
    @ApiResponse(responseCode = "429", description = "TOO_MANY_REQUESTS: 1분 요청 횟수 초과", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class))),
    @ApiResponse(responseCode = "500", description = "INTERNAL_ERROR: 처리 실패. 외부 응답 원문은 반환하지 않음", content = @Content(schema = @Schema(implementation = ErrorResponseDto.class)))
})
@RestController
@RequestMapping("/api/address-candidates")
@RequiredArgsConstructor
@Tag(name = "Address", description = "핀 근처 주소 후보")
public class AddressCandidateController {

    private final AddressCandidateService addressCandidateService;

    @ApiResponse(responseCode = "200", content = @Content(mediaType = "application/json", array = @ArraySchema(schema = @Schema(implementation = AddressCandidate.class))))
    @KakaoQuota(Kind.LOOKUP)
    @GetMapping
    @Operation(summary = "핀 근처 주소 후보", description = "핀으로 평가한 집을 저장할 때 고를 행안부 주소 후보를 돌려줍니다. "
            + "핀이 놓인 필지의 건물들이며, 없으면 빈 목록입니다. 좌표는 저장하지 않습니다.")
    public List<AddressCandidate> candidates(@RequestParam double lat, @RequestParam double lng) {
        return addressCandidateService.findNear(lat, lng);
    }
}
