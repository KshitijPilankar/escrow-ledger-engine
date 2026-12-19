package com.example.escrow.web;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * Serves the React app (built by {@code frontend/} into {@code static/app/}) for client-side routes.
 *
 * <p>Only extension-less paths under {@code /app} are forwarded, so hashed assets such as
 * {@code /app/assets/index-1a2b.js} or {@code /app/fonts/inter-var.woff2} still go to the static resource
 * handler, and a missing asset stays a real 404. Spring's PathPatternParser does not allow {@code **}
 * before a capture, so deep links are matched level by level (up to four segments, which covers
 * routes like {@code /app/contracts/42/milestones/7}).
 *
 * <p>{@code /} redirects here ({@link UiController#home()}). The JSP routes ({@code /login}, {@code /dashboard}, {@code /inspector}, {@code /health-ui})
 * and every {@code /api/**} endpoint are untouched.
 */
@Controller
public class SpaForwardController {

    private static final String SPA_INDEX = "forward:/app/index.html";

    @GetMapping({
            "/app",
            "/app/",
            "/app/{a:[^\\.]*}",
            "/app/{a:[^\\.]*}/{b:[^\\.]*}",
            "/app/{a:[^\\.]*}/{b:[^\\.]*}/{c:[^\\.]*}",
            "/app/{a:[^\\.]*}/{b:[^\\.]*}/{c:[^\\.]*}/{d:[^\\.]*}"
    })
    public String forwardToSpa() {
        return SPA_INDEX;
    }
}
