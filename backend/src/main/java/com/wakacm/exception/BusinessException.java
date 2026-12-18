package com.wakacm.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

/** Erreur métier. Le code est stable : le frontend le traduit dans la langue de l'utilisateur. */
@Getter
public class BusinessException extends RuntimeException {
    private final HttpStatus status;
    private final String code;

    public BusinessException(HttpStatus status, String code) {
        super(code);
        this.status = status;
        this.code = code;
    }

    public static BusinessException badRequest(String code) {
        return new BusinessException(HttpStatus.BAD_REQUEST, code);
    }

    public static BusinessException unauthorized(String code) {
        return new BusinessException(HttpStatus.UNAUTHORIZED, code);
    }

    public static BusinessException forbidden(String code) {
        return new BusinessException(HttpStatus.FORBIDDEN, code);
    }

    public static BusinessException notFound(String code) {
        return new BusinessException(HttpStatus.NOT_FOUND, code);
    }

    public static BusinessException conflict(String code) {
        return new BusinessException(HttpStatus.CONFLICT, code);
    }
}
