package com.offlineduka.stock;
import org.springframework.data.jpa.repository.JpaRepository;
public interface StockMovementRepository extends JpaRepository<StockMovement, String> { boolean existsByReferenceIdAndType(String referenceId, MovementType type); }
