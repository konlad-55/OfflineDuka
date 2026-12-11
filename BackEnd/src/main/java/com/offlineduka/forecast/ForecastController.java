package com.offlineduka.forecast;
import org.springframework.web.bind.annotation.*;
import java.util.List;
@RestController @RequestMapping("/api/recommendations") public class ForecastController { private final ForecastService service; public ForecastController(ForecastService service) { this.service = service; } @GetMapping public List<ForecastDtos.RecommendationResponse> recommendations() { return service.recommendations(); } }
