package com.livehere.backend.domain.evaluation.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

/** 같은 집으로 묶인 기록들의 별명을 한 번에 바꾼다. 하나라도 없거나 남의 기록이면 아무것도 바꾸지 않는다. */
public record SavedNicknamesRequest(
        @Schema(description = "바꿀 저장 ID 1~100개. 중복 불가")
        @NotEmpty @Size(max = 100) List<@NotNull UUID> ids,
        @Schema(description = "별명. null 또는 공백이면 삭제. 앞뒤 공백 제거 후 최대 20자")
        @Size(max = 20) String nickname) {
    public SavedNicknamesRequest {
        nickname = nickname == null || nickname.strip().isEmpty() ? null : nickname.strip();
    }
}
