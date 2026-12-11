package com.offlineduka.security;

import com.offlineduka.user.Role;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;

@Service
public class JwtService {
    private final SecretKey key;
    private final long expiryHours;
    public JwtService(@Value("${app.jwt.secret}") String secret, @Value("${app.jwt.expiry-hours}") long expiryHours) {
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8)); this.expiryHours = expiryHours;
    }
    public String create(TokenUser user) {
        Instant now = Instant.now();
        return Jwts.builder().subject(user.id()).claim("shopId", user.shopId()).claim("role", user.role().name())
                .issuedAt(Date.from(now)).expiration(Date.from(now.plus(expiryHours, ChronoUnit.HOURS))).signWith(key).compact();
    }
    public TokenUser read(String token) {
        Claims claims = Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload();
        return new TokenUser(claims.getSubject(), claims.get("shopId", String.class), Role.valueOf(claims.get("role", String.class)));
    }
}
