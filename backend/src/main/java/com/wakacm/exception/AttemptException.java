package com.wakacm.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

/** Essai raté ou refusé, avec ce que l'interface doit annoncer : essais restants ou temps d'attente. */
@Getter
public class AttemptException extends BusinessException {
    private final Attempt attempt;

    public AttemptException(String code, Attempt attempt) {
        this(HttpStatus.TOO_MANY_REQUESTS, code, attempt);
    }

    private AttemptException(HttpStatus status, String code, Attempt attempt) {
        super(status, code);
        this.attempt = attempt;
    }

    /** L'échec d'origine, complété ; s'il entraîne une attente, c'est elle qui est annoncée. */
    public static AttemptException of(BusinessException failure, Attempt attempt) {
        return attempt.retryAfterS() > 0 ? new AttemptException("TOO_MANY_ATTEMPTS", attempt)
                : new AttemptException(failure.getStatus(), failure.getCode(), attempt);
    }
}
