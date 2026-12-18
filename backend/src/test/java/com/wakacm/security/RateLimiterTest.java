package com.wakacm.security;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import org.junit.jupiter.api.Test;

class RateLimiterTest {
    @Test
    void blocksAfterTheLimitAndIsolatesKeys() {
        RateLimiter limiter = new RateLimiter();
        for (int i = 0; i < 3; i++) {
            limiter.check("login", "1.2.3.4", 3, Duration.ofMinutes(1));
        }
        assertThatThrownBy(() -> limiter.check("login", "1.2.3.4", 3, Duration.ofMinutes(1)))
                .hasMessage("TOO_MANY_REQUESTS");
        assertThatCode(() -> limiter.check("login", "5.6.7.8", 3, Duration.ofMinutes(1))).doesNotThrowAnyException();
    }
}
