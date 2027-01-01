package com.circleup.payment;

import static com.circleup.common.ApiErrors.error;
import static com.circleup.common.ApiErrors.notFound;

import com.circleup.common.CurrentUser;
import com.circleup.common.InternalClient;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Limit;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClientException;

@RestController
@RequestMapping("/api/payments")
class PaymentController {
    /** direction SEND: I pay them. REQUEST: I ask them to pay me. */
    record Create(long userId, @NotNull @Pattern(regexp = "SEND|REQUEST") String direction,
                  @NotNull @DecimalMin("1") @DecimalMax("500000") @Digits(integer = 6, fraction = 2) BigDecimal amount,
                  @NotNull @Size(max = 200) String note) {}
    record Checkout(String mode, String keyId, String orderId, long amount, String currency) {}
    record Verify(@NotBlank String paymentId, @NotBlank String signature) {}

    private final PaymentRepository payments;
    private final Razorpay razorpay;
    private final InternalClient internal;
    private final ObjectMapper json;
    private final String currency;

    PaymentController(PaymentRepository payments, Razorpay razorpay, InternalClient internal, ObjectMapper json,
                      @Value("${circleup.payments.currency}") String currency) {
        this.payments = payments;
        this.razorpay = razorpay;
        this.internal = internal;
        this.json = json;
        this.currency = currency;
    }

    @GetMapping
    List<Payment> list(@AuthenticationPrincipal CurrentUser me) {
        return payments.forUser(me.id(), Limit.of(200));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    Payment create(@AuthenticationPrincipal CurrentUser me, @Valid @RequestBody Create r) {
        if (r.userId() == me.id()) throw error(HttpStatus.BAD_REQUEST, "Choose someone else");
        String other = internal.user(r.userId()).name();
        boolean send = r.direction().equals("SEND");
        Payment p = new Payment();
        p.payerId = send ? me.id() : r.userId();
        p.payerName = send ? me.name() : other;
        p.payeeId = send ? r.userId() : me.id();
        p.payeeName = send ? other : me.name();
        p.amount = r.amount();
        p.currency = currency;
        p.note = r.note().trim();
        payments.save(p);
        if (!send) {
            internal.notify(p.payerId, "PAYMENT", me.name() + " requested ₹" + p.amount.toPlainString(), p.note, "/payments");
        }
        return p;
    }

    /** Starts checkout. The order is created once and reused, so a retry cannot charge twice. */
    @PostMapping("/{id}/checkout")
    @Transactional
    public Checkout checkout(@AuthenticationPrincipal CurrentUser me, @PathVariable long id) {
        Payment p = pendingAsPayer(me, id);
        long paise = p.amount.movePointRight(2).longValueExact();
        if (razorpay.mock) return new Checkout("mock", null, null, paise, p.currency);
        if (p.orderId == null) {
            try {
                p.orderId = razorpay.createOrder(paise, p.currency, "circleup-" + p.id);
            } catch (RestClientException e) {
                throw error(HttpStatus.BAD_GATEWAY, "The payment gateway is not available. Try again in a minute");
            }
        }
        return new Checkout("razorpay", razorpay.keyId, p.orderId, paise, p.currency);
    }

    /** Called by the browser after checkout. The signature proves the payment came from Razorpay. */
    @PostMapping("/{id}/verify")
    @Transactional
    public Payment verify(@AuthenticationPrincipal CurrentUser me, @PathVariable long id, @Valid @RequestBody Verify r) {
        Payment p = payments.lock(id).filter(x -> x.payerId == me.id()).orElseThrow(() -> notFound("Payment"));
        if (p.orderId == null || !razorpay.validCheckout(p.orderId, r.paymentId(), r.signature())) {
            throw error(HttpStatus.BAD_REQUEST, "Payment could not be verified");
        }
        complete(p, r.paymentId());
        return p;
    }

    @PostMapping("/{id}/mock-pay")
    @Transactional
    public Payment mockPay(@AuthenticationPrincipal CurrentUser me, @PathVariable long id) {
        if (!razorpay.mock) throw notFound("Endpoint");
        Payment p = pendingAsPayer(me, id);
        complete(p, "mock_" + p.id);
        return p;
    }

    @PostMapping("/{id}/cancel")
    @Transactional
    public Payment cancel(@AuthenticationPrincipal CurrentUser me, @PathVariable long id) {
        Payment p = payments.lock(id).filter(x -> x.payerId == me.id() || x.payeeId == me.id())
                .orElseThrow(() -> notFound("Payment"));
        if (!p.status.equals("PENDING")) throw error(HttpStatus.CONFLICT, "This payment is already " + p.status.toLowerCase());
        p.status = "CANCELLED";
        return p;
    }

    /** Backup for when the browser closes before /verify. Configure the payment.captured event in Razorpay. */
    @PostMapping("/webhook")
    @Transactional
    public void webhook(@RequestBody String body, @RequestHeader("X-Razorpay-Signature") String signature)
            throws JsonProcessingException {
        if (!razorpay.validWebhook(body, signature)) throw error(HttpStatus.BAD_REQUEST, "Bad signature");
        JsonNode event = json.readTree(body);
        if (!event.path("event").asText().equals("payment.captured")) return;
        JsonNode entity = event.path("payload").path("payment").path("entity");
        payments.findByOrderId(entity.path("order_id").asText()).ifPresent(p -> complete(p, entity.path("id").asText()));
    }

    private Payment pendingAsPayer(CurrentUser me, long id) {
        Payment p = payments.lock(id).filter(x -> x.payerId == me.id()).orElseThrow(() -> notFound("Payment"));
        if (!p.status.equals("PENDING")) throw error(HttpStatus.CONFLICT, "This payment is already " + p.status.toLowerCase());
        return p;
    }

    /** A captured payment counts even if the request was cancelled meanwhile: the money has moved. */
    private void complete(Payment p, String providerPaymentId) {
        if (p.status.equals("PAID")) return;
        p.status = "PAID";
        p.providerPaymentId = providerPaymentId;
        p.paidAt = Instant.now();
        internal.notify(p.payeeId, "PAYMENT", p.payerName + " paid ₹" + p.amount.toPlainString(), p.note, "/payments");
    }
}
