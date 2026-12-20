package com.example.escrow.security;

public final class SessionConstants {

    public static final String USER_ID = "ESCROW_USER_ID";
    public static final String USER_EMAIL = "ESCROW_USER_EMAIL";
    public static final String USER_ROLE = "ESCROW_USER_ROLE";
    public static final String USER_NAME = "ESCROW_USER_NAME";
    public static final String NEEDS_ROLE_SELECTION = "ESCROW_NEEDS_ROLE_SELECTION";
    public static final String CSRF_TOKEN = "ESCROW_CSRF_TOKEN";

    public static final String CSRF_HEADER = "X-CSRF-Token";
    public static final String CSRF_PARAM = "_csrf";

    private SessionConstants() {
    }
}
