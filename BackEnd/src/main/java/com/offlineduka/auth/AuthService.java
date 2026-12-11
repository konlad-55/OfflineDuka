package com.offlineduka.auth;

import com.offlineduka.common.PhoneNumbers;
import com.offlineduka.security.JwtService;
import com.offlineduka.security.TokenUser;
import com.offlineduka.shop.Shop;
import com.offlineduka.shop.ShopRepository;
import com.offlineduka.user.Role;
import com.offlineduka.user.UserAccount;
import com.offlineduka.user.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import java.util.UUID;

@Service public class AuthService {
    private final ShopRepository shops; private final UserRepository users; private final PasswordEncoder passwords; private final JwtService jwt;
    public AuthService(ShopRepository shops, UserRepository users, PasswordEncoder passwords, JwtService jwt) { this.shops = shops; this.users = users; this.passwords = passwords; this.jwt = jwt; }
    @Transactional public AuthDtos.AuthResponse signup(AuthDtos.SignupRequest request) {
        String phone = PhoneNumbers.normalize(request.phone()); if (users.existsByPhone(phone)) throw new ResponseStatusException(HttpStatus.CONFLICT, "A user with this phone already exists");
        Instant now = Instant.now(); Shop shop = new Shop(); shop.setId(UUID.randomUUID().toString()); shop.setName(request.shopName().trim()); shop.setCreatedAt(now); shop.setUpdatedAt(now); shop = shops.save(shop);
        UserAccount user = new UserAccount(); user.setId(UUID.randomUUID().toString()); user.setShop(shop); user.setName(request.ownerName().trim()); user.setPhone(phone); user.setPasswordHash(passwords.encode(request.password())); user.setRole(Role.OWNER); user.setCreatedAt(now); user.setUpdatedAt(now); user = users.save(user);
        return response(user);
    }
    public AuthDtos.AuthResponse login(AuthDtos.LoginRequest request) {
        UserAccount user = users.findByPhoneAndDeletedFalse(PhoneNumbers.normalize(request.phone())).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid phone or password"));
        if (!passwords.matches(request.password(), user.getPasswordHash())) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid phone or password"); return response(user);
    }
    private AuthDtos.AuthResponse response(UserAccount user) { String token = jwt.create(new TokenUser(user.getId(), user.getShop().getId(), user.getRole())); return new AuthDtos.AuthResponse(token, new AuthDtos.UserResponse(user.getId(), user.getName(), user.getPhone(), user.getRole(), user.getShop().getName(), user.getName()), new AuthDtos.ShopResponse(user.getShop().getId(), user.getShop().getName())); }
}
