package com.wakacm.user;

import com.wakacm.auth.SessionService;
import com.wakacm.exception.BusinessException;
import com.wakacm.landmark.LandmarkService;
import com.wakacm.proof.LocationProofService;
import com.wakacm.report.ReportService;
import com.wakacm.role.Role;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class UserService {
    private final UserRepository users;
    private final UserMapper mapper;
    private final PasswordEncoder passwordEncoder;
    private final SessionService sessions;
    private final ReportService reports;
    private final LocationProofService proofs;
    private final LandmarkService landmarks;

    @Transactional(readOnly = true)
    public UserDtos.Profile profile(Long id) {
        return mapper.toProfile(load(id));
    }

    @Transactional
    public UserDtos.Profile update(Long id, UserDtos.UpdateProfile request) {
        User user = load(id);
        if (request.phone() != null) {
            if (users.existsByPhoneAndIdNot(request.phone(), id)) {
                throw BusinessException.conflict("PHONE_ALREADY_USED");
            }
            user.setPhone(request.phone());
        }
        user.setFirstName(request.firstName().trim());
        user.setLastName(request.lastName().trim());
        user.setLanguage(request.language());
        user.setTheme(request.theme());
        user.setHistoryRetentionDays(request.historyRetentionDays());
        return mapper.toProfile(user);
    }

    /** Change le mot de passe et ferme toutes les autres sessions. */
    @Transactional
    public void changePassword(Long id, Long currentSessionId, UserDtos.ChangePassword request) {
        User user = load(id);
        requirePassword(user, request.currentPassword());
        if (passwordEncoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw BusinessException.badRequest("PASSWORD_UNCHANGED");
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        user.setMustChangePassword(false);
        sessions.revokeOthers(id, currentSessionId);
    }

    /** Suppression définitive : trajets, favoris, sessions, signalements et photos partent avec le compte. */
    @Transactional
    public void delete(Long id, String password) {
        User user = load(id);
        requirePassword(user, password);
        if (Role.SUPER_ADMIN.equals(user.getRole().getName())) {
            throw BusinessException.forbidden("SUPER_ADMIN_PROTECTED");
        }
        reports.deletePhotosOf(id);
        landmarks.deletePhotosOf(id);
        proofs.deletePhotosOf(id);
        users.delete(user);
    }

    private void requirePassword(User user, String password) {
        if (!passwordEncoder.matches(password, user.getPasswordHash())) {
            throw BusinessException.badRequest("PASSWORD_INCORRECT");
        }
    }

    private User load(Long id) {
        return users.findWithPermissions(id).orElseThrow(() -> BusinessException.notFound("USER_NOT_FOUND"));
    }
}
