package com.offlineduka.dashboard;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.util.List;
public final class DashboardDtos {
    private DashboardDtos() { }
    public record LowStock(@JsonProperty("product_id") String productId, String name, BigDecimal quantity, @JsonProperty("reorder_level") BigDecimal reorderLevel) { }
    public record Summary(@JsonProperty("today_sales") BigDecimal todaySales, @JsonProperty("orders_today") long ordersToday, @JsonProperty("low_stock") List<LowStock> lowStock) { }
}
