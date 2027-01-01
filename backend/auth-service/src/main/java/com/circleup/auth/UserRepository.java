package com.circleup.auth;

import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface UserRepository extends JpaRepository<User, Long> {
    boolean existsByEmail(String email);
    boolean existsByUsername(String username);
    Optional<User> findByEmailOrUsername(String email, String username);

    /** q must already be lower case with LIKE wildcards escaped by '!'. */
    @Query("select u from User u where u.id <> :self and (lower(u.name) like concat('%', :q, '%') escape '!' "
            + "or u.username like concat('%', :q, '%') escape '!') order by u.name")
    List<User> search(String q, long self, Limit limit);
}
