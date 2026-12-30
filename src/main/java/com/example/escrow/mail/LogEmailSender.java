package com.example.escrow.mail;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Used while {@code BREVO_API_KEY} is blank. Locally the whole message, code included, goes to the server log.
 * A deployed server must not do that: anyone who can read its logs could sign in as anyone.
 */
public class LogEmailSender implements EmailSender {

    private static final Logger log = LoggerFactory.getLogger(LogEmailSender.class);

    private final boolean showContent;

    public LogEmailSender(boolean showContent) {
        this.showContent = showContent;
    }

    @Override
    public void send(EmailMessage message) {
        if (showContent) {
            log.warn("\n===== EMAIL NOT SENT (no BREVO_API_KEY) =====\nTo: {}\nSubject: {}\n\n{}\n=============================================",
                    message.to(), message.subject(), message.text());
        } else {
            log.error("Email not sent: BREVO_API_KEY is not set");
        }
    }
}
