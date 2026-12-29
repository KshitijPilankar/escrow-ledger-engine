package com.example.escrow.security;

import com.example.escrow.payment.RazorpayProperties;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * The password-free portfolio demo sign-in. Off unless {@code ESCROW_DEMO_LOGIN=true} (the dev profile
 * turns it on). It only ever opens the demo client and demo freelancer.
 */
@Component
public class DemoLogin {

    public static final String CLIENT_EMAIL = "client@escrow.test";
    public static final String FREELANCER_EMAIL = "freelancer@escrow.test";

    private final boolean enabled;

    public DemoLogin(@Value("${escrow.demo.login:false}") boolean enabled, RazorpayProperties razorpay) {
        this.enabled = enabled;
        // The demo workspace holds simulated money and anyone can open it.
        if (enabled && razorpay.enabled() && razorpay.mode() == RazorpayProperties.Mode.LIVE) {
            throw new IllegalStateException("The demo login is not allowed with live Razorpay keys");
        }
    }

    public boolean enabled() {
        return enabled;
    }
}
