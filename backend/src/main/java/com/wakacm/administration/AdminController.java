package com.wakacm.administration;

import com.wakacm.common.PageResponse;
import com.wakacm.configuration.ApplicationSetting;
import com.wakacm.configuration.ApplicationSettingService;
import com.wakacm.role.RoleService;
import com.wakacm.security.AppPrincipal;
import com.wakacm.statistics.StatisticsDtos;
import com.wakacm.statistics.StatisticsService;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
public class AdminController {
    private final AdminUserService users;
    private final AdminLogService logs;
    private final AdminSettingService settings;
    private final RoleService roles;
    private final StatisticsService statistics;
    private final MonitoringService monitoring;

    @GetMapping("/dashboard")
    @PreAuthorize("hasAuthority('STATS_VIEW')")
    public StatisticsDtos.Dashboard dashboard(@RequestParam(defaultValue = "30") int days) {
        return statistics.dashboard(days);
    }

    /** File « À traiter » de la personne connectée (selon ses permissions) : pastilles du menu et cloche. */
    @GetMapping("/queue")
    public List<StatisticsDtos.QueueItem> queue(@AuthenticationPrincipal AppPrincipal me) {
        return statistics.queue(me);
    }

    @GetMapping("/users")
    @PreAuthorize("hasAuthority('USERS_MANAGE')")
    public PageResponse<AdminDtos.UserRow> users(@RequestParam(defaultValue = "") String q,
                                                 @RequestParam(defaultValue = "0") int page,
                                                 @RequestParam(defaultValue = "20") int size) {
        return users.list(q, page, size);
    }

    @PutMapping("/users/{id}/status")
    @PreAuthorize("hasAuthority('USERS_MANAGE')")
    public AdminDtos.UserRow setStatus(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id,
                                       @Valid @RequestBody AdminDtos.UpdateUserStatus request) {
        return users.setEnabled(me, id, request.enabled());
    }

    @PutMapping("/users/{id}/role")
    @PreAuthorize("hasAuthority('ADMINS_MANAGE')")
    public AdminDtos.UserRow setRole(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id,
                                     @Valid @RequestBody AdminDtos.UpdateUserRole request) {
        return users.setRole(me, id, request.role());
    }

    @GetMapping("/permissions")
    @PreAuthorize("hasAuthority('ADMINS_MANAGE')")
    public List<RoleService.PermissionDto> permissions() {
        return roles.adminPermissions();
    }

    @PutMapping("/permissions")
    @PreAuthorize("hasAuthority('ADMINS_MANAGE')")
    public List<RoleService.PermissionDto> setPermissions(@AuthenticationPrincipal AppPrincipal me,
                                                          @Valid @RequestBody AdminDtos.UpdatePermissions request) {
        return users.setAdminPermissions(me, request.permissions());
    }

    @GetMapping("/logs")
    @PreAuthorize("hasAuthority('LOGS_VIEW')")
    public PageResponse<AdminDtos.LogDto> logs(@RequestParam(required = false) String target,
                                               @RequestParam(defaultValue = "0") int page,
                                               @RequestParam(defaultValue = "30") int size) {
        return logs.list(target, page, size);
    }

    @GetMapping("/settings")
    @PreAuthorize("hasAuthority('SETTINGS_MANAGE')")
    public List<AdminDtos.SettingDto> settings() {
        return settings.list();
    }

    @PutMapping("/settings/{key}")
    @PreAuthorize("hasAuthority('SETTINGS_MANAGE')")
    public AdminDtos.SettingDto updateSetting(@AuthenticationPrincipal AppPrincipal me, @PathVariable String key,
                                              @Valid @RequestBody AdminDtos.UpdateSetting request) {
        return settings.update(me, key, request.value());
    }

    @GetMapping("/monitoring")
    @PreAuthorize("hasAuthority('MONITORING_VIEW')")
    public AdminDtos.SystemStatus monitoring() {
        return monitoring.status();
    }
}
