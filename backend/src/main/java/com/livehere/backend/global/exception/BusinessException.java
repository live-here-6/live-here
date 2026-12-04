package com.livehere.backend.global.exception;

import java.util.Objects;
import java.util.List;
import lombok.Getter;

@Getter
public class BusinessException extends RuntimeException {
    private final ErrorCode errorCode;

    private final List<ErrorResponseDto.FieldErrorDto> errors;

    public BusinessException(ErrorCode errorCode) {
        this(errorCode, List.of());
    }

    public BusinessException(ErrorCode errorCode, List<ErrorResponseDto.FieldErrorDto> errors) {
        super(Objects.requireNonNull(errorCode, "errorCode").getMessage());
        this.errorCode = errorCode;
        this.errors = List.copyOf(errors);
    }
}
