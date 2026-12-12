package com.example.escrow.web;

import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class HealthUiController {

    @GetMapping("/health-ui")
    public String healthUi(Model model) {
        model.addAttribute("statusMessage", "Milestone Escrow JSP + JSTL OK");
        return "health-ui";
    }
}
