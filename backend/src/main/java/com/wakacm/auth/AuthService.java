package com.wakacm.auth;

import com.wakacm.common.Tokens;
import com.wakacm.exception.BusinessException;
import com.wakacm.notification.MailService;
import com.wakacm.role.Role;
import com.wakacm.role.RoleService;
import com.wakacm.user.User;
import com.wakacm.user.UserRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AuthService {
    static final String LOGIN = "login";
    private static final Duration RESET_LIFETIME = Duration.ofMinutes(15);
    /** Avec un code à 6 chiffres, 5 essais laissent une chance sur 200 000 de deviner. */
    private static final int RESET_TRIES = 5;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository users;
    private final RoleService roles;
    private final PasswordEncoder passwordEncoder;
    private final AttemptGuard attempts;
    private final SessionService sessions;
    private final PasswordResetTokenRepository resetTokens;
    private final MailService mail;

    /** Empreinte factice : rend le temps de réponse identique que le compte existe ou non. */
    private volatile String dummyHash;

    @Transactional
    public Long register(AuthDtos.Register request) {
        String email = normalize(request.email());
        if (users.existsByEmail(email)) {
            throw BusinessException.conflict("EMAIL_ALREADY_USED");
        }
        if (users.existsByPhone(request.phone())) {
            throw BusinessException.conflict("PHONE_ALREADY_USED");
        }
        User user = new User();
        user.setFirstName(request.firstName().trim());
        user.setLastName(request.lastName().trim());
        user.setPhone(request.phone());
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setRole(roles.get(Role.USER));
        user.setLanguage(request.language() == null ? "fr" : request.language());
        return users.save(user).getId();
    }

    public Long authenticate(AuthDtos.Login request) {
        Optional<User> found = users.findByEmail(normalize(request.email()));
        if (found.isEmpty()) {
            passwordEncoder.matches(request.password(), dummyHash());
            throw BusinessException.unauthorized("INVALID_CREDENTIALS");
        }
        User user = found.get();
        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw BusinessException.unauthorized("INVALID_CREDENTIALS");
        }
        if (!user.isEnabled()) {
            throw BusinessException.forbidden("ACCOUNT_DISABLED");
        }
        users.touchLastLogin(user.getId(), Instant.now());
        return user.getId();
    }

    /** Seul e-mail envoyé par WAKACM. Réponse identique que l'adresse existe ou non ; le code n'est jamais journalisé. */
    @Transactional
    public void forgotPassword(String rawEmail) {
        users.findByEmail(normalize(rawEmail)).filter(User::isEnabled).ifPresent(user -> {
            resetTokens.deleteByUserId(user.getId());
            resetTokens.flush();
            String code = "%06d".formatted(RANDOM.nextInt(1_000_000));
            PasswordResetToken entity = new PasswordResetToken();
            entity.setUserId(user.getId());
            entity.setTokenHash(codeHash(user.getId(), code));
            entity.setExpiresAt(Instant.now().plus(RESET_LIFETIME));
            resetTokens.save(entity);
            mail.sendPasswordResetCode(user.getEmail(), user.getFirstName(), user.getLanguage(), code);
        });
    }

    /** Vérifie le code avant de demander le nouveau mot de passe ; un essai raté est compté. */
    @Transactional(noRollbackFor = BusinessException.class)
    public void verifyResetCode(AuthDtos.ResetCode request) {
        check(request.email(), request.code());
    }

    @Transactional(noRollbackFor = BusinessException.class)
    public void resetPassword(AuthDtos.ResetPassword request) {
        PasswordResetToken token = check(request.email(), request.code());
        User user = users.findById(token.getUserId()).orElseThrow();
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setMustChangePassword(false);
        // Le lien reçu par e-mail prouve que c'est bien le titulaire : il n'a plus à attendre.
        attempts.succeeded(LOGIN, user.getEmail());
        token.setUsedAt(Instant.now());
        sessions.revokeOthers(user.getId(), null);
    }

    /** Un compte inconnu et un code expiré donnent la même réponse. */
    private PasswordResetToken check(String email, String code) {
        PasswordResetToken token = users.findByEmail(normalize(email))
                .flatMap(user -> resetTokens.findFirstByUserIdOrderByIdDesc(user.getId()))
                .filter(t -> t.getUsedAt() == null && t.getExpiresAt().isAfter(Instant.now())
                        && t.getFailures() < RESET_TRIES)
                .orElseThrow(() -> BusinessException.badRequest("RESET_CODE_EXPIRED"));
        boolean right = MessageDigest.isEqual(token.getTokenHash().getBytes(StandardCharsets.UTF_8),
                codeHash(token.getUserId(), code).getBytes(StandardCharsets.UTF_8));
        if (!right) {
            token.setFailures(token.getFailures() + 1);
            throw BusinessException.badRequest(token.getFailures() < RESET_TRIES ? "RESET_CODE_INVALID"
                    : "RESET_CODE_EXPIRED");
        }
        return token;
    }

    /** Le compte entre dans l'empreinte : deux comptes peuvent recevoir le même code. */
    static String codeHash(Long userId, String code) {
        return Tokens.hash(userId + ":" + code);
    }

    public static String normalize(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }

    private String dummyHash() {
        if (dummyHash == null) {
            dummyHash = passwordEncoder.encode(Tokens.generate());
        }
        return dummyHash;
    }
}
