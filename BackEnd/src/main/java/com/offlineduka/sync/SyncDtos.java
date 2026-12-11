package com.offlineduka.sync;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.Instant;
import java.util.List;
public final class SyncDtos {
    private SyncDtos() { }
    public record SyncItem(String type, String action, String id, JsonNode record) { }
    public record Rejected(String id, String reason) { }
    public record ServerChanges(List<?> products, List<?> orders) { }
    public record SyncResponse(List<String> accepted, List<Rejected> rejected, @JsonProperty("serverChanges") ServerChanges serverChanges, @JsonProperty("server_time") Instant serverTime) { }
}
