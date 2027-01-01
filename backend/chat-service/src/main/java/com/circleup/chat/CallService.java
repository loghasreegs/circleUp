package com.circleup.chat;

import static com.circleup.common.ApiErrors.error;
import static com.circleup.common.ApiErrors.notFound;

import com.circleup.common.CurrentUser;
import com.circleup.common.InternalClient;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** State of one-to-one calls. Audio and video flow directly between browsers over WebRTC. */
@Service
class CallService {
    private final CallRepository calls;
    private final ConversationRepository conversations;
    private final ChatService chat;
    private final InternalClient internal;
    private final Sessions sessions;

    CallService(CallRepository calls, ConversationRepository conversations, ChatService chat,
                InternalClient internal, Sessions sessions) {
        this.calls = calls;
        this.conversations = conversations;
        this.chat = chat;
        this.internal = internal;
        this.sessions = sessions;
    }

    @Transactional
    Call start(CurrentUser me, long conversationId, boolean video) {
        chat.requireMember(conversationId, me.id());
        if (!conversations.findById(conversationId).orElseThrow().type.equals("DIRECT")) {
            throw error(HttpStatus.BAD_REQUEST, "Calls work in direct chats");
        }
        if (!calls.open(me.id()).isEmpty()) throw error(HttpStatus.CONFLICT, "You are already in a call");
        long calleeId = chat.memberIds(conversationId).stream().filter(id -> id != me.id()).findFirst().orElseThrow();
        Call c = new Call();
        c.conversationId = conversationId;
        c.callerId = me.id();
        c.callerName = me.name();
        c.calleeId = calleeId;
        c.calleeName = internal.user(calleeId).name();
        c.video = video;
        if (!sessions.online(calleeId) || !calls.open(calleeId).isEmpty()) miss(c);
        return calls.save(c);
    }

    @Transactional
    Call accept(CurrentUser me, long callId) {
        Call c = require(callId, me.id());
        if (c.calleeId != me.id() || !c.status.equals("RINGING")) throw error(HttpStatus.CONFLICT, "This call is over");
        c.status = "ACTIVE";
        c.answeredAt = Instant.now();
        return c;
    }

    /** Hang up, cancel or decline, depending on who does it and when. Ending a finished call changes nothing. */
    @Transactional
    Call end(long userId, long callId) {
        Call c = require(callId, userId);
        if (c.status.equals("ACTIVE")) {
            c.status = "ENDED";
            c.endedAt = Instant.now();
        } else if (c.status.equals("RINGING")) {
            if (userId == c.calleeId) {
                c.status = "DECLINED";
                c.endedAt = Instant.now();
            } else {
                miss(c);
            }
        }
        return c;
    }

    List<Call> open(long userId) {
        return calls.open(userId);
    }

    Call require(long callId, long userId) {
        return calls.findById(callId).filter(c -> c.involves(userId)).orElseThrow(() -> notFound("Call"));
    }

    private void miss(Call c) {
        c.status = "MISSED";
        c.endedAt = Instant.now();
        internal.notify(c.calleeId, "CALL", "Missed " + (c.video ? "video" : "voice") + " call from " + c.callerName,
                "", "/chat/" + c.conversationId);
    }
}
