package com.circleup.chat;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface ConversationRepository extends JpaRepository<Conversation, Long> {
    Optional<Conversation> findByDirectKey(String key);
    Optional<Conversation> findByInviteCode(String code);
}

interface MemberRepository extends JpaRepository<Member, Long> {
    List<Member> findByUserId(long userId);
    List<Member> findByConversationIdOrderById(long conversationId);
    List<Member> findByConversationIdIn(Collection<Long> conversationIds);
    Optional<Member> findByConversationIdAndUserId(long conversationId, long userId);
}

interface MessageRepository extends JpaRepository<Message, Long> {
    List<Message> findByConversationIdAndIdLessThanOrderByIdDesc(long conversationId, long before, Limit limit);
    Optional<Message> findFirstByConversationIdOrderByIdDesc(long conversationId);
    long countByConversationIdAndIdGreaterThanAndSenderIdNot(long conversationId, long after, long senderId);
}

interface InvitationRepository extends JpaRepository<Invitation, Long> {
    List<Invitation> findByInviteeIdAndStatusOrderByIdDesc(long inviteeId, String status);
    boolean existsByConversationIdAndInviteeIdAndStatus(long conversationId, long inviteeId, String status);
}

interface CallRepository extends JpaRepository<Call, Long> {
    @Query("select c from Call c where c.callerId = :userId or c.calleeId = :userId order by c.id desc")
    List<Call> history(long userId, Limit limit);

    @Query("select c from Call c where (c.callerId = :userId or c.calleeId = :userId) and c.status in ('RINGING', 'ACTIVE')")
    List<Call> open(long userId);
}
