package com.offlineduka.user;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
public interface UserRepository extends JpaRepository<UserAccount, String> { Optional<UserAccount> findByPhoneAndDeletedFalse(String phone); boolean existsByPhone(String phone); }
