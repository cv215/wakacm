package com.wakacm.landmark;

import com.wakacm.security.AppPrincipal;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class CategoryController {
    private final CategoryService service;

    @GetMapping("/api/v1/landmark-categories")
    public List<CategoryDtos.CategoryDto> active() {
        return service.active();
    }

    @GetMapping("/api/v1/admin/landmark-categories")
    @PreAuthorize("hasAuthority('CATEGORIES_MANAGE')")
    public List<CategoryDtos.CategoryDto> all() {
        return service.all();
    }

    @PostMapping("/api/v1/admin/landmark-categories")
    @PreAuthorize("hasAuthority('CATEGORIES_MANAGE')")
    @ResponseStatus(HttpStatus.CREATED)
    public CategoryDtos.CategoryDto create(@AuthenticationPrincipal AppPrincipal me,
                                           @Valid @RequestBody CategoryDtos.Edit edit) {
        return service.create(me, edit);
    }

    @PutMapping("/api/v1/admin/landmark-categories/{id}")
    @PreAuthorize("hasAuthority('CATEGORIES_MANAGE')")
    public CategoryDtos.CategoryDto update(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id,
                                           @Valid @RequestBody CategoryDtos.Edit edit) {
        return service.update(me, id, edit);
    }
}
