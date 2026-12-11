package com.offlineduka;

import com.offlineduka.common.CurrentUser;
import com.offlineduka.forecast.ForecastService;
import com.offlineduka.order.OrderItem;
import com.offlineduka.order.OrderRepository;
import com.offlineduka.order.OrderStatus;
import com.offlineduka.order.ShopOrder;
import com.offlineduka.product.Product;
import com.offlineduka.product.ProductRepository;
import com.offlineduka.security.TokenUser;
import com.offlineduka.user.Role;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.junit.jupiter.MockitoExtension;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ForecastServiceTest {
    @Test void usesInsufficientDataMethodForShortHistory() {
        Product product = product(); ForecastService service = service(product, List.of(order(product, 2, 7)));
        var advice = service.recommendations().get(0);
        assertThat(advice.method()).isEqualTo("insufficient data");
        assertThat(advice.expectedDemand2Weeks()).isGreaterThanOrEqualTo(BigDecimal.ZERO);
    }

    @Test void forecastsWhenFourOrMoreWeeksHaveSales() {
        Product product = product(); List<ShopOrder> history = List.of(order(product, 2, 7), order(product, 4, 14), order(product, 6, 21), order(product, 8, 28));
        var advice = service(product, history).recommendations().get(0);
        assertThat(advice.method()).isIn("moving average", "exponential smoothing");
        assertThat(advice.expectedDemand2Weeks()).isGreaterThan(BigDecimal.ZERO);
    }

    private ForecastService service(Product product, List<ShopOrder> orders) {
        ProductRepository products = mock(ProductRepository.class); OrderRepository orderRepository = mock(OrderRepository.class); CurrentUser current = mock(CurrentUser.class);
        when(current.get()).thenReturn(new TokenUser("user", "shop", Role.OWNER)); when(products.findByShopIdAndDeletedFalseOrderByNameAsc("shop")).thenReturn(List.of(product)); when(orderRepository.findByShopIdAndDeletedFalseOrderByCreatedAtDesc("shop")).thenReturn(orders);
        return new ForecastService(products, orderRepository, current);
    }

    private Product product() { Product product = new Product(); product.setId("product"); product.setName("Cement"); product.setUnit("bag"); product.setQuantity(BigDecimal.ONE); product.setReorderLevel(BigDecimal.ONE); return product; }
    private ShopOrder order(Product product, int quantity, int daysAgo) { OrderItem item = new OrderItem(); item.setProduct(product); item.setQuantity(BigDecimal.valueOf(quantity)); ShopOrder order = new ShopOrder(); order.setStatus(OrderStatus.COMPLETED); order.setCreatedAt(Instant.now().minus(daysAgo, ChronoUnit.DAYS)); order.setItems(List.of(item)); return order; }
}
