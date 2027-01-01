package com.circleup.chat;

import com.circleup.chat.ChatService.ConversationView;
import com.circleup.chat.ChatService.InvitationView;
import com.circleup.common.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.Limit;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/chat")
class ChatController {
    record NewConversation(@NotNull @Pattern(regexp = "GROUP|STUDY|BUSINESS") String type, @NotBlank @Size(max = 80) String name,
                           @Size(max = 300) String description, @Size(max = 100) List<Long> memberIds) {}
    record Direct(long userId) {}
    record Invite(@NotEmpty @Size(max = 100) List<Long> userIds) {}
    record NewMessage(@NotBlank @Size(max = 4000) String body) {}

    private final ChatService chat;
    private final CallRepository calls;
    private final Sessions sessions;

    ChatController(ChatService chat, CallRepository calls, Sessions sessions) {
        this.chat = chat;
        this.calls = calls;
        this.sessions = sessions;
    }

    @GetMapping("/conversations")
    List<ConversationView> list(@AuthenticationPrincipal CurrentUser me) {
        return chat.list(me.id());
    }

    @GetMapping("/conversations/{id}")
    ConversationView get(@AuthenticationPrincipal CurrentUser me, @PathVariable long id) {
        return chat.get(id, me.id());
    }

    @PostMapping("/conversations")
    @ResponseStatus(HttpStatus.CREATED)
    ConversationView create(@AuthenticationPrincipal CurrentUser me, @Valid @RequestBody NewConversation r) {
        long id = chat.create(me, r.type(), r.name(), r.description());
        if (r.memberIds() != null && !r.memberIds().isEmpty()) inviteAndPush(me, id, r.memberIds());
        return chat.get(id, me.id());
    }

    @PostMapping("/direct")
    ConversationView direct(@AuthenticationPrincipal CurrentUser me, @RequestBody Direct r) {
        return chat.get(chat.direct(me, r.userId()), me.id());
    }

    @GetMapping("/conversations/{id}/messages")
    List<Message> messages(@AuthenticationPrincipal CurrentUser me, @PathVariable long id,
                           @RequestParam(defaultValue = "" + Long.MAX_VALUE) long before) {
        return chat.history(id, me.id(), before);
    }

    @PostMapping("/conversations/{id}/messages")
    @ResponseStatus(HttpStatus.CREATED)
    Message send(@AuthenticationPrincipal CurrentUser me, @PathVariable long id, @Valid @RequestBody NewMessage r) {
        Message m = chat.send(me, id, r.body());
        sessions.send(chat.memberIds(id), Map.of("type", "message", "message", m));
        return m;
    }

    @PostMapping("/conversations/{id}/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void read(@AuthenticationPrincipal CurrentUser me, @PathVariable long id) {
        long last = chat.markRead(id, me.id());
        sessions.send(chat.memberIds(id), Map.of("type", "read", "conversationId", id, "userId", me.id(), "lastReadId", last));
    }

    @PostMapping("/conversations/{id}/invite")
    Map<String, Integer> invite(@AuthenticationPrincipal CurrentUser me, @PathVariable long id, @Valid @RequestBody Invite r) {
        return Map.of("invited", inviteAndPush(me, id, r.userIds()));
    }

    private int inviteAndPush(CurrentUser me, long id, List<Long> userIds) {
        List<Long> invited = chat.invite(me, id, userIds);
        sessions.send(invited, Map.of("type", "invitation"));
        return invited.size();
    }

    @PostMapping("/conversations/{id}/leave")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void leave(@AuthenticationPrincipal CurrentUser me, @PathVariable long id) {
        chat.leave(id, me.id());
        membersChanged(id);
    }

    @PostMapping("/join/{code}")
    ConversationView join(@AuthenticationPrincipal CurrentUser me, @PathVariable String code) {
        long id = chat.joinByCode(me, code);
        membersChanged(id);
        return chat.get(id, me.id());
    }

    @GetMapping("/invitations")
    List<InvitationView> invitations(@AuthenticationPrincipal CurrentUser me) {
        return chat.pendingInvitations(me.id());
    }

    @PostMapping("/invitations/{id}/accept")
    ConversationView accept(@AuthenticationPrincipal CurrentUser me, @PathVariable long id) {
        long conversationId = chat.respond(me, id, true);
        membersChanged(conversationId);
        return chat.get(conversationId, me.id());
    }

    @PostMapping("/invitations/{id}/decline")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void decline(@AuthenticationPrincipal CurrentUser me, @PathVariable long id) {
        chat.respond(me, id, false);
    }

    @GetMapping("/calls")
    List<Call> calls(@AuthenticationPrincipal CurrentUser me) {
        return calls.history(me.id(), Limit.of(100));
    }

    private void membersChanged(long id) {
        sessions.send(chat.memberIds(id), Map.of("type", "members", "conversationId", id));
    }
}
