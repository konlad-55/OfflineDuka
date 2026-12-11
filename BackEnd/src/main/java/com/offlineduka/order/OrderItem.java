package com.offlineduka.order;
import com.offlineduka.product.Product;
import com.offlineduka.shop.Shop;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import java.math.BigDecimal;
import java.time.Instant;

@Entity @Table(name = "order_items") @Getter @Setter @NoArgsConstructor
public class OrderItem {
    @Id @Column(length = 36) private String id;
    @ManyToOne(optional = false) @JoinColumn(name = "shop_id") private Shop shop;
    @ManyToOne(optional = false) @JoinColumn(name = "order_id") private ShopOrder order;
    @ManyToOne(optional = false) @JoinColumn(name = "product_id") private Product product;
    @Column(name = "product_name", nullable = false) private String productName;
    private String unit;
    @Column(nullable = false, precision = 12, scale = 2) private BigDecimal quantity;
    @Column(name = "unit_price", nullable = false, precision = 12, scale = 2) private BigDecimal unitPrice;
    @Column(name = "created_at", nullable = false) private Instant createdAt;
    @Column(name = "updated_at", nullable = false) private Instant updatedAt;
    @Column(nullable = false) private boolean deleted;
}
