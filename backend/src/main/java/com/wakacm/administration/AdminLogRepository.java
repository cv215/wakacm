package com.wakacm.administration;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface AdminLogRepository extends JpaRepository<AdminLog, Long> {
    @Query("select l from AdminLog l where :target is null or l.target = :target order by l.id desc")
    Page<AdminLog> search(String target, Pageable pageable);
}
