package com.wakacm.security;

import java.util.Set;

public record AppPrincipal(Long id, String email, String role, Set<String> permissions, Long sessionId,
                           boolean mustChangePassword) {
    public boolean isSuperAdmin() {
        return "SUPER_ADMIN".equals(role);
    }
}
