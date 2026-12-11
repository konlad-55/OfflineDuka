package com.offlineduka.forecast;
import com.offlineduka.product.Product;
import com.offlineduka.shop.Shop;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import java.math.BigDecimal;
import java.time.Instant;
@Entity @Table(name = "recommendations") @Getter @Setter @NoArgsConstructor
public class Recommendation {
    @Id @Column(length = 36) private String id;
    @ManyToOne(optional = false) @JoinColumn(name = "shop_id") private Shop shop;
    @ManyToOne(optional = false) @JoinColumn(name = "product_id") private Product product;
    @Column(name = "expected_demand_2_weeks", nullable = false) private BigDecimal expectedDemand2Weeks;
    @Column(name = "suggested_reorder_qty", nullable = false) private BigDecimal suggestedReorderQty;
    @Column(nullable = false) private String method;
    @Column(name = "created_at", nullable = false) private Instant createdAt;
    @Column(name = "updated_at", nullable = false) private Instant updatedAt;
    @Column(nullable = false) private boolean deleted;
}
