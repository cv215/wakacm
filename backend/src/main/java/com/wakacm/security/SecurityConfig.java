package com.wakacm.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wakacm.configuration.WakacmProperties;
import com.wakacm.exception.ApiError;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.slf4j.LoggerFactory;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

@Configuration
@EnableMethodSecurity
@RequiredArgsConstructor
public class SecurityConfig {
    private final ObjectMapper objectMapper;

    @Bean
    PasswordEncoder passwordEncoder() {
        // Coût 10 (minimum recommandé) : une connexion reste rapide quand beaucoup de personnes arrivent ensemble.
        // Les mots de passe enregistrés avec un autre coût restent reconnus.
        return new BCryptPasswordEncoder(10);
    }

    /*
     * CSRF : l'API s'authentifie par en-tête Authorization, jamais envoyé automatiquement par le navigateur.
     * Seul le jeton de rafraîchissement est un cookie ; il est HttpOnly, SameSite=Strict et limité à /api/v1/auth.
     */
    @Bean
    SecurityFilterChain filterChain(HttpSecurity http, JwtAuthenticationFilter jwtFilter) throws Exception {
        http.csrf(AbstractHttpConfigurer::disable)
                .cors(Customizer.withDefaults())
                .formLogin(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/api/v1/auth/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/features", "/api/v1/shared-trips/*",
                                "/api/v1/proofs/*", "/api/v1/proofs/*/photo",
                                "/api/v1/landmark-categories").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/errors").permitAll()
                        .requestMatchers("/actuator/health/**", "/v3/api-docs/**", "/swagger-ui/**",
                                "/swagger-ui.html").permitAll()
                        .requestMatchers("/api/v1/admin/**").hasAnyRole("ADMIN", "SUPER_ADMIN")
                        .anyRequest().authenticated())
                .exceptionHandling(e -> e
                        .authenticationEntryPoint((req, res, ex) -> write(res, 401, "AUTHENTICATION_REQUIRED"))
                        .accessDeniedHandler((req, res, ex) -> write(res, 403, "ACCESS_DENIED")))
                .headers(h -> h
                        .contentSecurityPolicy(c -> c.policyDirectives("frame-ancestors 'none'"))
                        .referrerPolicy(Customizer.withDefaults()))
                .addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }

    /** Le filtre appartient à la chaîne Spring Security : on évite son enregistrement global en double. */
    @Bean
    FilterRegistrationBean<JwtAuthenticationFilter> jwtFilterRegistration(JwtAuthenticationFilter filter) {
        FilterRegistrationBean<JwtAuthenticationFilter> registration = new FilterRegistrationBean<>(filter);
        registration.setEnabled(false);
        return registration;
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource(WakacmProperties properties) {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOriginPatterns(origins(properties.corsOrigins()));
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE"));
        config.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept-Language"));
        config.setAllowCredentials(true);
        config.setMaxAge(3600L);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", config);
        return source;
    }

    /**
     * Nettoie la liste saisie chez l'hébergeur : espaces, guillemets et « / » final sont retirés, car une seule
     * différence avec l'adresse du site suffit à refuser toutes les requêtes du navigateur (connexion comprise).
     * Les motifs comme {@code https://*.vercel.app} sont acceptés.
     */
    static List<String> origins(List<String> raw) {
        List<String> clean = (raw == null ? List.<String>of() : raw).stream()
                .map(o -> o == null ? "" : o.trim().replace("\"", "").replace("'", ""))
                .map(o -> o.endsWith("/") ? o.substring(0, o.length() - 1) : o)
                .filter(o -> !o.isEmpty())
                .distinct()
                .toList();
        LoggerFactory.getLogger(SecurityConfig.class).info("Origines autorisées (CORS) : {}", clean);
        return clean;
    }

    private void write(HttpServletResponse response, int status, String code) throws IOException {
        response.setStatus(status);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        objectMapper.writeValue(response.getOutputStream(), ApiError.of(status, code));
    }
}
