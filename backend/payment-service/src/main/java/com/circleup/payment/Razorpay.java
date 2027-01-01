package com.circleup.payment;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Map;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/** The parts of the Razorpay API we use: creating orders and checking signatures. */
@Component
class Razorpay {
    final boolean mock;
    final String keyId;
    private final String keySecret;
    private final String webhookSecret;
    private final RestClient http;

    Razorpay(@Value("${circleup.payments.mode}") String mode, @Value("${circleup.payments.key-id}") String keyId,
             @Value("${circleup.payments.key-secret}") String keySecret,
             @Value("${circleup.payments.webhook-secret}") String webhookSecret) {
        if (!mode.equals("mock") && !mode.equals("razorpay")) {
            throw new IllegalStateException("PAYMENTS_MODE must be mock or razorpay");
        }
        this.mock = mode.equals("mock");
        if (!mock && (keyId.isBlank() || keySecret.isBlank())) {
            throw new IllegalStateException("PAYMENTS_MODE=razorpay needs RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET");
        }
        this.keyId = keyId;
        this.keySecret = keySecret;
        this.webhookSecret = webhookSecret;
        this.http = RestClient.builder().baseUrl("https://api.razorpay.com/v1")
                .defaultHeaders(h -> h.setBasicAuth(keyId, keySecret)).build();
    }

    String createOrder(long paise, String currency, String receipt) {
        Map<?, ?> order = http.post().uri("/orders")
                .body(Map.of("amount", paise, "currency", currency, "receipt", receipt)).retrieve().body(Map.class);
        return (String) order.get("id");
    }

    boolean validCheckout(String orderId, String paymentId, String signature) {
        return !mock && matches(orderId + "|" + paymentId, signature, keySecret);
    }

    boolean validWebhook(String body, String signature) {
        return !webhookSecret.isBlank() && matches(body, signature, webhookSecret);
    }

    static boolean matches(String data, String signature, String secret) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            String expected = HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
            return MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8), signature.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }
}
