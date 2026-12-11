package com.offlineduka.order;
import com.offlineduka.common.CurrentUser;
import com.offlineduka.product.Product;
import com.offlineduka.product.ProductService;
import com.offlineduka.shop.ShopRepository;
import com.offlineduka.stock.MovementType;
import com.offlineduka.stock.StockService;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service public class OrderService {
    private final OrderRepository orders; private final ProductService products; private final ShopRepository shops; private final StockService stock; private final CurrentUser current;
    public OrderService(OrderRepository orders, ProductService products, ShopRepository shops, StockService stock, CurrentUser current) { this.orders = orders; this.products = products; this.shops = shops; this.stock = stock; this.current = current; }
    @Transactional(readOnly = true) public List<OrderDtos.OrderResponse> list(String from, String to, String status, String q) {
        return orders.findByShopIdAndDeletedFalseOrderByCreatedAtDesc(current.get().shopId()).stream().filter(o -> matches(o, from, to, status, q)).map(this::response).toList();
    }
    @Transactional(readOnly = true) public OrderDtos.OrderResponse get(String id) { return response(find(id, current.get().shopId())); }
    @Transactional public OrderDtos.OrderResponse create(OrderDtos.OrderRequest request) { return createForShop(request, current.get().shopId()); }
    @Transactional public OrderDtos.OrderResponse createForShop(OrderDtos.OrderRequest request, String shopId) {
        String id = request.id() == null || request.id().isBlank() ? UUID.randomUUID().toString() : request.id();
        ShopOrder existing = orders.findByIdAndShopId(id, shopId).orElse(null); if (existing != null) return response(existing);
        Instant now = Instant.now(); ShopOrder order = new ShopOrder(); order.setId(id); order.setShop(shops.getReferenceById(shopId)); order.setCustomerName(blankAsWalkIn(request.customerName())); order.setCustomerPhone(request.customerPhone()); order.setAmountPaid(zero(request.amountPaid())); order.setPaymentStatus(payment(request.paymentStatus())); order.setStatus(orderStatus(request.status())); order.setCreatedAt(request.createdAt() == null ? now : request.createdAt()); order.setUpdatedAt(request.updatedAt() == null ? now : request.updatedAt()); order.setTotal(BigDecimal.ZERO);
        List<OrderItem> items = new ArrayList<>(); BigDecimal total = BigDecimal.ZERO;
        for (OrderDtos.ItemRequest input : request.items()) {
            Product product = products.find(input.productId(), shopId); BigDecimal price = product.getSellingPrice();
            OrderItem item = new OrderItem(); item.setId(UUID.randomUUID().toString()); item.setShop(order.getShop()); item.setOrder(order); item.setProduct(product); item.setProductName(product.getName()); item.setUnit(product.getUnit()); item.setQuantity(input.quantity()); item.setUnitPrice(price); item.setCreatedAt(now); item.setUpdatedAt(now); items.add(item); total = total.add(price.multiply(input.quantity()));
        }
        order.setItems(items); order.setTotal(total); order = orders.save(order);
        if (order.getStatus() != OrderStatus.CANCELLED) applySale(order, shopId); return response(order);
    }
    @Transactional public OrderDtos.OrderResponse update(String id, OrderDtos.OrderRequest request) { return updateForShop(id, request, current.get().shopId()); }
    @Transactional public OrderDtos.OrderResponse updateForShop(String id, OrderDtos.OrderRequest request, String shopId) {
        ShopOrder order = find(id, shopId); OrderStatus before = order.getStatus(); OrderStatus after = orderStatus(request.status());
        order.setStatus(after); order.setPaymentStatus(payment(request.paymentStatus())); order.setAmountPaid(zero(request.amountPaid())); order.setUpdatedAt(request.updatedAt() == null ? Instant.now() : request.updatedAt());
        if (before != OrderStatus.CANCELLED && after == OrderStatus.CANCELLED) returnStock(order, shopId);
        if (before == OrderStatus.CANCELLED && after != OrderStatus.CANCELLED) applySale(order, shopId);
        return response(order);
    }
    private void applySale(ShopOrder order, String shopId) { for (OrderItem item : order.getItems()) stock.change(products.find(item.getProduct().getId(), shopId), item.getQuantity().negate(), MovementType.SALE, order.getId()); }
    private void returnStock(ShopOrder order, String shopId) { for (OrderItem item : order.getItems()) stock.change(products.find(item.getProduct().getId(), shopId), item.getQuantity(), MovementType.CANCEL, order.getId()); }
    private ShopOrder find(String id, String shopId) { return orders.findByIdAndShopId(id, shopId).filter(o -> !o.isDeleted()).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found")); }
    private boolean matches(ShopOrder order, String from, String to, String status, String q) { String created = order.getCreatedAt().toString(); if (from != null && created.compareTo(from) < 0) return false; if (to != null && created.compareTo(to + "T23:59:59.999Z") > 0) return false; if (status != null && !status.isBlank() && !label(order.getStatus()).equalsIgnoreCase(status)) return false; return q == null || q.isBlank() || (order.getCustomerName() + " " + order.getItems().stream().map(OrderItem::getProductName).reduce("", (a,b) -> a + " " + b)).toLowerCase(Locale.ROOT).contains(q.toLowerCase(Locale.ROOT)); }
    private String blankAsWalkIn(String value) { return value == null || value.isBlank() ? "Walk-in customer" : value.trim(); }
    private BigDecimal zero(BigDecimal value) { return value == null ? BigDecimal.ZERO : value; }
    private OrderStatus orderStatus(String value) { try { return value == null ? OrderStatus.PENDING : OrderStatus.valueOf(value.toUpperCase(Locale.ROOT)); } catch (IllegalArgumentException e) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid order status"); } }
    private PaymentStatus payment(String value) { try { return value == null ? PaymentStatus.UNPAID : PaymentStatus.valueOf(value.toUpperCase(Locale.ROOT)); } catch (IllegalArgumentException e) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid payment status"); } }
    private String label(Enum<?> value) { String name = value.name().toLowerCase(Locale.ROOT); return Character.toUpperCase(name.charAt(0)) + name.substring(1); }
    public OrderDtos.OrderResponse response(ShopOrder order) { return new OrderDtos.OrderResponse(order.getId(), order.getCustomerName(), order.getCustomerPhone(), order.getItems().stream().map(i -> new OrderDtos.ItemResponse(i.getProduct().getId(), i.getProductName(), i.getUnit(), i.getQuantity(), i.getUnitPrice())).toList(), order.getTotal(), order.getAmountPaid(), label(order.getPaymentStatus()), label(order.getStatus()), order.getCreatedAt(), order.getUpdatedAt()); }
}
