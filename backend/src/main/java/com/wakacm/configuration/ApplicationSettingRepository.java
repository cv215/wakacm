package com.wakacm.configuration;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ApplicationSettingRepository extends JpaRepository<ApplicationSetting, String> {
    List<ApplicationSetting> findByInternalFalseOrderByKey();
}
