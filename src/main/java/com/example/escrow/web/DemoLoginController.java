package com.example.escrow.web;

import com.example.escrow.domain.User;
import com.example.escrow.domain.UserRole;
import com.example.escrow.security.DemoLogin;
import com.example.escrow.security.SessionConstants;
import com.example.escrow.security.UserSession;
import com.example.escrow.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Signs visitors into a demo account by role, so no password ever reaches the browser. */
@RestController
@RequestMapping("/api/auth/demo")
public class DemoLoginController {

    /** {@code login}: the demo sign-in is on. {@code devTools}: the dev-only presenter endpoints exist. */
    public record DemoStatus(boolean login, boolean devTools) {
    }

    public record DemoRequest(String role) {
    }

    private final DemoLogin demoLogin;
    private final AuthService authService;
    private final Environment environment;

    public DemoLoginController(DemoLogin demoLogin, AuthService authService, Environment environment) {
        this.demoLogin = demoLogin;
        this.authService = authService;
        this.environment = environment;
    }

    @GetMapping
    public DemoStatus status() {
        return new DemoStatus(demoLogin.enabled(), environment.acceptsProfiles(Profiles.of("dev")));
    }

    @PostMapping
    public AuthController.LoginResponse signIn(@RequestBody DemoRequest body,
                                               HttpServletRequest request,
                                               HttpServletResponse response) {
        if (!demoLogin.enabled()) {
            throw ApiException.notFound("DEMO_DISABLED", "The demo is not switched on");
        }
        User user = switch (body.role() == null ? "" : body.role()) {
            case "CLIENT" -> authService.demoUser(DemoLogin.CLIENT_EMAIL, UserRole.CLIENT);
            case "FREELANCER" -> authService.demoUser(DemoLogin.FREELANCER_EMAIL, UserRole.FREELANCER);
            default -> throw ApiException.forbidden("FORBIDDEN", "The demo offers Client and Freelancer only");
        };
        String csrfToken = UserSession.start(request, user);
        response.setHeader(SessionConstants.CSRF_HEADER, csrfToken);
        return AuthController.LoginResponse.from(user, csrfToken);
    }
}
