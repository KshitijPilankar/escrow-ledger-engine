package com.example.escrow.otp;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;

import java.util.UUID;

/**
 * Who is asking. {@code id} lives in the browser's session, so a code answers only to the browser that asked
 * for it; {@code ip} caps how much of an address's allowance one machine can use.
 */
public record OtpRequester(String id, String ip) {

    private static final String ATTRIBUTE = "ESCROW_OTP_REQUESTER";

    /** For asking for a code: starts a session if there is none. */
    public static OtpRequester of(HttpServletRequest request) {
        HttpSession session = request.getSession(true);
        synchronized (session) {
            if (session.getAttribute(ATTRIBUTE) == null) {
                session.setAttribute(ATTRIBUTE, UUID.randomUUID().toString());
            }
        }
        return new OtpRequester((String) session.getAttribute(ATTRIBUTE), request.getRemoteAddr());
    }

    /** For checking a code: someone who never asked for one matches none. */
    public static OtpRequester existing(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        String id = session != null ? (String) session.getAttribute(ATTRIBUTE) : null;
        return new OtpRequester(id != null ? id : "", request.getRemoteAddr());
    }
}
