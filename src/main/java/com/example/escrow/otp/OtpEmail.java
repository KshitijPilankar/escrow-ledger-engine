package com.example.escrow.otp;

import com.example.escrow.mail.EmailMessage;

/** The one-time code email. Inline styles only: mail clients drop style sheets. */
final class OtpEmail {

    private OtpEmail() {
    }

    static EmailMessage compose(String to, OtpPurpose purpose, String code) {
        String subject = switch (purpose) {
            case LOGIN -> "Your Milestone Escrow sign-in code";
            case PASSWORD_RESET -> "Reset your Milestone Escrow password";
            case REGISTER -> "Confirm your email for Milestone Escrow";
        };
        String lead = switch (purpose) {
            case LOGIN -> "Use this code to sign in.";
            case PASSWORD_RESET -> "Use this code to set a new password.";
            case REGISTER -> "Use this code to finish creating your account.";
        };
        String note = "It works once and expires in " + EmailOtpService.TTL_MINUTES
                + " minutes. If you didn't ask for it, you can ignore this email. Never share this code.";

        String text = "Milestone Escrow\n\n" + lead + "\n\n" + code + "\n\n" + note + "\n";
        String html = """
                <!DOCTYPE html>
                <html><body style="margin:0;padding:32px 16px;background:#f4f4f7;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#18181b">
                <table role="presentation" width="100%%" cellpadding="0" cellspacing="0"><tr><td align="center">
                <table role="presentation" width="100%%" cellpadding="0" cellspacing="0" style="max-width:440px;background:#ffffff;border:1px solid #e4e4e7;border-radius:14px">
                <tr><td style="padding:28px 32px">
                <p style="margin:0 0 24px;font-size:15px;font-weight:700;color:#4f46e5">Milestone Escrow</p>
                <h1 style="margin:0 0 20px;font-size:20px;font-weight:600">%s</h1>
                <p style="margin:0 0 20px;padding:16px;background:#f4f4f7;border-radius:10px;text-align:center;font-family:Consolas,Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:8px">%s</p>
                <p style="margin:0;font-size:13px;line-height:1.6;color:#52525b">%s</p>
                </td></tr></table>
                </td></tr></table>
                </body></html>
                """.formatted(lead, code, note);
        return new EmailMessage(to, subject, html, text);
    }

    /** Sent instead of a sign-up code, so only the owner of the address learns that it is registered. */
    static EmailMessage alreadyRegistered(String to) {
        String lead = "You already have a Milestone Escrow account.";
        String note = "Someone, probably you, tried to create one with this address. Sign in instead, or use "
                + "\"Forgot password?\" on the sign-in page. If it wasn't you, nothing has changed.";
        String html = "<!DOCTYPE html><html><body style=\"font-family:Arial,sans-serif;color:#18181b\">"
                + "<p style=\"font-weight:700;color:#4f46e5\">Milestone Escrow</p><p>" + lead + "</p><p>" + note
                + "</p></body></html>";
        return new EmailMessage(to, lead, html, "Milestone Escrow\n\n" + lead + "\n\n" + note + "\n");
    }
}
