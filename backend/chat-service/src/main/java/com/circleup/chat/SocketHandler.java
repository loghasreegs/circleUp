package com.circleup.chat;

import com.circleup.common.CurrentUser;
import com.circleup.common.JwtService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.jsonwebtoken.JwtException;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import org.springframework.context.annotation.Configuration;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;
import org.springframework.web.socket.handler.ConcurrentWebSocketSessionDecorator;
import org.springframework.web.socket.handler.TextWebSocketHandler;

/**
 * Live events. The first frame must be {"type":"auth","token":"<jwt>"}: a token in the URL would end up in logs.
 * Messages are sent over REST; this socket carries typing, presence and call signalling from the client.
 */
@Component
class SocketHandler extends TextWebSocketHandler {
    private static final String USER = "user";
    private static final String SAFE = "safeSession";

    private final JwtService jwt;
    private final ObjectMapper json;
    private final Sessions sessions;
    private final ChatService chat;
    private final CallService calls;

    SocketHandler(JwtService jwt, ObjectMapper json, Sessions sessions, ChatService chat, CallService calls) {
        this.jwt = jwt;
        this.json = json;
        this.sessions = sessions;
        this.chat = chat;
        this.calls = calls;
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        session.setTextMessageSizeLimit(64 * 1024); // WebRTC offers are larger than the 8 KB default
        // Plain sessions cannot be written to from two threads at once.
        session.getAttributes().put(SAFE, new ConcurrentWebSocketSessionDecorator(session, 10_000, 512 * 1024));
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage text) throws IOException {
        JsonNode m = json.readTree(text.getPayload());
        String type = m.path("type").asText();
        CurrentUser me = (CurrentUser) session.getAttributes().get(USER);
        if (me == null) {
            authenticate(session, type, m);
            return;
        }
        try {
            handle(me, type, m);
        } catch (ResponseStatusException e) {
            sessions.send(List.of(me.id()), Map.of("type", "error", "about", type, "message", String.valueOf(e.getReason())));
        }
    }

    private void authenticate(WebSocketSession session, String type, JsonNode m) throws IOException {
        try {
            if (!type.equals("auth")) throw new IllegalArgumentException();
            CurrentUser me = jwt.verify(m.path("token").asText());
            session.getAttributes().put(USER, me);
            WebSocketSession safe = (WebSocketSession) session.getAttributes().get(SAFE);
            boolean first = sessions.add(me.id(), safe);
            safe.sendMessage(new TextMessage("{\"type\":\"ready\"}"));
            if (first) presence(me.id(), true);
        } catch (JwtException | IllegalArgumentException e) {
            session.close(CloseStatus.POLICY_VIOLATION);
        }
    }

    private void handle(CurrentUser me, String type, JsonNode m) {
        switch (type) {
            case "ping" -> { }
            case "typing" -> {
                long id = m.path("conversationId").asLong();
                chat.requireMember(id, me.id());
                sessions.send(chat.memberIds(id).stream().filter(u -> u != me.id()).toList(),
                        Map.of("type", "typing", "conversationId", id, "userId", me.id(), "name", me.name()));
            }
            case "call.start" -> push(calls.start(me, m.path("conversationId").asLong(), m.path("video").asBoolean()));
            case "call.accept" -> push(calls.accept(me, m.path("callId").asLong()));
            case "call.end" -> push(calls.end(me.id(), m.path("callId").asLong()));
            case "call.signal" -> {
                Call c = calls.require(m.path("callId").asLong(), me.id());
                if (c.status.equals("ACTIVE")) {
                    sessions.send(List.of(c.other(me.id())), Map.of("type", "call.signal", "callId", c.id, "data", m.path("data")));
                }
            }
            default -> { }
        }
    }

    /** Both sides get the same event; the client decides what to show from the call's status. */
    private void push(Call c) {
        sessions.send(List.of(c.callerId, c.calleeId), Map.of("type", "call", "call", c));
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        CurrentUser me = (CurrentUser) session.getAttributes().get(USER);
        if (me == null) return;
        if (sessions.remove(me.id(), (WebSocketSession) session.getAttributes().get(SAFE))) {
            calls.open(me.id()).forEach(c -> push(calls.end(me.id(), c.id)));
            presence(me.id(), false);
        }
    }

    private void presence(long userId, boolean online) {
        sessions.send(chat.contacts(userId), Map.of("type", "presence", "userId", userId, "online", online));
    }
}

@Configuration
@EnableWebSocket
class SocketConfig implements WebSocketConfigurer {
    private final SocketHandler handler;

    SocketConfig(SocketHandler handler) {
        this.handler = handler;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        // Any origin is fine: the connection is useless without a token, and browsers never attach one by themselves.
        registry.addHandler(handler, "/ws").setAllowedOriginPatterns("*");
    }
}
