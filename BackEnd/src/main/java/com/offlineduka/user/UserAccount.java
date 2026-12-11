package com.offlineduka.user;

import com.offlineduka.shop.Shop;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import java.time.Instant;

@Entity @Table(name = "users") @Getter @Setter @NoArgsConstructor
public class UserAccount {
    @Id @Column(length = 36) private String id;
    @ManyToOne(optional = false) @JoinColumn(name = "shop_id") private Shop shop;
    @Column(nullable = false) private String name;
    @Column(nullable = false, unique = true) private String phone;
    @Column(name = "password_hash", nullable = false) private String passwordHash;
    @Enumerated(EnumType.STRING) @Column(nullable = false) private Role role;
    @Column(name = "created_at", nullable = false) private Instant createdAt;
    @Column(name = "updated_at", nullable = false) private Instant updatedAt;
    @Column(nullable = false) private boolean deleted;
}
