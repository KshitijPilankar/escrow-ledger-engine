package com.example.escrow.web;

import com.example.escrow.domain.User;
import com.example.escrow.otp.EmailOtpService;
import com.example.escrow.otp.OtpPurpose;
import com.example.escrow.security.SessionConstants;
import com.example.escrow.security.UserSession;
import com.example.escrow.service.PasswordService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** Sign-in by emailed code, and resetting or changing the password. */
@RestController
@RequestMapping("/api/auth")
public class EmailAuthController {

    private static final String LENGTH = "Password must be 8-72 characters";

    public record OtpRequest(
            @NotBlank(message = "Email is required") @Email(message = "Valid email is required")
            @Size(max = 254, message = "Valid email is required") String email,
            @NotNull(message = "Purpose is required") OtpPurpose purpose) {
    }

    public record OtpLoginRequest(
            @NotBlank(message = "Email is required") @Email(message = "Valid email is required") String email,
            @NotNull(message = "Enter the 6-digit code")
            @Pattern(regexp = "\\d{6}", message = "Enter the 6-digit code") String otp) {
    }

    public record ResetRequest(
            @NotBlank(message = "Email is required") @Email(message = "Valid email is required") String email,
            @NotNull(message = "Enter the 6-digit code")
            @Pattern(regexp = "\\d{6}", message = "Enter the 6-digit code") String otp,
            @NotBlank(message = "Password is required") @Size(min = 8, max = 72, message = LENGTH) String newPassword) {
    }

    public record ChangeRequest(
            @NotBlank(message = "Current password is required") String currentPassword,
            @NotBlank(message = "Password is required") @Size(min = 8, max = 72, message = LENGTH) String newPassword) {
    }

    private final EmailOtpService otps;
    private final PasswordService passwords;

    public EmailAuthController(EmailOtpService otps, PasswordService passwords) {
        this.otps = otps;
        this.passwords = passwords;
    }

    /** The same answer whether or not the account exists, is active, or is cooling down. */
    @PostMapping("/otp/request")
    public Map<String, String> requestCode(@Valid @RequestBody OtpRequest req) {
        otps.request(req.email(), req.purpose());
        return Map.of("message", "If an account exists for that email, a 6-digit code is on its way.");
    }

    @PostMapping("/otp/login")
    public AuthController.LoginResponse login(@Valid @RequestBody OtpLoginRequest req,
                                              HttpServletRequest request,
                                              HttpServletResponse response) {
        User user = otps.signIn(req.email(), req.otp());
        String csrfToken = UserSession.start(request, user);
        response.setHeader(SessionConstants.CSRF_HEADER, csrfToken);
        return AuthController.LoginResponse.from(user, csrfToken);
    }

    @PostMapping("/password/reset")
    public Map<String, String> reset(@Valid @RequestBody ResetRequest req) {
        // Whoever was signed in with the old password is signed out
        UserSession.endAll(passwords.reset(req.email(), req.otp(), req.newPassword()));
        return Map.of("status", "password_reset");
    }

    /** {@code SessionFilter} has already checked the session and CSRF token. */
    @PostMapping("/password/change")
    public Map<String, String> change(@Valid @RequestBody ChangeRequest req, HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        Long userId = (Long) session.getAttribute(SessionConstants.USER_ID);
        passwords.change(userId, req.currentPassword(), req.newPassword());
        UserSession.endOthers(userId, session.getId());
        return Map.of("status", "password_changed");
    }
}
