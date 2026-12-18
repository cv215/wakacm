package com.wakacm.featuremanagement;

import com.wakacm.exception.BusinessException;
import com.wakacm.security.AppPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;

@Component
@RequiredArgsConstructor
public class FeatureInterceptor implements HandlerInterceptor {
    private final FeatureService features;

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if (handler instanceof HandlerMethod method) {
            RequiresFeature required = AnnotatedElementUtils.findMergedAnnotation(method.getMethod(),
                    RequiresFeature.class);
            if (required == null) {
                required = AnnotatedElementUtils.findMergedAnnotation(method.getBeanType(), RequiresFeature.class);
            }
            if (required != null && !features.isActive(required.value(), principal())) {
                throw BusinessException.forbidden("FEATURE_DISABLED");
            }
        }
        return true;
    }

    private AppPrincipal principal() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getPrincipal() instanceof AppPrincipal p ? p : null;
    }
}
