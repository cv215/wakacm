package com.wakacm.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wakacm.auth.SessionService;
import com.wakacm.exception.ApiError;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Authentifie chaque requête à partir du jeton d'accès. La session et le compte sont relus en base :
 * une déconnexion, une suspension ou un changement de droits s'applique donc immédiatement.
 */
@Component
@RequiredArgsConstructor
public class JwtAuthenticationFilter extends OncePerRequestFilter {
    private static final Set<String> ALLOWED_BEFORE_PASSWORD_CHANGE = Set.of(
            "/api/v1/users/me", "/api/v1/users/me/password", "/api/v1/features");

    private final JwtService jwtService;
    private final SessionService sessionService;
    private final ObjectMapper objectMapper;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (header != null && header.startsWith("Bearer ")) {
            Optional<AppPrincipal> principal = jwtService.parse(header.substring(7))
                    .flatMap(c -> sessionService.loadPrincipal(c.userId(), c.sessionId()));
            if (principal.isPresent()) {
                AppPrincipal p = principal.get();
                if (p.mustChangePassword() && mustBlock(request)) {
                    writeError(response, 403, "PASSWORD_CHANGE_REQUIRED");
                    return;
                }
                authenticate(p);
            }
        }
        chain.doFilter(request, response);
    }

    private boolean mustBlock(HttpServletRequest request) {
        String path = request.getRequestURI();
        if (path.startsWith("/api/v1/auth/")) {
            return false;
        }
        boolean deletion = "DELETE".equals(request.getMethod());
        return deletion || !ALLOWED_BEFORE_PASSWORD_CHANGE.contains(path);
    }

    private void authenticate(AppPrincipal principal) {
        List<GrantedAuthority> authorities = new ArrayList<>();
        authorities.add(new SimpleGrantedAuthority("ROLE_" + principal.role()));
        principal.permissions().forEach(p -> authorities.add(new SimpleGrantedAuthority(p)));
        SecurityContextHolder.getContext()
                .setAuthentication(new UsernamePasswordAuthenticationToken(principal, null, authorities));
    }

    private void writeError(HttpServletResponse response, int status, String code) throws IOException {
        response.setStatus(status);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        objectMapper.writeValue(response.getOutputStream(), ApiError.of(status, code));
    }
}
