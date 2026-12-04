package com.livehere.backend.domain.user.dto;

import com.livehere.backend.domain.user.entity.User;
import com.livehere.backend.global.common.enums.Provider;

public record MeResponse(Long id, String nickname, String email, Provider provider, boolean hasCriteria,
        boolean termsAgreed) {

    public static MeResponse of(User user, boolean hasCriteria) {
        return new MeResponse(user.getId(), user.getNickname(), user.getEmail(), user.getProvider(), hasCriteria,
                user.getTermsAgreedAt() != null);
    }
}
