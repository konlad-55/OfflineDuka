package com.offlineduka.auth;

import com.offlineduka.user.Role;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;

public final class AuthDtos {
    private AuthDtos() { }
    public record SignupRequest(@JsonAlias("shop_name") @NotBlank String shopName, @JsonAlias("owner_name") @NotBlank String ownerName, @NotBlank String phone, @NotBlank @Size(min = 6) String password) { }
    public record LoginRequest(@NotBlank String phone, @NotBlank String password) { }
    public record UserResponse(String id, String name, String phone, Role role, @JsonProperty("shop_name") String shopName, @JsonProperty("owner_name") String ownerName) { }
    public record ShopResponse(String id, String name) { }
    public record AuthResponse(String token, UserResponse user, ShopResponse shop) { }
}
