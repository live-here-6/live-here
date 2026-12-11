package com.livehere.backend.domain.user.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record NicknameRequest(
        @Schema(description = "새 닉네임. 앞뒤 공백을 지운 뒤 2~12자. 다른 사람과 같아도 된다", example = "집구하는중")
        @NotNull @Size(min = 2, max = 12) String nickname) {

    // 앞뒤 공백을 지운 뒤 길이를 검사한다
    public NicknameRequest {
        nickname = nickname == null ? null : nickname.strip();
    }
}
