package com.circleup.common;

/** The signed-in user, taken from a verified JWT. Use with @AuthenticationPrincipal. */
public record CurrentUser(long id, String name) {}
