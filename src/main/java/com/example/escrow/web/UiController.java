package com.example.escrow.web;

import com.example.escrow.domain.UserRole;
import com.example.escrow.security.SessionConstants;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;

import java.util.Arrays;

@Controller
public class UiController {

    private final Environment environment;

    public UiController(Environment environment) {
        this.environment = environment;
    }

    @GetMapping("/")
    public String home(HttpServletRequest request, Model model) {
        if (isAuthenticated(request)) {
            return "redirect:/dashboard";
        }
        model.addAttribute("isDevProfile", isDevProfile());
        return "landing";
    }

    @GetMapping("/login")
    public String login(HttpServletRequest request, Model model) {
        if (isAuthenticated(request)) {
            return "redirect:/dashboard";
        }
        model.addAttribute("authMode", "login");
        model.addAttribute("pageTitle", "Sign In");
        model.addAttribute("isDevProfile", isDevProfile());
        return "auth";
    }

    @GetMapping("/register")
    public String register(HttpServletRequest request, Model model) {
        if (isAuthenticated(request)) {
            return "redirect:/dashboard";
        }
        model.addAttribute("authMode", "register");
        model.addAttribute("pageTitle", "Create Account");
        model.addAttribute("isDevProfile", isDevProfile());
        return "auth";
    }

    @GetMapping("/dashboard")
    public String dashboard(HttpServletRequest request, Model model) {
        HttpSession session = validSession(request);
        if (session == null) {
            return "redirect:/login";
        }
        populateUserModel(session, model, "dashboard", "Dashboard");
        return "dashboard";
    }

    @GetMapping("/inspector")
    public String inspector(HttpServletRequest request, Model model) {
        HttpSession session = validSession(request);
        if (session == null) {
            return "redirect:/login";
        }
        String role = (String) session.getAttribute(SessionConstants.USER_ROLE);
        if (UserRole.ARBITRATOR.name().equals(role)) {
            return "redirect:/dashboard";
        }
        populateUserModel(session, model, "inspector", "Ledger & Audit Inspector");
        return "inspector";
    }

    private void populateUserModel(HttpSession session, Model model, String activePage, String pageTitle) {
        model.addAttribute("currentUserId", session.getAttribute(SessionConstants.USER_ID));
        model.addAttribute("currentUserEmail", session.getAttribute(SessionConstants.USER_EMAIL));
        model.addAttribute("currentUserName", session.getAttribute(SessionConstants.USER_NAME));
        model.addAttribute("currentUserRole", session.getAttribute(SessionConstants.USER_ROLE));
        model.addAttribute("csrfToken", session.getAttribute(SessionConstants.CSRF_TOKEN));
        model.addAttribute("isDevProfile", isDevProfile());
        model.addAttribute("activePage", activePage);
        model.addAttribute("pageTitle", pageTitle);
    }

    private HttpSession validSession(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session == null || session.getAttribute(SessionConstants.USER_ID) == null) {
            return null;
        }
        return session;
    }

    private boolean isAuthenticated(HttpServletRequest request) {
        return validSession(request) != null;
    }

    private boolean isDevProfile() {
        return Arrays.asList(environment.getActiveProfiles()).contains("dev");
    }
}
