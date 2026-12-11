package com.livehere.backend.domain.user.service;

import com.livehere.backend.domain.auth.oauth.KakaoUnlinkClient;
import com.livehere.backend.global.common.SeoulDateTimeConverter;
import java.time.LocalDateTime;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * 탈퇴 흐름: 우리 DB에서 먼저 지우고(트랜잭션 커밋) 그다음 카카오 연결을 끊는다.
 * 외부 호출을 트랜잭션 밖에 두어서, 카카오가 느리거나 실패해도 DB 탈퇴는 그대로 끝난다.
 * shortcut: 구글은 토큰을 저장하지 않아 연결 끊기(revoke)를 하지 않는다. 받는 정보는 이름뿐이고 탈퇴하면 지워진다
 */
@Service
@RequiredArgsConstructor
public class WithdrawalService {

    private final UserService userService;
    private final KakaoUnlinkClient kakaoUnlinkClient;

    public void withdraw(Long userId) {
        userService.withdraw(userId).ifPresent(kakaoUnlinkClient::unlink);
    }

    /** 1년 넘게 로그인하지 않은 계정 삭제 후 카카오 연결도 끊는다. 지운 사용자 수를 돌려준다 */
    public int deleteInactiveUsers() {
        UserService.DeletedUsers deleted =
                userService.deleteInactiveUsers(LocalDateTime.now(SeoulDateTimeConverter.SEOUL_ZONE));
        deleted.kakaoUserIds().forEach(kakaoUnlinkClient::unlink);
        return deleted.count();
    }
}
