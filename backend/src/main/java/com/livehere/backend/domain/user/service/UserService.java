package com.livehere.backend.domain.user.service;

import com.livehere.backend.domain.criteria.repository.UserCriteriaRepository;
import com.livehere.backend.domain.user.dto.MeResponse;
import com.livehere.backend.domain.user.repository.UserRepository;
import com.livehere.backend.global.common.SeoulDateTimeConverter;
import com.livehere.backend.global.exception.BusinessException;
import com.livehere.backend.global.exception.ErrorCode;
import java.time.LocalDateTime;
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

    // 이용약관, 개인정보 처리방침 동의. 이미 동의했으면 처음 시각을 그대로 둔다
    @Transactional
    public void agreeTerms(Long userId) {
        userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.UNAUTHORIZED))
                .agreeTerms(LocalDateTime.now(SeoulDateTimeConverter.SEOUL_ZONE));
    }

    @Transactional
    public void changeNickname(Long userId, String nickname) {
        userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.UNAUTHORIZED))
                .changeNickname(nickname);
    }

    /**
     * 회원 탈퇴. 나의 기준, 저장한 기록, refresh 토큰은 DB FK ON DELETE CASCADE로 함께 지워진다.
     * 이미 없는 사용자면 아무것도 하지 않는다 (다시 눌러도 204).
     * shortcut: 카카오 연결 끊기(unlink)는 안 한다. 다시 로그인하면 새 사용자로 만들어진다
     */
    @Transactional
    public void withdraw(Long userId) {
        userRepository.deleteById(userId);
    }

    /**
     * 1년 넘게 로그인하지 않은 계정 삭제 (개인정보 처리방침의 휴면 계정 정책). 탈퇴와 같이 CASCADE로 관련 데이터도 지운다.
     * shortcut: 탈퇴와 같이 카카오/구글 연결 끊기(unlink)는 안 한다
     */
    @Transactional
    public int deleteInactiveUsers(LocalDateTime now) {
        return userRepository.deleteByLastLoginAtBefore(now.minusYears(1));
    }
}
