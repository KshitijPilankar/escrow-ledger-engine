package com.example.escrow.mail;

public interface EmailSender {

    /** Must not block on the network or throw: a caller's answer may not depend on whether mail went out. */
    void send(EmailMessage message);
}
