package com.wakacm.exception;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import com.wakacm.monitoring.ErrorEventService;
import com.wakacm.security.AppPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.validation.FieldError;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.http.converter.HttpMessageNotReadableException;

@Slf4j
@RestControllerAdvice
@RequiredArgsConstructor
public class GlobalExceptionHandler {
    private final ErrorEventService errors;

    private static Long currentUserId() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getPrincipal() instanceof AppPrincipal me ? me.id() : null;
    }

    @ExceptionHandler(BusinessException.class)
    ResponseEntity<ApiError> business(BusinessException e) {
        return respond(e.getStatus().value(), e.getCode());
    }

    @ExceptionHandler(AttemptException.class)
    ResponseEntity<ApiError> attempt(AttemptException e) {
        ResponseEntity.BodyBuilder response = ResponseEntity.status(e.getStatus());
        if (e.getAttempt().retryAfterS() > 0) {
            response.header(HttpHeaders.RETRY_AFTER, String.valueOf(e.getAttempt().retryAfterS()));
        }
        return response.body(new ApiError(e.getStatus().value(), e.getCode(), null, e.getAttempt(), Instant.now()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ApiError> validation(MethodArgumentNotValidException e) {
        Map<String, String> fields = new LinkedHashMap<>();
        for (FieldError error : e.getBindingResult().getFieldErrors()) {
            fields.putIfAbsent(error.getField(), error.getCode());
        }
        return ResponseEntity.badRequest().body(new ApiError(400, "VALIDATION_ERROR", fields, null, Instant.now()));
    }

    @ExceptionHandler({HandlerMethodValidationException.class, MethodArgumentTypeMismatchException.class,
            HttpMessageNotReadableException.class})
    ResponseEntity<ApiError> malformed(Exception e) {
        return respond(400, "VALIDATION_ERROR");
    }

    @ExceptionHandler(AccessDeniedException.class)
    ResponseEntity<ApiError> denied(AccessDeniedException e) {
        return respond(403, "ACCESS_DENIED");
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    ResponseEntity<ApiError> tooLarge(MaxUploadSizeExceededException e) {
        return respond(413, "FILE_TOO_LARGE");
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<ApiError> integrity(DataIntegrityViolationException e) {
        log.warn("Contrainte d'intégrité refusée : {}", e.getMostSpecificCause().getMessage());
        return respond(409, "DATA_CONFLICT");
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ApiError> unexpected(Exception e, HttpServletRequest request) {
        if (e instanceof ErrorResponse response) {
            int status = response.getStatusCode().value();
            return respond(status, status == 404 ? "NOT_FOUND" : "REQUEST_REJECTED");
        }
        log.error("Erreur inattendue", e);
        errors.recordServer(e, request.getMethod() + " " + request.getRequestURI(), currentUserId());
        return respond(500, "INTERNAL_ERROR");
    }

    private ResponseEntity<ApiError> respond(int status, String code) {
        return ResponseEntity.status(status).body(ApiError.of(status, code));
    }
}
