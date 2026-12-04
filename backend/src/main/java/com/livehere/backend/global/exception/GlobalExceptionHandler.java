package com.livehere.backend.global.exception;

import jakarta.validation.ConstraintViolationException;
import java.util.List;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

@RestControllerAdvice
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {
    private static final String INVALID_REASON = "입력값이 올바르지 않아요.";

    @ExceptionHandler(BusinessException.class)
    public ResponseEntity<ErrorResponseDto> handleBusinessException(BusinessException exception) {
        ErrorCode errorCode = exception.getErrorCode();
        return ResponseEntity.status(errorCode.getStatus()).body(new ErrorResponseDto(
                errorCode.getCode(), errorCode.getMessage(), exception.getErrors()));
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<ErrorResponseDto> handleConstraintViolation(ConstraintViolationException exception) {
        // Method/property paths and interpolated validation messages can contain submitted values.
        return ResponseEntity.badRequest().body(ErrorResponseDto.invalidInput(List.of(
                new ErrorResponseDto.FieldErrorDto("request", INVALID_REASON))));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<Object> handleUnexpectedException(Exception exception) {
        ResponseStatus responseStatus = AnnotatedElementUtils.findMergedAnnotation(
                exception.getClass(), ResponseStatus.class);
        if (responseStatus != null && !responseStatus.code().is5xxServerError()) {
            return ResponseEntity.status(responseStatus.code())
                    .body(ProblemDetail.forStatus(responseStatus.code()));
        }
        return ResponseEntity.internalServerError().body(ErrorResponseDto.from(ErrorCode.INTERNAL_ERROR));
    }

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException exception,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        List<ErrorResponseDto.FieldErrorDto> errors = exception.getBindingResult().getAllErrors().stream()
                .map(error -> new ErrorResponseDto.FieldErrorDto(
                        error instanceof FieldError fieldError ? fieldError.getField() : "request",
                        INVALID_REASON))
                .toList();
        return super.handleExceptionInternal(exception, ErrorResponseDto.invalidInput(errors),
                headers, status, request);
    }

    @Override
    protected ResponseEntity<Object> handleHandlerMethodValidationException(
            HandlerMethodValidationException exception, HttpHeaders headers,
            HttpStatusCode status, WebRequest request) {
        if (exception.isForReturnValue()) {
            return handleExceptionInternal(exception, null, headers, status, request);
        }
        List<ErrorResponseDto.FieldErrorDto> errors = exception.getParameterValidationResults().stream()
                .flatMap(result -> result.getResolvableErrors().stream().map(error ->
                        new ErrorResponseDto.FieldErrorDto(
                                result.getMethodParameter().getParameterName() == null ? "request"
                                        : result.getMethodParameter().getParameterName(), INVALID_REASON)))
                .toList();
        return super.handleExceptionInternal(exception, ErrorResponseDto.invalidInput(errors),
                headers, status, request);
    }

    @Override
    protected ResponseEntity<Object> handleExceptionInternal(Exception exception, Object body,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        Object responseBody;
        if (status.is5xxServerError()) {
            responseBody = ErrorResponseDto.from(ErrorCode.INTERNAL_ERROR);
        } else if (status.value() == 400) {
            responseBody = ErrorResponseDto.invalidInput(findInputErrors(exception));
        } else {
            // Preserve framework statuses and headers without inventing domain error codes.
            responseBody = ProblemDetail.forStatus(status);
        }
        return super.handleExceptionInternal(exception, responseBody, headers, status, request);
    }

    private List<ErrorResponseDto.FieldErrorDto> findInputErrors(Exception exception) {
        if (exception instanceof MissingServletRequestParameterException missing) {
            return List.of(new ErrorResponseDto.FieldErrorDto(missing.getParameterName(), "필수 입력값이에요."));
        }
        if (exception instanceof MethodArgumentTypeMismatchException mismatch) {
            return List.of(new ErrorResponseDto.FieldErrorDto(mismatch.getName(), INVALID_REASON));
        }
        return List.of(new ErrorResponseDto.FieldErrorDto("request", INVALID_REASON));
    }
}
