package com.livehere.backend.domain.user.scheduler;

import com.livehere.backend.domain.user.service.UserService;
import com.livehere.backend.global.common.SeoulDateTimeConverter;
import java.time.LocalDateTime;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class InactiveUserCleanupScheduler {

    private final UserService userService;

    // 매일 새벽 4시(서울), 사용자가 적은 시간
    @Scheduled(cron = "0 0 4 * * *", zone = "Asia/Seoul")
    public void deleteInactiveUsers() {
        int deleted = userService.deleteInactiveUsers(LocalDateTime.now(SeoulDateTimeConverter.SEOUL_ZONE));
        log.info("휴면 계정 삭제: {}명", deleted);
    }
}
