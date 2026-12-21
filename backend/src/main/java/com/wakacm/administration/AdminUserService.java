package com.wakacm.administration;

import com.wakacm.auth.SessionService;
import com.wakacm.common.PageResponse;
import com.wakacm.exception.BusinessException;
import com.wakacm.notification.NotificationService;
import com.wakacm.notification.NotificationType;
import com.wakacm.role.Role;
import com.wakacm.role.RoleService;
import com.wakacm.security.AppPrincipal;
import com.wakacm.user.User;
import com.wakacm.user.UserRepository;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AdminUserService {
    private final UserRepository users;
    private final RoleService roles;
    private final SessionService sessions;
    private final NotificationService notifications;
    private final AdminLogService adminLog;

    @Transactional(readOnly = true)
    public PageResponse<AdminDtos.UserRow> list(String query, int page, int size) {
        String text = query.trim().toLowerCase();
        // Un numéro se cherche sans espaces ni « + » ; à partir de 3 chiffres, pour ne pas tout ramener.
        String digits = text.replaceAll("\\D", "");
        return PageResponse.of(users.search(text, digits.length() >= 3 ? digits : "", PageResponse.request(page, size)), this::toRow);
    }

    /** Un administrateur ne peut agir que sur de simples utilisateurs ; le Super Administrateur est intouchable. */
    @Transactional
    public AdminDtos.UserRow setEnabled(AppPrincipal actor, Long id, boolean enabled) {
        User user = load(id);
        String role = user.getRole().getName();
        if (Role.SUPER_ADMIN.equals(role) || Role.ADMIN.equals(role) && !actor.isSuperAdmin()) {
            throw BusinessException.forbidden("USER_PROTECTED");
        }
        user.setEnabled(enabled);
        if (!enabled) {
            sessions.revokeOthers(id, null);
        }
        adminLog.record(actor, enabled ? "USER_ENABLED" : "USER_DISABLED", "user:" + id, user.getEmail());
        return toRow(user);
    }

    @Transactional
    public AdminDtos.UserRow setRole(AppPrincipal actor, Long id, String roleName) {
        User user = load(id);
        if (Role.SUPER_ADMIN.equals(user.getRole().getName())) {
            throw BusinessException.forbidden("USER_PROTECTED");
        }
        String before = user.getRole().getName();
        user.setRole(roles.get(roleName));
        sessions.forgetUser(id);
        notifications.notify(id, NotificationType.ACCOUNT_ROLE_CHANGED, roleName, null);
        adminLog.record(actor, "USER_ROLE_CHANGED", "user:" + id, user.getEmail() + " : " + before + " -> " + roleName);
        return toRow(user);
    }

    @Transactional
    public List<RoleService.PermissionDto> setAdminPermissions(AppPrincipal actor, Set<String> permissions) {
        List<RoleService.PermissionDto> result = roles.updateAdminPermissions(permissions);
        adminLog.record(actor, "ADMIN_PERMISSIONS_UPDATED", "role:ADMIN", String.join(",", permissions));
        return result;
    }

    private User load(Long id) {
        return users.findById(id).orElseThrow(() -> BusinessException.notFound("USER_NOT_FOUND"));
    }

    private AdminDtos.UserRow toRow(User u) {
        return new AdminDtos.UserRow(u.getId(), u.getFirstName(), u.getLastName(), u.getEmail(), u.getPhone(),
                u.getRole().getName(), u.isEnabled(), u.getCreatedAt(), u.getLastLoginAt());
    }
}
