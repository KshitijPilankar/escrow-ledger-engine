package com.example.escrow.web;

import com.example.escrow.security.SessionConstants;
import com.example.escrow.settings.SettingsService;
import com.example.escrow.settings.SettingsUpdate;
import com.example.escrow.settings.UserSettings;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** The signed-in user's own settings. There is no way to name another user. */
@RestController
@RequestMapping("/api/settings")
public class SettingsController {

    private final SettingsService settingsService;

    public SettingsController(SettingsService settingsService) {
        this.settingsService = settingsService;
    }

    @GetMapping
    public UserSettings get(HttpServletRequest request) {
        return settingsService.get(currentUserId(request));
    }

    @PutMapping
    public UserSettings save(@RequestBody SettingsUpdate update, HttpServletRequest request) {
        return settingsService.save(currentUserId(request), update);
    }

    @DeleteMapping
    public UserSettings reset(HttpServletRequest request) {
        long userId = currentUserId(request);
        settingsService.reset(userId);
        return settingsService.get(userId);
    }

    private long currentUserId(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session == null || session.getAttribute(SessionConstants.USER_ID) == null) {
            throw ApiException.unauthorized("UNAUTHORIZED", "Authentication required");
        }
        return (Long) session.getAttribute(SessionConstants.USER_ID);
    }
}
