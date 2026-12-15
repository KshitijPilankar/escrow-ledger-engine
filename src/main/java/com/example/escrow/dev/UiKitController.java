package com.example.escrow.dev;

import com.example.escrow.security.SessionConstants;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * Showroom for the UI primitives, every one in all its states. Dev profile only: with the profile off this
 * bean does not exist, so /dev/ui-kit is a 404 in production. No data is read or written.
 */
@Controller
@Profile("dev")
public class UiKitController {

    @GetMapping("/dev/ui-kit")
    public String uiKit(HttpServletRequest request, Model model) {
        HttpSession session = request.getSession(false);
        if (session != null && session.getAttribute(SessionConstants.USER_ID) != null) {
            model.addAttribute("currentUserId", session.getAttribute(SessionConstants.USER_ID));
            model.addAttribute("currentUserEmail", session.getAttribute(SessionConstants.USER_EMAIL));
            model.addAttribute("currentUserName", session.getAttribute(SessionConstants.USER_NAME));
            model.addAttribute("currentUserRole", session.getAttribute(SessionConstants.USER_ROLE));
            model.addAttribute("csrfToken", session.getAttribute(SessionConstants.CSRF_TOKEN));
        }
        model.addAttribute("isDevProfile", true);
        model.addAttribute("pageTitle", "UI kit");
        return "ui-kit";
    }
}
