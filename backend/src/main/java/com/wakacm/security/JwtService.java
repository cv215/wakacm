package com.wakacm.security;

import com.wakacm.configuration.WakacmProperties;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.Optional;
import javax.crypto.SecretKey;
import org.springframework.stereotype.Service;

@Service
public class JwtService {
    public record AccessClaims(Long userId, Long sessionId) {}

    private final SecretKey key;
    private final Duration lifetime;

    public JwtService(WakacmProperties properties) {
        String secret = properties.jwt().secret();
        if (secret == null || secret.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException(
                    "WAKACM_JWT_SECRET est absent ou trop court (32 caractères minimum). Lancez scripts/init-env.");
        }
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.lifetime = Duration.ofMinutes(properties.jwt().accessMinutes());
    }

    public String issue(Long userId, Long sessionId) {
        Instant now = Instant.now();
        return Jwts.builder().issuer("wakacm").subject(userId.toString()).claim("sid", sessionId)
                .issuedAt(Date.from(now)).expiration(Date.from(now.plus(lifetime))).signWith(key).compact();
    }

    public long lifetimeSeconds() {
        return lifetime.toSeconds();
    }

    public Optional<AccessClaims> parse(String token) {
        try {
            Claims claims = Jwts.parser().verifyWith(key).requireIssuer("wakacm").build()
                    .parseSignedClaims(token).getPayload();
            return Optional.of(new AccessClaims(Long.valueOf(claims.getSubject()), claims.get("sid", Long.class)));
        } catch (JwtException | IllegalArgumentException e) {
            return Optional.empty();
        }
    }
}
