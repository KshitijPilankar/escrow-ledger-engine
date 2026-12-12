package com.example.escrow.web;

import com.example.escrow.domain.User;
import com.example.escrow.domain.UserRole;
import com.example.escrow.security.SessionConstants;
import com.example.escrow.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.security.SecureRandom;
import java.util.Base64;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    public record RegisterRequest(
            @NotBlank(message = "Email is required") @Email(message = "Valid email is required") String email,
            @NotBlank(message = "Password is required") @Size(min = 8, max = 72, message = "Password must be 8-72 characters") String password,
            @NotBlank(message = "Full name is required") @Size(max = 120, message = "Full name must be at most 120 characters") String fullName,
            @NotNull(message = "Role is required") UserRole role) {
    }

    public record LoginRequest(
            @NotBlank(message = "Email is required") @Email(message = "Valid email is required") String email,
            @NotBlank(message = "Password is required") String password) {
    }

    public record UserSummary(Long id, String email, String fullName, UserRole role) {
        static UserSummary from(User user) {
            return new UserSummary(user.getId(), user.getEmail(), user.getFullName(), user.getRole());
        }
    }

    public record LoginResponse(Long id, String email, String fullName, UserRole role, String csrfToken) {
    }

    @PostMapping("/register")
    public ResponseEntity<UserSummary> register(@Valid @RequestBody RegisterRequest req) {
        User user = authService.register(req.email(), req.password(), req.fullName(), req.role());
        return ResponseEntity.status(HttpStatus.CREATED).body(UserSummary.from(user));
    }

    @PostMapping("/login")
    public ResponseEntity<LoginResponse> login(@Valid @RequestBody LoginRequest req,
                                               HttpServletRequest request,
                                               HttpServletResponse response) {
        User user = authService.authenticate(req.email(), req.password());

        // Rotate session ID on login to prevent session fixation
        HttpSession existing = request.getSession(false);
        if (existing != null) {
            existing.invalidate();
        }
        HttpSession session = request.getSession(true);

        String csrfToken = generateCsrfToken();
        session.setAttribute(SessionConstants.USER_ID, user.getId());
        session.setAttribute(SessionConstants.USER_EMAIL, user.getEmail());
        session.setAttribute(SessionConstants.USER_ROLE, user.getRole().name());
        session.setAttribute(SessionConstants.USER_NAME, user.getFullName());
        session.setAttribute(SessionConstants.CSRF_TOKEN, csrfToken);

        response.setHeader(SessionConstants.CSRF_HEADER, csrfToken);

        return ResponseEntity.ok(new LoginResponse(
                user.getId(), user.getEmail(), user.getFullName(), user.getRole(), csrfToken));
    }

    @PostMapping("/logout")
    public ResponseEntity<Map<String, String>> logout(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }
        return ResponseEntity.ok(Map.of("status", "logged_out"));
    }

    @GetMapping("/me")
    public ResponseEntity<LoginResponse> me(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session == null || session.getAttribute(SessionConstants.USER_ID) == null) {
            throw ApiException.unauthorized("UNAUTHORIZED", "Authentication required");
        }
        return ResponseEntity.ok(new LoginResponse(
                (Long) session.getAttribute(SessionConstants.USER_ID),
                (String) session.getAttribute(SessionConstants.USER_EMAIL),
                (String) session.getAttribute(SessionConstants.USER_NAME),
                UserRole.valueOf((String) session.getAttribute(SessionConstants.USER_ROLE)),
                (String) session.getAttribute(SessionConstants.CSRF_TOKEN)));
    }

    private String generateCsrfToken() {
        byte[] bytes = new byte[32];
        SECURE_RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}
