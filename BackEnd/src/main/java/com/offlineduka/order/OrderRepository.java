package com.offlineduka.order;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
public interface OrderRepository extends JpaRepository<ShopOrder, String> {
    Optional<ShopOrder> findByIdAndShopId(String id, String shopId);
    List<ShopOrder> findByShopIdAndDeletedFalseOrderByCreatedAtDesc(String shopId);
    List<ShopOrder> findByShopIdAndCreatedAtBetweenAndDeletedFalse(String shopId, Instant from, Instant to);
}
