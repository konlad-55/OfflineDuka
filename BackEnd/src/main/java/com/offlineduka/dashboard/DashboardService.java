package com.offlineduka.dashboard;
import com.offlineduka.common.CurrentUser;
import com.offlineduka.order.OrderRepository;
import com.offlineduka.order.OrderStatus;
import com.offlineduka.product.ProductRepository;
import org.springframework.stereotype.Service;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
@Service public class DashboardService {
    private static final ZoneId DAR = ZoneId.of("Africa/Dar_es_Salaam");
    private final OrderRepository orders; private final ProductRepository products; private final CurrentUser current;
    public DashboardService(OrderRepository orders, ProductRepository products, CurrentUser current) { this.orders = orders; this.products = products; this.current = current; }
    public DashboardDtos.Summary summary() { String shopId = current.get().shopId(); LocalDate day = LocalDate.now(DAR); var today = orders.findByShopIdAndCreatedAtBetweenAndDeletedFalse(shopId, day.atStartOfDay(DAR).toInstant(), day.plusDays(1).atStartOfDay(DAR).toInstant()).stream().filter(o -> o.getStatus() != OrderStatus.CANCELLED).toList(); BigDecimal total = today.stream().map(o -> o.getTotal()).reduce(BigDecimal.ZERO, BigDecimal::add); var low = products.findByShopIdAndDeletedFalseOrderByNameAsc(shopId).stream().filter(p -> p.getQuantity().compareTo(p.getReorderLevel()) <= 0).map(p -> new DashboardDtos.LowStock(p.getId(), p.getName(), p.getQuantity(), p.getReorderLevel())).toList(); return new DashboardDtos.Summary(total, today.size(), low); }
}
