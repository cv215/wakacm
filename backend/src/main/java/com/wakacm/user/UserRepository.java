package com.wakacm.user;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

public interface UserRepository extends JpaRepository<User, Long> {
    /** Sans tenir compte des majuscules, comme l'ancienne base MySQL. */
    @EntityGraph(attributePaths = "role")
    @Query("select u from User u where lower(u.email) = lower(:email)")
    Optional<User> findByEmail(String email);

    @EntityGraph(attributePaths = {"role", "role.permissions"})
    @Query("select u from User u where u.id = :id")
    Optional<User> findWithPermissions(Long id);

    @Query("select count(u) > 0 from User u where lower(u.email) = lower(:email)")
    boolean existsByEmail(String email);

    boolean existsByPhone(String phone);

    boolean existsByPhoneAndIdNot(String phone, Long id);

    boolean existsByRoleName(String roleName);

    long countByCreatedAtAfter(Instant since);

    List<User> findByHistoryRetentionDaysIsNotNull();

    @EntityGraph(attributePaths = "role")
    @Query("""
            select u from User u where :q = '' or lower(u.email) like concat('%', :q, '%')
              or lower(concat(u.firstName, ' ', u.lastName)) like concat('%', :q, '%')
              or (:digits <> '' and replace(replace(u.phone, ' ', ''), '+', '') like concat('%', :digits, '%'))
            order by u.id desc""")
    Page<User> search(String q, String digits, Pageable pageable);

    @Modifying
    @Transactional
    @Query("update User u set u.lastLoginAt = :at where u.id = :id")
    void touchLastLogin(Long id, Instant at);
}
