package com.example.escrow.mail;

/** One transactional email, in both forms a mail client may pick. */
public record EmailMessage(String to, String subject, String html, String text) {
}
