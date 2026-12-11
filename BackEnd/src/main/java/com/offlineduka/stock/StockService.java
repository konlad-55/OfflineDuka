package com.offlineduka.stock;
import com.offlineduka.product.Product;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Service public class StockService {
    private final StockMovementRepository movements;
    public StockService(StockMovementRepository movements) { this.movements = movements; }
    @Transactional public void change(Product product, BigDecimal delta, MovementType type, String referenceId) {
        if (delta.signum() == 0) return;
        BigDecimal next = product.getQuantity().add(delta);
        if (next.signum() < 0) throw new ResponseStatusException(HttpStatus.CONFLICT, "Insufficient stock for " + product.getName());
        product.setQuantity(next); product.setUpdatedAt(Instant.now());
        StockMovement movement = new StockMovement(); Instant now = Instant.now(); movement.setId(UUID.randomUUID().toString()); movement.setShop(product.getShop()); movement.setProduct(product); movement.setType(type); movement.setReferenceId(referenceId); movement.setQuantityChange(delta); movement.setCreatedAt(now); movement.setUpdatedAt(now); movements.save(movement);
    }
    public boolean adjustmentAlreadyApplied(String adjustmentId) { return movements.existsByReferenceIdAndType(adjustmentId, MovementType.ADJUSTMENT); }
    public boolean saleAlreadyApplied(String orderId) { return movements.existsByReferenceIdAndType(orderId, MovementType.SALE); }
}
