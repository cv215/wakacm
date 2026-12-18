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
import org.springframework.jdbc.core.JdbcTemplate;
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
    static final String RESET_MARKER = "bootstrap.superadmin.reset";

    private final UserRepository users;
    private final RoleService roles;
    private final ApplicationSettingRepository settings;
    private final PasswordEncoder passwordEncoder;
    private final WakacmProperties properties;
    private final JdbcTemplate jdbc;

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (properties.superadmin().reset()) {
            reset();
        }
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

    /**
     * Secours activé par WAKACM_SUPERADMIN_RESET=true : le compte reprend le mot de passe initial, est réactivé et
     * débloqué. Il est créé s'il n'existe pas. La remise n'a lieu qu'une fois par couple adresse + mot de passe
     * initial : les redémarrages suivants (réveil du serveur) ne touchent plus au mot de passe choisi ensuite.
     */
    private void reset() {
        String password = checkedPassword();
        String email = AuthService.normalize(clean(properties.superadmin().email()));
        String done = email + ':' + password;
        ApplicationSetting marker = settings.findById(RESET_MARKER).orElseGet(ApplicationSetting::new);
        if (marker.getValue() != null && passwordEncoder.matches(done, marker.getValue())) {
            log.info("WAKACM_SUPERADMIN_RESET déjà appliqué pour ces identifiants : rien à faire. Vous pouvez retirer "
                    + "cette variable.");
            return;
        }
        marker.setKey(RESET_MARKER);
        marker.setValue(passwordEncoder.encode(done));
        marker.setDescription("Dernière remise à zéro du Super Administrateur");
        marker.setInternal(true);
        settings.save(marker);
        User user = users.findByEmail(email).orElse(null);
        if (user == null) {
            create();
            log.warn("WAKACM_SUPERADMIN_RESET : compte Super Administrateur créé. Retirez cette variable.");
            return;
        }
        user.setRole(roles.get(Role.SUPER_ADMIN));
        user.setPasswordHash(passwordEncoder.encode(password));
        user.setEnabled(true);
        user.setMustChangePassword(true);
        users.save(user);
        jdbc.update("DELETE FROM access_attempts");
        log.warn("WAKACM_SUPERADMIN_RESET : mot de passe du Super Administrateur remis à la valeur initiale et "
                + "blocages effacés. Retirez cette variable de l'hébergeur.");
    }

    /** Retire les espaces et guillemets souvent collés par erreur dans les variables de l'hébergeur. */
    static String clean(String value) {
        if (value == null) {
            return null;
        }
        String v = value.trim();
        if (v.length() >= 2 && (v.startsWith("\"") && v.endsWith("\"") || v.startsWith("'") && v.endsWith("'"))) {
            v = v.substring(1, v.length() - 1).trim();
        }
        return v;
    }

    private String checkedPassword() {
        String email = clean(properties.superadmin().email());
        String password = clean(properties.superadmin().initialPassword());
        if (email == null || email.isBlank() || password == null || password.isBlank()) {
            throw new IllegalStateException("Premier démarrage : définissez WAKACM_SUPERADMIN_EMAIL et "
                    + "WAKACM_SUPERADMIN_INITIAL_PASSWORD.");
        }
        if (!password.matches(UserDtos.PASSWORD)) {
            throw new IllegalStateException("WAKACM_SUPERADMIN_INITIAL_PASSWORD doit contenir au moins "
                    + "10 caractères, dont une lettre et un chiffre.");
        }
        return password;
    }

    private void create() {
        String email = clean(properties.superadmin().email());
        String password = checkedPassword();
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
