package com.wakacm.user;

import com.wakacm.role.Permission;
import org.springframework.stereotype.Component;

@Component
public class UserMapper {
    public UserDtos.Profile toProfile(User u) {
        return new UserDtos.Profile(u.getId(), u.getFirstName(), u.getLastName(), u.getPhone(), u.getEmail(),
                u.getRole().getName(), u.getRole().getPermissions().stream().map(Permission::getCode).sorted().toList(),
                u.isMustChangePassword(), u.getLanguage(), u.getTheme(), u.getHistoryRetentionDays(),
                u.getCreatedAt());
    }
}
