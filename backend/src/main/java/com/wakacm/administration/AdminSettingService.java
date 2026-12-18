package com.wakacm.administration;

import com.wakacm.configuration.ApplicationSetting;
import com.wakacm.configuration.ApplicationSettingService;
import com.wakacm.security.AppPrincipal;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AdminSettingService {
    private final ApplicationSettingService settings;
    private final AdminLogService adminLog;

    public List<AdminDtos.SettingDto> list() {
        return settings.listEditable().stream().map(this::toDto).toList();
    }

    @Transactional
    public AdminDtos.SettingDto update(AppPrincipal actor, String key, int value) {
        ApplicationSetting setting = settings.update(key, value);
        adminLog.record(actor, "SETTING_UPDATED", "setting:" + key, Integer.toString(value));
        return toDto(setting);
    }

    private AdminDtos.SettingDto toDto(ApplicationSetting s) {
        return new AdminDtos.SettingDto(s.getKey(), Integer.parseInt(s.getValue()), s.getDescription());
    }
}
