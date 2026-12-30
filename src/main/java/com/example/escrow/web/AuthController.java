package com.example.escrow.web;

import com.example.escrow.domain.User;
import com.example.escrow.domain.UserRole;
import com.example.escrow.otp.EmailOtpService;
import com.example.escrow.otp.OtpPurpose;
import com.example.escrow.otp.OtpRequester;
import com.example.escrow.security.LoginThrottle;
import com.example.escrow.security.SessionConstants;
import com.example.escrow.security.UserSession;
import com.example.escrow.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;

    private final EmailOtpService otps;
    private final LoginThrottle throttle;
    private final TransactionTemplate transaction;
    /** Off only in the tests, which register dozens of throwaway accounts. */
    private final boolean verifyEmail;

    public AuthController(AuthService authService, EmailOtpService otps, TransactionTemplate transaction,
                          LoginThrottle throttle,
                          @Value("${escrow.signup.verify-email:true}") boolean verifyEmail) {
        this.authService = authService;
        this.throttle = throttle;
        this.otps = otps;
        this.transaction = transaction;
        this.verifyEmail = verifyEmail;
    }

    public record RegisterRequest(
            @NotBlank(message = "Email is required") @Email(message = "Valid email is required") String email,
            @NotBlank(message = "Password is required") @Size(min = 8, max = 72, message = "Password must be 8-72 characters") String password,
            @NotBlank(message = "Full name is required") @Size(max = 120, message = "Full name must be at most 120 characters") String fullName,
            @NotNull(message = "Role is required") UserRole role,
            @Pattern(regexp = "\\d{6}", message = "Enter the 6-digit code") String otp) {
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

    public record LoginResponse(Long id, String email, String fullName, UserRole role, String csrfToken,
                                boolean needsRoleSelection) {
        static LoginResponse from(User user, String csrfToken) {
            return new LoginResponse(user.getId(), user.getEmail(), user.getFullName(), user.getRole(), csrfToken,
                    user.isNeedsRoleSelection());
        }
    }

    public record RoleRequest(String role) {
    }

    @PostMapping("/register")
    public ResponseEntity<UserSummary> register(@Valid @RequestBody RegisterRequest req,
                                                HttpServletRequest request) {
        User user;
        if (!verifyEmail) {
            user = authService.register(req.email(), req.password(), req.fullName(), req.role());
        } else {
            if (req.otp() == null) {
                throw ApiException.unprocessable("VALIDATION_ERROR", "Enter the 6-digit code");
            }
            long tokenId = otps.verify(req.email(), OtpPurpose.REGISTER, req.otp(),
                    OtpRequester.existing(request));
            // Together, so a refused registration does not use up the code
            user = transaction.execute(status -> {
                otps.claim(tokenId);
                return authService.register(req.email(), req.password(), req.fullName(), req.role());
            });
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(UserSummary.from(user));
    }

    @PostMapping("/login")
    public ResponseEntity<LoginResponse> login(@Valid @RequestBody LoginRequest req,
                                               HttpServletRequest request,
                                               HttpServletResponse response) {
        throttle.attempt(req.email());
        User user = authService.authenticate(req.email(), req.password());
        throttle.clear(req.email());

        String csrfToken = UserSession.start(request, user);
        response.setHeader(SessionConstants.CSRF_HEADER, csrfToken);

        return ResponseEntity.ok(LoginResponse.from(user, csrfToken));
    }

    /** Works once, for a new Google account. {@code SessionFilter} has already checked the session and CSRF token. */
    @PostMapping("/onboarding/role")
    public ResponseEntity<LoginResponse> chooseRole(@RequestBody RoleRequest req, HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        User user = authService.chooseRole((Long) session.getAttribute(SessionConstants.USER_ID), req.role());
        UserSession.refreshRole(user);
        return ResponseEntity.ok(LoginResponse.from(
                user, (String) session.getAttribute(SessionConstants.CSRF_TOKEN)));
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
                (String) session.getAttribute(SessionConstants.CSRF_TOKEN),
                Boolean.TRUE.equals(session.getAttribute(SessionConstants.NEEDS_ROLE_SELECTION))));
    }
}
