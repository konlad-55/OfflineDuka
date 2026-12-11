package com.offlineduka.product;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import java.math.BigDecimal;
import java.time.Instant;
public final class ProductDtos {
    private ProductDtos() { }
    public record ProductRequest(String id, @NotBlank String name, String category, String unit, @JsonProperty("buying_price") @NotNull @PositiveOrZero BigDecimal buyingPrice, @JsonProperty("selling_price") @NotNull @PositiveOrZero BigDecimal sellingPrice, @NotNull @PositiveOrZero BigDecimal quantity, @JsonProperty("reorder_level") @NotNull @PositiveOrZero BigDecimal reorderLevel, @JsonProperty("updated_at") Instant updatedAt, Boolean deleted, @JsonProperty("quantity_adjustment") BigDecimal quantityAdjustment, @JsonProperty("adjustment_id") String adjustmentId) { }
    public record ProductResponse(String id, String name, String category, String unit, @JsonProperty("buying_price") BigDecimal buyingPrice, @JsonProperty("selling_price") BigDecimal sellingPrice, BigDecimal quantity, @JsonProperty("reorder_level") BigDecimal reorderLevel, @JsonProperty("created_at") Instant createdAt, @JsonProperty("updated_at") Instant updatedAt, boolean deleted) { }
}
