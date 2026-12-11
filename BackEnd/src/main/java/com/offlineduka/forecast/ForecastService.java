package com.offlineduka.forecast;
import com.offlineduka.common.CurrentUser;
import com.offlineduka.order.OrderItem;
import com.offlineduka.order.OrderRepository;
import com.offlineduka.order.OrderStatus;
import com.offlineduka.order.ShopOrder;
import com.offlineduka.product.Product;
import com.offlineduka.product.ProductRepository;
import com.offlineduka.user.Role;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;

@Service public class ForecastService {
    private final ProductRepository products; private final OrderRepository orders; private final CurrentUser current;
    public ForecastService(ProductRepository products, OrderRepository orders, CurrentUser current) { this.products = products; this.orders = orders; this.current = current; }
    @Transactional(readOnly = true) public List<ForecastDtos.RecommendationResponse> recommendations() {
        if (current.get().role() != Role.OWNER) throw new AccessDeniedException("Only the owner can open recommendations");
        String shopId = current.get().shopId(); List<ShopOrder> completed = orders.findByShopIdAndDeletedFalseOrderByCreatedAtDesc(shopId).stream().filter(o -> o.getStatus() == OrderStatus.COMPLETED).toList();
        return products.findByShopIdAndDeletedFalseOrderByNameAsc(shopId).stream().map(p -> forecast(p, completed)).toList();
    }
    private ForecastDtos.RecommendationResponse forecast(Product product, List<? extends com.offlineduka.order.ShopOrder> completed) {
        List<BigDecimal> weeks = new ArrayList<>(); for (int i = 7; i >= 0; i--) weeks.add(BigDecimal.ZERO); Instant now = Instant.now();
        for (var order : completed) { long age = ChronoUnit.DAYS.between(order.getCreatedAt(), now); int week = (int) (age / 7); if (week >= 0 && week < 8) for (OrderItem item : order.getItems()) if (item.getProduct().getId().equals(product.getId())) weeks.set(7 - week, weeks.get(7 - week).add(item.getQuantity())); }
        long active = weeks.stream().filter(v -> v.signum() > 0).count(); BigDecimal average = weeks.stream().reduce(BigDecimal.ZERO, BigDecimal::add).divide(BigDecimal.valueOf(8), 2, RoundingMode.HALF_UP); String method = active < 4 ? "insufficient data" : pickMethod(weeks); BigDecimal weekly = active < 4 ? average : estimate(weeks, method); BigDecimal expected = weekly.multiply(BigDecimal.valueOf(2)).setScale(2, RoundingMode.HALF_UP); BigDecimal reorder = expected.subtract(product.getQuantity()).max(BigDecimal.ZERO); String trend = weeks.get(7).compareTo(weeks.get(3)) > 0 ? "up" : weeks.get(7).compareTo(weeks.get(3)) < 0 ? "down" : "stable";
        return new ForecastDtos.RecommendationResponse(product.getId(), product.getName(), product.getUnit(), product.getQuantity(), weekly, expected, reorder, trend, method);
    }
    private String pickMethod(List<BigDecimal> weeks) { return movingError(weeks).compareTo(smoothingError(weeks)) <= 0 ? "moving average" : "exponential smoothing"; }
    private BigDecimal estimate(List<BigDecimal> weeks, String method) { if ("moving average".equals(method)) return weeks.subList(4, 8).stream().reduce(BigDecimal.ZERO, BigDecimal::add).divide(BigDecimal.valueOf(4), 2, RoundingMode.HALF_UP); BigDecimal value = weeks.get(0); for (int i = 1; i < weeks.size(); i++) value = value.multiply(BigDecimal.valueOf(.5)).add(weeks.get(i).multiply(BigDecimal.valueOf(.5))); return value.setScale(2, RoundingMode.HALF_UP); }
    private BigDecimal movingError(List<BigDecimal> weeks) { BigDecimal error = BigDecimal.ZERO; for (int i = 4; i < weeks.size(); i++) error = error.add(weeks.subList(i - 4, i).stream().reduce(BigDecimal.ZERO, BigDecimal::add).divide(BigDecimal.valueOf(4), 2, RoundingMode.HALF_UP).subtract(weeks.get(i)).abs()); return error; }
    private BigDecimal smoothingError(List<BigDecimal> weeks) { BigDecimal forecast = weeks.get(0), error = BigDecimal.ZERO; for (int i = 1; i < weeks.size(); i++) { error = error.add(forecast.subtract(weeks.get(i)).abs()); forecast = forecast.multiply(BigDecimal.valueOf(.5)).add(weeks.get(i).multiply(BigDecimal.valueOf(.5))); } return error; }
}
