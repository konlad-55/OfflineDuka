package com.offlineduka.product;
import com.offlineduka.user.Role;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import java.time.Instant;
import java.util.List;
@RestController @RequestMapping("/api/products") public class ProductController {
    private final ProductService service; public ProductController(ProductService service) { this.service = service; }
    @GetMapping public List<ProductDtos.ProductResponse> list(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant updatedSince) { return service.list(updatedSince); }
    @PostMapping @ResponseStatus(HttpStatus.CREATED) public ProductDtos.ProductResponse create(@Valid @RequestBody ProductDtos.ProductRequest request) { return service.create(request); }
    @PutMapping("/{id}") public ProductDtos.ProductResponse update(@PathVariable String id, @Valid @RequestBody ProductDtos.ProductRequest request) { return service.update(id, request); }
    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT) public void delete(@PathVariable String id) { service.delete(id); }
}
