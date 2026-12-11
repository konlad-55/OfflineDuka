package com.offlineduka.common;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
public final class PhoneNumbers {
    private PhoneNumbers() { }
    public static String normalize(String value) {
        String phone = value == null ? "" : value.replaceAll("[\\s-]", "");
        if (phone.startsWith("+")) phone = phone.substring(1);
        if (phone.startsWith("0")) phone = "255" + phone.substring(1);
        if (!phone.matches("2557\\d{8}")) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter a valid Tanzanian mobile number");
        return phone;
    }
}
