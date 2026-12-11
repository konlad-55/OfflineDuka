package com.offlineduka.common;
import com.offlineduka.security.TokenUser;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
@Component public class CurrentUser {
    public TokenUser get() { Authentication authentication = SecurityContextHolder.getContext().getAuthentication(); if (authentication == null || !(authentication.getPrincipal() instanceof TokenUser user)) throw new AccessDeniedException("Not logged in"); return user; }
}
