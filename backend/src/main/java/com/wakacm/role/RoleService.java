package com.wakacm.role;

import com.wakacm.auth.SessionService;
import com.wakacm.exception.BusinessException;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class RoleService {
    public record PermissionDto(String code, boolean superAdminOnly, boolean granted) {}

    private final RoleRepository roles;
    private final PermissionRepository permissions;
    private final SessionService sessions;

    @Transactional(readOnly = true)
    public Role get(String name) {
        return roles.findByName(name).orElseThrow(() -> BusinessException.notFound("ROLE_NOT_FOUND"));
    }

    @Transactional(readOnly = true)
    public List<PermissionDto> adminPermissions() {
        Set<Permission> granted = get(Role.ADMIN).getPermissions();
        return permissions.findAllByOrderByCode().stream()
                .map(p -> new PermissionDto(p.getCode(), p.isSuperAdminOnly(),
                        granted.stream().anyMatch(g -> g.getId().equals(p.getId()))))
                .toList();
    }

    @Transactional
    public List<PermissionDto> updateAdminPermissions(Set<String> codes) {
        List<Permission> selected = permissions.findByCodeIn(codes);
        if (selected.size() != codes.size()) {
            throw BusinessException.badRequest("PERMISSION_UNKNOWN");
        }
        if (selected.stream().anyMatch(Permission::isSuperAdminOnly)) {
            throw BusinessException.forbidden("PERMISSION_RESERVED");
        }
        get(Role.ADMIN).setPermissions(new HashSet<>(selected));
        sessions.forgetAll();
        return adminPermissions();
    }
}
