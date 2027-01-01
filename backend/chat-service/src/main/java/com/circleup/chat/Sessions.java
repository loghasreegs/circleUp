package com.circleup.chat;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.Collection;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

/**
 * Open WebSocket connections by user. A user can have several (phone, laptop, tabs).
 * They live in this process's memory, so chat-service must run as ONE replica. To scale it out,
 * publish events through a broker such as Redis and have each replica deliver to its own sessions.
 */
@Component
class Sessions {
    private static final Logger log = LoggerFactory.getLogger(Sessions.class);
    private final Map<Long, Set<WebSocketSession>> byUser = new ConcurrentHashMap<>();
    private final ObjectMapper json;

    Sessions(ObjectMapper json) {
        this.json = json;
    }

    /** Returns true when this is the user's first connection. */
    boolean add(long userId, WebSocketSession session) {
        boolean[] first = {false};
        byUser.compute(userId, (id, set) -> {
            if (set == null) {
                set = ConcurrentHashMap.newKeySet();
                first[0] = true;
            }
            set.add(session);
            return set;
        });
        return first[0];
    }

    /** Returns true when this was the user's last connection. */
    boolean remove(long userId, WebSocketSession session) {
        return byUser.computeIfPresent(userId, (id, set) -> {
            set.remove(session);
            return set.isEmpty() ? null : set;
        }) == null;
    }

    boolean online(long userId) {
        return byUser.containsKey(userId);
    }

    void send(Collection<Long> userIds, Object event) {
        TextMessage text;
        try {
            text = new TextMessage(json.writeValueAsString(event));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        for (long userId : userIds) {
            for (WebSocketSession s : byUser.getOrDefault(userId, Set.of())) {
                try {
                    s.sendMessage(text);
                } catch (IOException | IllegalStateException e) {
                    log.debug("Dropping event for a closed session: {}", e.getMessage());
                }
            }
        }
    }
}
