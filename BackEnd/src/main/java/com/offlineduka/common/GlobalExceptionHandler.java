package com.offlineduka.common;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

@RestControllerAdvice public class GlobalExceptionHandler {
    @ExceptionHandler(MethodArgumentNotValidException.class) ResponseEntity<ApiError> validation(MethodArgumentNotValidException ex) { Map<String, String> fields = new LinkedHashMap<>(); for (FieldError error : ex.getBindingResult().getFieldErrors()) fields.put(error.getField(), error.getDefaultMessage()); return response(HttpStatus.BAD_REQUEST, "Validation failed", fields); }
    @ExceptionHandler(HttpMessageNotReadableException.class) ResponseEntity<ApiError> unreadable(HttpMessageNotReadableException ex) { return response(HttpStatus.BAD_REQUEST, "Malformed request body", Map.of()); }
    @ExceptionHandler(MethodArgumentTypeMismatchException.class) ResponseEntity<ApiError> badParameter(MethodArgumentTypeMismatchException ex) { return response(HttpStatus.BAD_REQUEST, "Invalid request parameter", Map.of()); }
    @ExceptionHandler(ResponseStatusException.class) ResponseEntity<ApiError> status(ResponseStatusException ex) { return response(HttpStatus.valueOf(ex.getStatusCode().value()), ex.getReason(), Map.of()); }
    @ExceptionHandler(AccessDeniedException.class) ResponseEntity<ApiError> denied(AccessDeniedException ex) { return response(HttpStatus.FORBIDDEN, "Not allowed", Map.of()); }
    @ExceptionHandler(Exception.class) ResponseEntity<ApiError> unexpected(Exception ex) { return response(HttpStatus.INTERNAL_SERVER_ERROR, "Unexpected server error", Map.of()); }
    private ResponseEntity<ApiError> response(HttpStatus status, String message, Map<String, String> fields) { return ResponseEntity.status(status).body(new ApiError(Instant.now(), status.value(), status.getReasonPhrase(), message, fields)); }
}
