package com.wakacm.security;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.web.cors.CorsConfiguration;

class CorsOriginsTest {

    @Test
    void cleansValuesPastedOnTheHost() {
        List<String> origins = SecurityConfig.origins(
                Arrays.asList(" https://wakacm.vercel.app/ ", "\"https://*.vercel.app\"", "", null, "https://wakacm.vercel.app"));
        assertThat(origins).containsExactly("https://wakacm.vercel.app", "https://*.vercel.app");

        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOriginPatterns(origins);
        assertThat(config.checkOrigin("https://wakacm-git-main-cv215.vercel.app")).isNotNull();
        assertThat(config.checkOrigin("https://site-pirate.com")).isNull();
    }
}
