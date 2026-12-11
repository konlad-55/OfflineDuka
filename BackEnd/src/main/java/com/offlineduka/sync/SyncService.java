package com.offlineduka.sync;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.offlineduka.common.CurrentUser;
import com.offlineduka.order.OrderDtos;
import com.offlineduka.order.OrderService;
import com.offlineduka.product.ProductDtos;
import com.offlineduka.product.ProductService;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service public class SyncService {
    private final ObjectMapper json; private final ProductService products; private final OrderService orders; private final CurrentUser current;
    public SyncService(ObjectMapper json, ProductService products, OrderService orders, CurrentUser current) { this.json = json; this.products = products; this.orders = orders; this.current = current; }
    public SyncDtos.SyncResponse sync(List<SyncDtos.SyncItem> items) {
        if (items == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Sync array is required");
        String shopId = current.get().shopId(); List<String> accepted = new ArrayList<>(); List<SyncDtos.Rejected> rejected = new ArrayList<>(); Map<String, BigDecimal> stockAlreadySold = salesForNewProducts(items);
        // Products first: a phone can create a product and sell it before the first connection.
        for (SyncDtos.SyncItem item : items) if ("product".equalsIgnoreCase(item.type())) processProduct(item, shopId, stockAlreadySold, accepted, rejected);
        for (SyncDtos.SyncItem item : items) if ("order".equalsIgnoreCase(item.type())) processOrder(item, shopId, accepted, rejected);
        for (SyncDtos.SyncItem item : items) if (!"product".equalsIgnoreCase(item.type()) && !"order".equalsIgnoreCase(item.type())) rejected.add(new SyncDtos.Rejected(item.id(), "Unknown record type"));
        return new SyncDtos.SyncResponse(accepted, rejected, new SyncDtos.ServerChanges(products.list(null), orders.list(null, null, null, null)), Instant.now());
    }
    private void processProduct(SyncDtos.SyncItem item, String shopId, Map<String, BigDecimal> stockAlreadySold, List<String> accepted, List<SyncDtos.Rejected> rejected) {
        try {
            String action = requiredAction(item); if ("delete".equals(action)) { products.syncDelete(item.id(), shopId, null); accepted.add(item.id()); return; }
            ProductDtos.ProductRequest p = json.treeToValue(item.record(), ProductDtos.ProductRequest.class);
            if (p.id() == null || p.id().isBlank()) p = new ProductDtos.ProductRequest(item.id(), p.name(), p.category(), p.unit(), p.buyingPrice(), p.sellingPrice(), p.quantity(), p.reorderLevel(), p.updatedAt(), p.deleted(), p.quantityAdjustment(), p.adjustmentId());
            if ("create".equals(action) && stockAlreadySold.containsKey(p.id())) p = new ProductDtos.ProductRequest(p.id(), p.name(), p.category(), p.unit(), p.buyingPrice(), p.sellingPrice(), p.quantity().add(stockAlreadySold.get(p.id())), p.reorderLevel(), p.updatedAt(), p.deleted(), p.quantityAdjustment(), p.adjustmentId());
            products.syncUpsert(p, shopId); accepted.add(p.id());
        } catch (Exception ex) { rejected.add(rejection(item.id(), ex)); }
    }
    private void processOrder(SyncDtos.SyncItem item, String shopId, List<String> accepted, List<SyncDtos.Rejected> rejected) {
        try { String action = requiredAction(item); OrderDtos.OrderRequest order = json.treeToValue(item.record(), OrderDtos.OrderRequest.class); if ("create".equals(action)) orders.createForShop(order, shopId); else if ("update".equals(action)) orders.updateForShop(item.id(), order, shopId); else throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Orders cannot be deleted"); accepted.add(item.id()); } catch (Exception ex) { rejected.add(rejection(item.id(), ex)); }
    }
    private Map<String, BigDecimal> salesForNewProducts(List<SyncDtos.SyncItem> items) {
        Map<String, BigDecimal> total = new HashMap<>(); for (SyncDtos.SyncItem item : items) if ("order".equalsIgnoreCase(item.type()) && "create".equalsIgnoreCase(item.action())) try { OrderDtos.OrderRequest order = json.treeToValue(item.record(), OrderDtos.OrderRequest.class); if ("cancelled".equalsIgnoreCase(order.status())) continue; for (OrderDtos.ItemRequest line : order.items()) total.merge(line.productId(), line.quantity(), BigDecimal::add); } catch (Exception ignored) { } return total;
    }
    private String requiredAction(SyncDtos.SyncItem item) { if (item.action() == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Missing sync action"); return item.action().toLowerCase(Locale.ROOT); }
    private SyncDtos.Rejected rejection(String id, Exception ex) { String reason = ex instanceof ResponseStatusException status && status.getReason() != null ? status.getReason() : "Invalid record"; return new SyncDtos.Rejected(id, reason); }
}
