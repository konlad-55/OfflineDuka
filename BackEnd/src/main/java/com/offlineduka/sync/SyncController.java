package com.offlineduka.sync;
import org.springframework.web.bind.annotation.*;
import java.util.List;
@RestController @RequestMapping("/api/sync") public class SyncController {
    private final SyncService service; public SyncController(SyncService service) { this.service = service; }
    @PostMapping public SyncDtos.SyncResponse sync(@RequestBody List<SyncDtos.SyncItem> items) { return service.sync(items); }
}
