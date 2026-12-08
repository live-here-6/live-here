package com.livehere.backend.domain.evaluation.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Size;

public record SavedNicknameRequest(
        @Schema(description = "별명. null 또는 공백이면 삭제. 앞뒤 공백 제거 후 최대 20자")
        @Size(max = 20) String nickname) {
    public SavedNicknameRequest {
        nickname = nickname == null || nickname.strip().isEmpty() ? null : nickname.strip();
    }
}
