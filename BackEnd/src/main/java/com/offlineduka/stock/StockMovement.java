package com.offlineduka.stock;
import com.offlineduka.product.Product;
import com.offlineduka.shop.Shop;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import java.math.BigDecimal;
import java.time.Instant;
@Entity @Table(name = "stock_movements") @Getter @Setter @NoArgsConstructor
public class StockMovement {
    @Id @Column(length = 36) private String id;
    @ManyToOne(optional = false) @JoinColumn(name = "shop_id") private Shop shop;
    @ManyToOne(optional = false) @JoinColumn(name = "product_id") private Product product;
    @Enumerated(EnumType.STRING) @Column(nullable = false) private MovementType type;
    @Column(name = "reference_id") private String referenceId;
    @Column(name = "quantity_change", nullable = false, precision = 12, scale = 2) private BigDecimal quantityChange;
    @Column(name = "created_at", nullable = false) private Instant createdAt;
    @Column(name = "updated_at", nullable = false) private Instant updatedAt;
    @Column(nullable = false) private boolean deleted;
}
