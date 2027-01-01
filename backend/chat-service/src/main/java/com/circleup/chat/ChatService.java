package com.circleup.chat;

import static com.circleup.common.ApiErrors.error;
import static com.circleup.common.ApiErrors.notFound;

import com.circleup.common.CurrentUser;
import com.circleup.common.InternalClient;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.data.domain.Limit;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class ChatService {
    record MemberView(long userId, String role, long lastReadId, boolean online) {}
    record ConversationView(long id, String type, String name, String description, String inviteCode, Instant createdAt,
                            List<MemberView> members, Message lastMessage, long unread) {}
    record InvitationView(long id, long conversationId, String conversationName, String type, String inviterName, Instant createdAt) {}

    private final ConversationRepository conversations;
    private final MemberRepository members;
    private final MessageRepository messages;
    private final InvitationRepository invitations;
    private final InternalClient internal;
    private final Sessions sessions;

    ChatService(ConversationRepository conversations, MemberRepository members, MessageRepository messages,
                InvitationRepository invitations, InternalClient internal, Sessions sessions) {
        this.conversations = conversations;
        this.members = members;
        this.messages = messages;
        this.invitations = invitations;
        this.internal = internal;
        this.sessions = sessions;
    }

    /** Every read or write of a conversation goes through this check. */
    Member requireMember(long conversationId, long userId) {
        return members.findByConversationIdAndUserId(conversationId, userId).orElseThrow(() -> notFound("Conversation"));
    }

    List<Long> memberIds(long conversationId) {
        return members.findByConversationIdOrderById(conversationId).stream().map(m -> m.userId).toList();
    }

    /** Everyone who shares a conversation with this user. */
    Set<Long> contacts(long userId) {
        List<Long> ids = members.findByUserId(userId).stream().map(m -> m.conversationId).toList();
        return members.findByConversationIdIn(ids).stream().map(m -> m.userId).filter(id -> id != userId)
                .collect(Collectors.toSet());
    }

    List<ConversationView> list(long userId) {
        List<Member> mine = members.findByUserId(userId);
        List<Long> ids = mine.stream().map(m -> m.conversationId).toList();
        Map<Long, List<Member>> byConversation = members.findByConversationIdIn(ids).stream()
                .collect(Collectors.groupingBy(m -> m.conversationId));
        Map<Long, Member> me = mine.stream().collect(Collectors.toMap(m -> m.conversationId, m -> m));
        return conversations.findAllById(ids).stream()
                .map(c -> view(c, byConversation.get(c.id), me.get(c.id)))
                .sorted(Comparator.comparing((ConversationView v) ->
                        v.lastMessage() == null ? v.createdAt() : v.lastMessage().createdAt).reversed())
                .toList();
    }

    ConversationView get(long id, long userId) {
        Member me = requireMember(id, userId);
        return view(conversations.findById(id).orElseThrow(), members.findByConversationIdOrderById(id), me);
    }

    private ConversationView view(Conversation c, List<Member> all, Member me) {
        return new ConversationView(c.id, c.type, c.name, c.description, c.inviteCode, c.createdAt,
                all.stream().map(m -> new MemberView(m.userId, m.role, m.lastReadId, sessions.online(m.userId))).toList(),
                messages.findFirstByConversationIdOrderByIdDesc(c.id).orElse(null),
                messages.countByConversationIdAndIdGreaterThanAndSenderIdNot(c.id, me.lastReadId, me.userId));
    }

    @Transactional
    long create(CurrentUser me, String type, String name, String description) {
        Conversation c = new Conversation();
        c.type = type;
        c.name = name.trim();
        c.description = description == null ? "" : description.trim();
        c.inviteCode = UUID.randomUUID().toString().replace("-", "");
        conversations.save(c);
        join(c.id, me.id(), "ADMIN");
        return c.id;
    }

    @Transactional
    long direct(CurrentUser me, long otherId) {
        if (otherId == me.id()) throw error(HttpStatus.BAD_REQUEST, "You cannot chat with yourself");
        String key = Math.min(me.id(), otherId) + ":" + Math.max(me.id(), otherId);
        var existing = conversations.findByDirectKey(key);
        if (existing.isPresent()) return existing.get().id;
        internal.user(otherId); // must exist
        Conversation c = new Conversation();
        c.type = "DIRECT";
        c.directKey = key;
        conversations.save(c);
        join(c.id, me.id(), "MEMBER");
        join(c.id, otherId, "MEMBER");
        return c.id;
    }

    private void join(long conversationId, long userId, String role) {
        if (members.findByConversationIdAndUserId(conversationId, userId).isPresent()) return;
        Member m = new Member();
        m.conversationId = conversationId;
        m.userId = userId;
        m.role = role;
        // People who join later do not start with the whole history as unread.
        m.lastReadId = messages.findFirstByConversationIdOrderByIdDesc(conversationId).map(x -> x.id).orElse(0L);
        members.save(m);
    }

    /** Invites each user who is not already in or invited. Returns the ids that were invited. */
    @Transactional
    List<Long> invite(CurrentUser me, long conversationId, Collection<Long> userIds) {
        requireMember(conversationId, me.id());
        Conversation c = conversations.findById(conversationId).orElseThrow();
        if (c.type.equals("DIRECT")) throw error(HttpStatus.BAD_REQUEST, "Create a group to add more people");
        List<Long> invited = new ArrayList<>();
        for (long userId : new LinkedHashSet<>(userIds)) {
            if (members.findByConversationIdAndUserId(conversationId, userId).isPresent()
                    || invitations.existsByConversationIdAndInviteeIdAndStatus(conversationId, userId, "PENDING")) continue;
            internal.user(userId); // must exist
            Invitation i = new Invitation();
            i.conversationId = conversationId;
            i.inviterId = me.id();
            i.inviterName = me.name();
            i.inviteeId = userId;
            invitations.save(i);
            internal.notify(userId, "INVITATION", me.name() + " invited you to " + c.name, c.description, "/invitations");
            invited.add(userId);
        }
        return invited;
    }

    List<InvitationView> pendingInvitations(long userId) {
        return invitations.findByInviteeIdAndStatusOrderByIdDesc(userId, "PENDING").stream().map(i -> {
            Conversation c = conversations.findById(i.conversationId).orElseThrow();
            return new InvitationView(i.id, c.id, c.name, c.type, i.inviterName, i.createdAt);
        }).toList();
    }

    @Transactional
    long respond(CurrentUser me, long invitationId, boolean accept) {
        Invitation i = invitations.findById(invitationId)
                .filter(x -> x.inviteeId == me.id() && x.status.equals("PENDING")).orElseThrow(() -> notFound("Invitation"));
        i.status = accept ? "ACCEPTED" : "DECLINED";
        invitations.save(i);
        if (accept) {
            join(i.conversationId, me.id(), "MEMBER");
            String group = conversations.findById(i.conversationId).orElseThrow().name;
            internal.notify(i.inviterId, "INVITATION", me.name() + " joined " + group, "", "/chat/" + i.conversationId);
        }
        return i.conversationId;
    }

    @Transactional
    long joinByCode(CurrentUser me, String code) {
        Conversation c = conversations.findByInviteCode(code).orElseThrow(() -> notFound("Invite link"));
        join(c.id, me.id(), "MEMBER");
        for (Invitation i : invitations.findByInviteeIdAndStatusOrderByIdDesc(me.id(), "PENDING")) {
            if (i.conversationId == c.id) i.status = "ACCEPTED";
        }
        return c.id;
    }

    @Transactional
    void leave(long conversationId, long userId) {
        Member me = requireMember(conversationId, userId);
        if (conversations.findById(conversationId).orElseThrow().type.equals("DIRECT")) {
            throw error(HttpStatus.BAD_REQUEST, "Direct chats cannot be left");
        }
        members.delete(me);
        List<Member> rest = members.findByConversationIdOrderById(conversationId).stream()
                .filter(m -> m.userId != userId).toList();
        if (!rest.isEmpty() && rest.stream().noneMatch(m -> m.role.equals("ADMIN"))) rest.get(0).role = "ADMIN";
    }

    List<Message> history(long conversationId, long userId, long before) {
        requireMember(conversationId, userId);
        List<Message> page = new ArrayList<>(
                messages.findByConversationIdAndIdLessThanOrderByIdDesc(conversationId, before, Limit.of(50)));
        Collections.reverse(page);
        return page;
    }

    @Transactional
    Message send(CurrentUser me, long conversationId, String body) {
        Member member = requireMember(conversationId, me.id());
        Message m = new Message();
        m.conversationId = conversationId;
        m.senderId = me.id();
        m.senderName = me.name();
        m.body = body.trim();
        messages.save(m);
        member.lastReadId = m.id;
        Conversation c = conversations.findById(conversationId).orElseThrow();
        String title = c.type.equals("DIRECT") ? me.name() : me.name() + " in " + c.name;
        for (long userId : memberIds(conversationId)) {
            if (userId != me.id() && !sessions.online(userId)) {
                internal.notify(userId, "MESSAGE", title, m.body, "/chat/" + conversationId);
            }
        }
        return m;
    }

    @Transactional
    long markRead(long conversationId, long userId) {
        Member m = requireMember(conversationId, userId);
        m.lastReadId = messages.findFirstByConversationIdOrderByIdDesc(conversationId).map(x -> x.id).orElse(0L);
        return m.lastReadId;
    }
}
