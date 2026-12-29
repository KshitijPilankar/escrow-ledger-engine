package com.example.escrow.security;

import jakarta.servlet.http.HttpServletRequest;

/** The path filters must match on. */
final class RequestPaths {

    private RequestPaths() {
    }

    /**
     * The decoded, normalised path the servlet container routes by. {@code getRequestURI()} is what the client
     * typed, so {@code /%61pi/...} or {@code /api;x/...} would slip past a prefix check yet still reach the API.
     */
    static String of(HttpServletRequest request) {
        String pathInfo = request.getPathInfo();
        return pathInfo == null ? request.getServletPath() : request.getServletPath() + pathInfo;
    }
}
