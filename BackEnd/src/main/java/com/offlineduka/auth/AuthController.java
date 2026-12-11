package com.offlineduka.auth;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
@RestController @RequestMapping("/api/auth") public class AuthController {
    private final AuthService service; public AuthController(AuthService service) { this.service = service; }
    @PostMapping("/signup") @ResponseStatus(HttpStatus.CREATED) public AuthDtos.AuthResponse signup(@Valid @RequestBody AuthDtos.SignupRequest request) { return service.signup(request); }
    @PostMapping("/login") public AuthDtos.AuthResponse login(@Valid @RequestBody AuthDtos.LoginRequest request) { return service.login(request); }
}
