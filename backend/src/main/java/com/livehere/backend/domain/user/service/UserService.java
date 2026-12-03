package com.livehere.backend.domain.user.service;

import com.livehere.backend.domain.criteria.repository.UserCriteriaRepository;
import com.livehere.backend.domain.user.dto.MeResponse;
import com.livehere.backend.domain.user.repository.UserRepository;
import com.livehere.backend.global.exception.BusinessException;
import com.livehere.backend.global.exception.ErrorCode;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class UserService {

    private final UserRepository userRepository;
    private final UserCriteriaRepository userCriteriaRepository;

    public MeResponse getMe(Long userId) {
        // 토큰은 살아 있는데 탈퇴 등으로 사용자가 없으면 다시 로그인하게 401
        return userRepository.findById(userId)
                .map(user -> MeResponse.of(user, userCriteriaRepository.existsById(userId)))
                .orElseThrow(() -> new BusinessException(ErrorCode.UNAUTHORIZED));
    }
}
