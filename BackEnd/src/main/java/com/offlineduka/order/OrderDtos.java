package com.offlineduka.order;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
public final class OrderDtos {
    private OrderDtos() { }
    public record ItemRequest(@JsonProperty("product_id") @NotNull String productId, String name, String unit, @JsonProperty("qty") @NotNull @Positive BigDecimal quantity, @JsonProperty("unit_price") @NotNull @PositiveOrZero BigDecimal unitPrice) { }
    public record OrderRequest(String id, @JsonProperty("customer_name") String customerName, @JsonProperty("customer_phone") String customerPhone, @NotEmpty List<@Valid ItemRequest> items, BigDecimal total, @JsonProperty("amount_paid") @PositiveOrZero BigDecimal amountPaid, @JsonProperty("payment_status") String paymentStatus, String status, @JsonProperty("created_at") Instant createdAt, @JsonProperty("updated_at") Instant updatedAt) { }
    public record ItemResponse(@JsonProperty("product_id") String productId, String name, String unit, @JsonProperty("qty") BigDecimal quantity, @JsonProperty("unit_price") BigDecimal unitPrice) { }
    public record OrderResponse(String id, @JsonProperty("customer_name") String customerName, @JsonProperty("customer_phone") String customerPhone, List<ItemResponse> items, BigDecimal total, @JsonProperty("amount_paid") BigDecimal amountPaid, @JsonProperty("payment_status") String paymentStatus, String status, @JsonProperty("created_at") Instant createdAt, @JsonProperty("updated_at") Instant updatedAt) { }
}
