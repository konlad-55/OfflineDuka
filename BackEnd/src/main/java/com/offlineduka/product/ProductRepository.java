package com.offlineduka.product;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
public interface ProductRepository extends JpaRepository<Product, String> {
    List<Product> findByShopIdAndDeletedFalseOrderByNameAsc(String shopId);
    List<Product> findByShopIdAndDeletedFalseAndUpdatedAtAfterOrderByUpdatedAtAsc(String shopId, Instant after);
    Optional<Product> findByIdAndShopId(String id, String shopId);
}
