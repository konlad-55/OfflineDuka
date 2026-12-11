package com.offlineduka.product;

import com.offlineduka.shop.Shop;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import java.math.BigDecimal;
import java.time.Instant;

@Entity @Table(name = "products") @Getter @Setter @NoArgsConstructor
public class Product {
    @Id @Column(length = 36) private String id;
    @ManyToOne(optional = false) @JoinColumn(name = "shop_id") private Shop shop;
    @Column(nullable = false) private String name;
    private String category; private String unit;
    @Column(name = "buying_price", precision = 12, scale = 2, nullable = false) private BigDecimal buyingPrice;
    @Column(name = "selling_price", precision = 12, scale = 2, nullable = false) private BigDecimal sellingPrice;
    @Column(precision = 12, scale = 2, nullable = false) private BigDecimal quantity;
    @Column(name = "reorder_level", precision = 12, scale = 2, nullable = false) private BigDecimal reorderLevel;
    @Column(name = "created_at", nullable = false) private Instant createdAt;
    @Column(name = "updated_at", nullable = false) private Instant updatedAt;
    @Column(nullable = false) private boolean deleted;
}
