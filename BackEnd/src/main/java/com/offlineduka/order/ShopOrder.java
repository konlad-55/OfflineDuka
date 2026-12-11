package com.offlineduka.order;
import com.offlineduka.shop.Shop;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity @Table(name = "orders") @Getter @Setter @NoArgsConstructor
public class ShopOrder {
    @Id @Column(length = 36) private String id;
    @ManyToOne(optional = false) @JoinColumn(name = "shop_id") private Shop shop;
    @Column(name = "customer_name") private String customerName;
    @Column(name = "customer_phone") private String customerPhone;
    @Column(nullable = false, precision = 12, scale = 2) private BigDecimal total;
    @Column(name = "amount_paid", nullable = false, precision = 12, scale = 2) private BigDecimal amountPaid;
    @Enumerated(EnumType.STRING) @Column(name = "payment_status", nullable = false) private PaymentStatus paymentStatus;
    @Enumerated(EnumType.STRING) @Column(nullable = false) private OrderStatus status;
    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true) private List<OrderItem> items = new ArrayList<>();
    @Column(name = "created_at", nullable = false) private Instant createdAt;
    @Column(name = "updated_at", nullable = false) private Instant updatedAt;
    @Column(nullable = false) private boolean deleted;
}
