package com.offlineduka.product;
import com.offlineduka.common.CurrentUser;
import com.offlineduka.security.TokenUser;
import com.offlineduka.shop.Shop;
import com.offlineduka.shop.ShopRepository;
import com.offlineduka.stock.MovementType;
import com.offlineduka.stock.StockService;
import com.offlineduka.user.Role;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service public class ProductService {
    private final ProductRepository products; private final ShopRepository shops; private final StockService stock; private final CurrentUser current;
    public ProductService(ProductRepository products, ShopRepository shops, StockService stock, CurrentUser current) { this.products = products; this.shops = shops; this.stock = stock; this.current = current; }
    public List<ProductDtos.ProductResponse> list(Instant updatedSince) { String shopId = current.get().shopId(); List<Product> list = updatedSince == null ? products.findByShopIdAndDeletedFalseOrderByNameAsc(shopId) : products.findByShopIdAndDeletedFalseAndUpdatedAtAfterOrderByUpdatedAtAsc(shopId, updatedSince); return list.stream().map(this::response).toList(); }
    @Transactional public ProductDtos.ProductResponse create(ProductDtos.ProductRequest request) { return createForShop(request, current.get().shopId()); }
    @Transactional public ProductDtos.ProductResponse createForShop(ProductDtos.ProductRequest request, String shopId) {
        validatePrices(request);
        Instant now = Instant.now(); Product product = new Product(); product.setId(request.id() == null || request.id().isBlank() ? UUID.randomUUID().toString() : request.id()); product.setShop(shop(shopId)); product.setName(request.name().trim()); product.setCategory(request.category()); product.setUnit(request.unit()); product.setBuyingPrice(request.buyingPrice()); product.setSellingPrice(request.sellingPrice()); product.setQuantity(java.math.BigDecimal.ZERO); product.setReorderLevel(request.reorderLevel()); product.setCreatedAt(now); product.setUpdatedAt(request.updatedAt() == null ? now : request.updatedAt()); product = products.save(product); stock.change(product, request.quantity(), MovementType.RESTOCK, product.getId()); return response(product);
    }
    @Transactional public ProductDtos.ProductResponse update(String id, ProductDtos.ProductRequest request) { Product product = find(id, current.get().shopId()); applyFields(product, request); return response(product); }
    @Transactional public void delete(String id) { TokenUser user = current.get(); if (user.role() != Role.OWNER) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the owner can delete products"); Product product = find(id, user.shopId()); product.setDeleted(true); product.setUpdatedAt(Instant.now()); }
    @Transactional public ProductDtos.ProductResponse syncUpsert(ProductDtos.ProductRequest request, String shopId) {
        Product existing = products.findByIdAndShopId(request.id(), shopId).orElse(null);
        if (existing == null) return createForShop(request, shopId);
        Instant lastChange = existing.getUpdatedAt();
        applyAdjustment(existing, request);
        if (request.updatedAt() != null && !request.updatedAt().isAfter(lastChange)) return response(existing);
        applyFields(existing, request); return response(existing);
    }
    @Transactional public void syncDelete(String id, String shopId, Instant updatedAt) { Product product = products.findByIdAndShopId(id, shopId).orElse(null); if (product != null && (updatedAt == null || updatedAt.isAfter(product.getUpdatedAt()))) { product.setDeleted(true); product.setUpdatedAt(updatedAt == null ? Instant.now() : updatedAt); } }
    public Product find(String id, String shopId) { return products.findByIdAndShopId(id, shopId).filter(p -> !p.isDeleted()).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found")); }
    private void applyFields(Product product, ProductDtos.ProductRequest request) { validatePrices(request); product.setName(request.name().trim()); product.setCategory(request.category()); product.setUnit(request.unit()); product.setBuyingPrice(request.buyingPrice()); product.setSellingPrice(request.sellingPrice()); product.setReorderLevel(request.reorderLevel()); product.setUpdatedAt(request.updatedAt() == null ? Instant.now() : request.updatedAt()); }
    // A stock edit made on a phone arrives as a change amount (not a new total), so sales made elsewhere are never overwritten.
    // The adjustment id makes a retried sync apply the same edit only once.
    private void applyAdjustment(Product product, ProductDtos.ProductRequest request) {
        java.math.BigDecimal delta = request.quantityAdjustment();
        if (delta == null || delta.signum() == 0) return;
        String ref = request.adjustmentId();
        boolean hasRef = ref != null && !ref.isBlank();
        if (hasRef && stock.adjustmentAlreadyApplied(ref)) return;
        stock.change(product, delta, MovementType.ADJUSTMENT, hasRef ? ref : product.getId());
    }
    private void validatePrices(ProductDtos.ProductRequest request) {
        if (request.buyingPrice() == null || request.sellingPrice() == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Buying and selling prices are required");
        if (request.sellingPrice().signum() <= 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Selling price must be greater than zero");
        if (request.sellingPrice().compareTo(request.buyingPrice()) < 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Selling price cannot be less than buying price");
    }
    private Shop shop(String id) { return shops.getReferenceById(id); }
    public ProductDtos.ProductResponse response(Product p) { return new ProductDtos.ProductResponse(p.getId(), p.getName(), p.getCategory(), p.getUnit(), p.getBuyingPrice(), p.getSellingPrice(), p.getQuantity(), p.getReorderLevel(), p.getCreatedAt(), p.getUpdatedAt(), p.isDeleted()); }
}
