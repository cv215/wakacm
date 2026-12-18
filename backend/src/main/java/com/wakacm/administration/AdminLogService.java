package com.wakacm.administration;

import com.wakacm.common.PageResponse;
import com.wakacm.security.AppPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Journal des actions sensibles, écrit dans la même transaction que l'action. */
@Service
@RequiredArgsConstructor
public class AdminLogService {
    private final AdminLogRepository repository;

    @Transactional(propagation = Propagation.MANDATORY)
    public void record(AppPrincipal actor, String action, String target, String detail) {
        AdminLog entry = new AdminLog();
        entry.setActorId(actor.id());
        entry.setActorEmail(actor.email());
        entry.setAction(action);
        entry.setTarget(target);
        entry.setDetail(detail == null ? null : detail.substring(0, Math.min(1000, detail.length())));
        repository.save(entry);
    }

    @Transactional(readOnly = true)
    public PageResponse<AdminDtos.LogDto> list(String target, int page, int size) {
        return PageResponse.of(repository.search(target, PageResponse.request(page, size)), l -> new AdminDtos.LogDto(
                l.getId(), l.getActorEmail(), l.getAction(), l.getTarget(), l.getDetail(), l.getCreatedAt()));
    }
}
