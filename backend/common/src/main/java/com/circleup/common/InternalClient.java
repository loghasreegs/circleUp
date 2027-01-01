package com.circleup.common;

import java.time.Duration;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

/** Calls between services. These endpoints are not routed by the gateway and need the shared internal key. */
@Component
public class InternalClient {
    private static final Logger log = LoggerFactory.getLogger(InternalClient.class);

    public record UserInfo(long id, String name, String username) {}

    private final RestClient http;
    private final String authUrl;
    private final String notificationUrl;
    private final String chatUrl;

    public InternalClient(@Value("${circleup.internal-key}") String key, @Value("${circleup.auth-url}") String authUrl,
                          @Value("${circleup.notification-url}") String notificationUrl,
                          @Value("${circleup.chat-url}") String chatUrl) {
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(3));
        factory.setReadTimeout(Duration.ofSeconds(5));
        this.http = RestClient.builder().requestFactory(factory)
                .defaultHeader(SecurityConfig.INTERNAL_HEADER, key).build();
        this.authUrl = authUrl;
        this.notificationUrl = notificationUrl;
        this.chatUrl = chatUrl;
    }

    public UserInfo user(long id) {
        try {
            return http.get().uri(authUrl + "/internal/users/{id}", id).retrieve().body(UserInfo.class);
        } catch (HttpClientErrorException.NotFound e) {
            throw ApiErrors.error(HttpStatus.NOT_FOUND, "User not found");
        }
    }

    /** Fire and forget: a notification outage must not break the action that caused it. */
    public void notify(long userId, String type, String title, String body, String link) {
        postLater(notificationUrl + "/internal/notifications",
                Map.of("userId", userId, "type", type, "title", title, "body", body, "link", link));
    }

    /** Sends an event to the user's open browser windows, if there are any. Also fire and forget. */
    public void push(long userId, Object event) {
        postLater(chatUrl + "/internal/push", Map.of("userId", userId, "event", event));
    }

    private void postLater(String url, Object body) {
        CompletableFuture.runAsync(() -> http.post().uri(url).body(body).retrieve().toBodilessEntity())
                .exceptionally(e -> {
                    log.warn("Could not deliver to {}: {}", url, e.getMessage());
                    return null;
                });
    }
}
