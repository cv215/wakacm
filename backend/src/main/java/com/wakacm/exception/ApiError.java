package com.wakacm.exception;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.util.Map;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ApiError(int status, String code, Map<String, String> fields, Attempt attempt,
                       Instant timestamp) {
    public static ApiError of(int status, String code) {
        return new ApiError(status, code, null, null, Instant.now());
    }
}
