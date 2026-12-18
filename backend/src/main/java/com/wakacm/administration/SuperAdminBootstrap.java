package com.wakacm.administration;

import com.wakacm.auth.AuthService;
import com.wakacm.configuration.ApplicationSetting;
import com.wakacm.configuration.ApplicationSettingRepository;
import com.wakacm.configuration.WakacmProperties;
import com.wakacm.role.Role;
import com.wakacm.role.RoleService;
import com.wakacm.user.User;
import com.wakacm.user.UserDtos;
import com.wakacm.user.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Création unique du Super Administrateur au premier démarrage. Une fois l'opération faite, un marqueur
 * en base désactive définitivement le mécanisme, même si le compte est modifié ensuite.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class SuperAdminBootstrap implements ApplicationRunner {
    static final String MARKER = "bootstrap.superadmin.completed";

    private final UserRepository users;
    private final RoleService roles;
    private final ApplicationSettingRepository settings;
    private final PasswordEncoder passwordEncoder;
    private final WakacmProperties properties;

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (settings.existsById(MARKER)) {
            return;
        }
        if (!users.existsByRoleName(Role.SUPER_ADMIN)) {
            create();
        }
        ApplicationSetting marker = new ApplicationSetting();
        marker.setKey(MARKER);
        marker.setValue("true");
        marker.setDescription("Création initiale du Super Administrateur effectuée");
        marker.setInternal(true);
        settings.save(marker);
    }

    private void create() {
        String email = properties.superadmin().email();
        String password = properties.superadmin().initialPassword();
        if (email == null || email.isBlank() || password == null || password.isBlank()) {
            throw new IllegalStateException("Premier démarrage : définissez WAKACM_SUPERADMIN_EMAIL et "
                    + "WAKACM_SUPERADMIN_INITIAL_PASSWORD.");
        }
        if (!password.matches(UserDtos.PASSWORD)) {
            throw new IllegalStateException("WAKACM_SUPERADMIN_INITIAL_PASSWORD doit contenir au moins "
                    + "10 caractères, dont une lettre et un chiffre.");
        }
        User user = new User();
        user.setFirstName("Super");
        user.setLastName("Administrateur");
        user.setEmail(AuthService.normalize(email));
        user.setPasswordHash(passwordEncoder.encode(password));
        user.setRole(roles.get(Role.SUPER_ADMIN));
        user.setMustChangePassword(true);
        users.save(user);
        log.info("Compte Super Administrateur créé. Changement de mot de passe exigé à la première connexion.");
    }
}
