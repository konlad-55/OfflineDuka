package com.offlineduka;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import java.util.List;
import java.util.Map;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test")
class SyncIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;

    @Test void signupLoginAndSyncAreIdempotentAndCancellationRestoresStock() throws Exception {
        String signup = "{\"shopName\":\"Mwanjelwa Hardware\",\"ownerName\":\"Asha\",\"phone\":\"0755123456\",\"password\":\"secret1\"}";
        mvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON).content(signup)).andExpect(status().isCreated());
        String login = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content("{\"phone\":\"+255755123456\",\"password\":\"secret1\"}")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String token = json.readTree(login).path("token").asText();
        String body = "[{\"type\":\"product\",\"action\":\"create\",\"id\":\"product-1\",\"record\":{\"id\":\"product-1\",\"name\":\"Cement\",\"unit\":\"bag\",\"buying_price\":10000,\"selling_price\":12000,\"quantity\":8,\"reorder_level\":2,\"updated_at\":\"2026-01-01T00:00:00Z\"}},{\"type\":\"order\",\"action\":\"create\",\"id\":\"order-1\",\"record\":{\"id\":\"order-1\",\"customer_name\":\"Walk-in customer\",\"items\":[{\"product_id\":\"product-1\",\"qty\":2,\"unit_price\":12000}],\"amount_paid\":24000,\"payment_status\":\"Paid\",\"status\":\"Pending\",\"created_at\":\"2026-01-01T00:00:00Z\",\"updated_at\":\"2026-01-01T00:00:00Z\"}}]";
        mvc.perform(post("/api/sync").header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isOk());
        mvc.perform(post("/api/sync").header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isOk());
        assertThat(quantity(token)).isEqualTo(8.0);
        String order = "{\"id\":\"order-1\",\"customer_name\":\"Walk-in customer\",\"items\":[{\"product_id\":\"product-1\",\"qty\":2,\"unit_price\":12000}],\"amount_paid\":24000,\"payment_status\":\"Paid\",\"status\":\"Cancelled\",\"updated_at\":\"2026-01-02T00:00:00Z\"}";
        mvc.perform(put("/api/orders/order-1").header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON).content(order)).andExpect(status().isOk());
        assertThat(quantity(token)).isEqualTo(10.0);
    }

    @Test void signupAcceptsTheSnakeCaseFieldsTheFrontendSends() throws Exception {
        String token = signupAndLogin("0755345678", true);
        assertThat(token).isNotBlank();
    }

    @Test void requestsWithoutATokenGet401() throws Exception {
        mvc.perform(get("/api/products")).andExpect(status().isUnauthorized());
    }

    @Test void reactivatingACancelledOrderTakesTheStockAgain() throws Exception {
        String token = signupAndLogin("0755234567", false);
        sync(token, List.of(product("nails-1", 8), order("o-react", "nails-1", 2, "Pending", "2026-01-01T00:00:00Z")));
        assertThat(quantity(token)).isEqualTo(8.0);
        updateOrder(token, "o-react", "Cancelled", "2026-01-02T00:00:00Z");
        assertThat(quantity(token)).isEqualTo(10.0);
        updateOrder(token, "o-react", "Pending", "2026-01-03T00:00:00Z");
        assertThat(quantity(token)).isEqualTo(8.0);
    }

    @Test void aStockEditIsAppliedOnceEvenIfTheSameSyncIsSentTwice() throws Exception {
        String token = signupAndLogin("0755456789", false);
        sync(token, List.of(product("nails-2", 5)));
        Map<String, Object> edit = Map.of("type", "product", "action", "update", "id", "nails-2", "record", Map.of("id", "nails-2", "name", "Nails", "unit", "kg", "buying_price", 1000, "selling_price", 1500, "quantity", 8, "reorder_level", 1, "quantity_adjustment", 3, "adjustment_id", "adj-1", "updated_at", "2026-02-01T00:00:00Z"));
        sync(token, List.of(edit));
        sync(token, List.of(edit));
        assertThat(quantity(token)).isEqualTo(8.0);
    }

    @Test void anOrderThatNeedsMoreStockThanExistsIsRejectedNotSavedAsSynced() throws Exception {
        String token = signupAndLogin("0755567890", false);
        sync(token, List.of(product("nails-3", 1))); // the product reaches the server first, with 1 in stock
        String result = mvc.perform(post("/api/sync").header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(List.of(order("o-big", "nails-3", 5, "Pending", "2026-01-01T00:00:00Z"))))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        JsonNode body = json.readTree(result);
        assertThat(body.path("rejected").get(0).path("id").asText()).isEqualTo("o-big");
        assertThat(quantity(token)).isEqualTo(1.0);
    }

    private String signupAndLogin(String phone, boolean snakeCase) throws Exception {
        Map<String, Object> signup = snakeCase
                ? Map.of("shop_name", "Shop " + phone, "owner_name", "Owner", "phone", phone, "password", "secret1")
                : Map.of("shopName", "Shop " + phone, "ownerName", "Owner", "phone", phone, "password", "secret1");
        mvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(signup))).andExpect(status().isCreated());
        String login = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("phone", phone, "password", "secret1")))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readTree(login).path("token").asText();
    }

    private void sync(String token, Object items) throws Exception {
        mvc.perform(post("/api/sync").header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(items))).andExpect(status().isOk());
    }

    private void updateOrder(String token, String id, String status, String at) throws Exception {
        Map<String, Object> body = Map.of("id", id, "items", List.of(Map.of("product_id", "nails-1", "qty", 2, "unit_price", 1500)), "amount_paid", 0, "payment_status", "Unpaid", "status", status, "updated_at", at);
        mvc.perform(put("/api/orders/" + id).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body))).andExpect(status().isOk());
    }

    private Map<String, Object> product(String id, int quantity) {
        return Map.of("type", "product", "action", "create", "id", id, "record", Map.of("id", id, "name", "Nails", "unit", "kg", "buying_price", 1000, "selling_price", 1500, "quantity", quantity, "reorder_level", 1, "updated_at", "2026-01-01T00:00:00Z"));
    }

    private Map<String, Object> order(String id, String productId, int qty, String status, String at) {
        return Map.of("type", "order", "action", "create", "id", id, "record", Map.of("id", id, "items", List.of(Map.of("product_id", productId, "qty", qty, "unit_price", 1500)), "amount_paid", 0, "payment_status", "Unpaid", "status", status, "created_at", at, "updated_at", at));
    }

    private double quantity(String token) throws Exception {
        String products = mvc.perform(get("/api/products").header("Authorization", "Bearer " + token)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        JsonNode list = json.readTree(products); return list.get(0).path("quantity").asDouble();
    }
}
