package com.livehere.backend.global.exception;

import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;

@Getter
@RequiredArgsConstructor
public enum ErrorCode {
    INVALID_INPUT(HttpStatus.BAD_REQUEST, "INVALID_INPUT", "입력값을 확인해 주세요."),
    UNAUTHORIZED(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "로그인이 필요해요."),
    TOKEN_EXPIRED(HttpStatus.UNAUTHORIZED, "TOKEN_EXPIRED", "로그인이 만료됐어요. 다시 시도해 주세요."),
    CRITERIA_NOT_FOUND(HttpStatus.NOT_FOUND, "CRITERIA_NOT_FOUND", "나의 기준이 없어요."),
    EVALUATION_NOT_FOUND(HttpStatus.NOT_FOUND, "EVALUATION_NOT_FOUND", "평가 기록을 찾을 수 없어요."),
    EVALUATION_ALREADY_EXISTS(HttpStatus.CONFLICT, "EVALUATION_ALREADY_EXISTS", "같은 입력과 기준으로 저장한 집이 있어요."),
    EVALUATION_LIMIT_EXCEEDED(HttpStatus.CONFLICT, "EVALUATION_LIMIT_EXCEEDED",
            "저장 공간이 다 찼어요. 오래된 기록을 지워 주세요"),
    REEVALUATION_ADDRESS_NOT_FOUND(HttpStatus.UNPROCESSABLE_ENTITY, "REEVALUATION_ADDRESS_NOT_FOUND",
            "집 주소의 위치를 찾을 수 없어요. 주소를 다시 검색해 주세요."),
    REEVALUATION_UNAVAILABLE(HttpStatus.SERVICE_UNAVAILABLE, "REEVALUATION_UNAVAILABLE",
            "집 위치 조회가 일시적으로 제한됐어요. 잠시 후 다시 시도해 주세요."),
    DAILY_CHECK_LIMIT_EXCEEDED(HttpStatus.TOO_MANY_REQUESTS, "DAILY_CHECK_LIMIT_EXCEEDED",
            "오늘은 확인 횟수를 다 썼어요. 내일 0시가 지나면 다시 확인할 수 있어요."),
    TOO_MANY_REQUESTS(HttpStatus.TOO_MANY_REQUESTS, "TOO_MANY_REQUESTS",
            "요청이 너무 많아요. 잠시 후 다시 시도해 주세요."),
    INTERNAL_ERROR(HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR",
            "서버 오류가 발생했어요. 잠시 후 다시 시도해 주세요");

    private final HttpStatus status;
    private final String code;
    private final String message;
}
