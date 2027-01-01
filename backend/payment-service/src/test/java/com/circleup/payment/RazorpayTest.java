package com.circleup.payment;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class RazorpayTest {
    // Well-known vector: HMAC-SHA256("The quick brown fox jumps over the lazy dog", "key")
    private static final String DATA = "The quick brown fox jumps over the lazy dog";
    private static final String SIGNATURE = "f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8";

    @Test
    void acceptsOnlyTheRightSignature() {
        assertTrue(Razorpay.matches(DATA, SIGNATURE, "key"));
        assertFalse(Razorpay.matches(DATA + "!", SIGNATURE, "key"));
        assertFalse(Razorpay.matches(DATA, SIGNATURE, "other"));
    }

    @Test
    void mockModeNeverAcceptsACheckoutSignature() {
        assertFalse(new Razorpay("mock", "", "", "").validCheckout("o", "p", "s"));
    }

    @Test
    void webhookWithoutASecretIsRejected() {
        assertFalse(new Razorpay("mock", "", "", "").validWebhook("{}", "x"));
    }

    @Test
    void realModeNeedsKeys() {
        assertThrows(IllegalStateException.class, () -> new Razorpay("razorpay", "", "", ""));
    }
}
