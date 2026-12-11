package com.offlineduka.forecast;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
public final class ForecastDtos {
    private ForecastDtos() { }
    public record RecommendationResponse(@JsonProperty("product_id") String productId, String name, String unit, @JsonProperty("current_stock") BigDecimal currentStock, @JsonProperty("avg_weekly_demand") BigDecimal avgWeeklyDemand, @JsonProperty("expected_demand_2_weeks") BigDecimal expectedDemand2Weeks, @JsonProperty("suggested_reorder_qty") BigDecimal suggestedReorderQty, String trend, String method) { }
}
