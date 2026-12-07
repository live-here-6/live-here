package com.livehere.backend.global.exception;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

public record ErrorResponseDto(
        String code,
        String message,
        @JsonInclude(JsonInclude.Include.NON_NULL) List<FieldErrorDto> errors
) {
    public ErrorResponseDto {
        errors = ErrorCode.INVALID_INPUT.getCode().equals(code)
                ? (errors == null ? List.of() : List.copyOf(errors))
                : null;
    }

    public static ErrorResponseDto from(ErrorCode errorCode) {
        return new ErrorResponseDto(errorCode.getCode(), errorCode.getMessage(), null);
    }

    public static ErrorResponseDto invalidInput(List<FieldErrorDto> errors) {
        return new ErrorResponseDto(ErrorCode.INVALID_INPUT.getCode(),
                ErrorCode.INVALID_INPUT.getMessage(), errors);
    }

    public record FieldErrorDto(String field, String reason) {
    }
}
