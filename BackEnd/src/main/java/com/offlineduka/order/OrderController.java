package com.offlineduka.order;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import java.util.List;
@RestController @RequestMapping("/api/orders") public class OrderController {
    private final OrderService service; public OrderController(OrderService service) { this.service = service; }
    @GetMapping public List<OrderDtos.OrderResponse> list(@RequestParam(required = false) String from, @RequestParam(required = false) String to, @RequestParam(required = false) String status, @RequestParam(required = false) String q) { return service.list(from, to, status, q); }
    @GetMapping("/{id}") public OrderDtos.OrderResponse get(@PathVariable String id) { return service.get(id); }
    @PostMapping @ResponseStatus(HttpStatus.CREATED) public OrderDtos.OrderResponse create(@Valid @RequestBody OrderDtos.OrderRequest request) { return service.create(request); }
    @PutMapping("/{id}") public OrderDtos.OrderResponse update(@PathVariable String id, @Valid @RequestBody OrderDtos.OrderRequest request) { return service.update(id, request); }
}
