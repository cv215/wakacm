package com.wakacm.configuration;

import com.wakacm.exception.BusinessException;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ApplicationSettingService {
    private final ApplicationSettingRepository repository;

    @Transactional(readOnly = true)
    public int getInt(String key, int fallback) {
        return repository.findById(key).map(s -> Integer.parseInt(s.getValue())).orElse(fallback);
    }

    @Transactional(readOnly = true)
    public List<ApplicationSetting> listEditable() {
        return repository.findByInternalFalseOrderByKey();
    }

    /** Tous les réglages modifiables sont des entiers positifs. */
    @Transactional
    public ApplicationSetting update(String key, int value) {
        ApplicationSetting setting = repository.findById(key)
                .filter(s -> !s.isInternal())
                .orElseThrow(() -> BusinessException.notFound("SETTING_NOT_FOUND"));
        if (value < 1 || value > 10_000) {
            throw BusinessException.badRequest("SETTING_VALUE_INVALID");
        }
        setting.setValue(Integer.toString(value));
        return setting;
    }
}
