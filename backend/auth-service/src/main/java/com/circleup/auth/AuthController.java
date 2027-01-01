package com.circleup.auth;

import static com.circleup.common.ApiErrors.error;
import static com.circleup.common.ApiErrors.notFound;

import com.circleup.common.CurrentUser;
import com.circleup.common.InternalClient.UserInfo;
import com.circleup.common.JwtService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
import java.util.Locale;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Limit;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.*;

@RestController
class AuthController {
    record Register(@NotBlank @Size(max = 80) String name,
                    @NotNull @Pattern(regexp = "[A-Za-z0-9_]{3,30}", message = "must be 3-30 letters, numbers or underscores") String username,
                    @NotBlank @Email @Size(max = 190) String email,
                    // bcrypt only uses the first 72 bytes
                    @NotNull @Size(min = 8, max = 72, message = "must be 8-72 characters") String password) {}
    record Login(@NotBlank String login, @NotBlank String password) {}
    record ProfileUpdate(@NotBlank @Size(max = 80) String name, @NotNull @Size(max = 200) String bio) {}
    record Profile(long id, String name, String username, String email, String bio) {}
    record PublicUser(long id, String name, String username, String bio) {}
    record Session(String token, Profile user) {}

    private final UserRepository users;
    private final JwtService jwt;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();
    private final String dummyHash = encoder.encode("no-such-user");

    AuthController(UserRepository users, JwtService jwt) {
        this.users = users;
        this.jwt = jwt;
    }

    @PostMapping("/api/auth/register")
    @ResponseStatus(HttpStatus.CREATED)
    Session register(@Valid @RequestBody Register r) {
        User u = new User();
        u.name = r.name().trim();
        u.username = lower(r.username());
        u.email = lower(r.email());
        if (r.password().getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72) {
            throw error(HttpStatus.BAD_REQUEST, "Password is too long");
        }
        if (users.existsByEmail(u.email)) throw error(HttpStatus.CONFLICT, "That email is already registered");
        if (users.existsByUsername(u.username)) throw error(HttpStatus.CONFLICT, "That username is taken");
        u.passwordHash = encoder.encode(r.password());
        try {
            return session(users.save(u));
        } catch (DataIntegrityViolationException e) { // two people registered at the same moment
            throw error(HttpStatus.CONFLICT, "That email or username is already registered");
        }
    }

    @PostMapping("/api/auth/login")
    Session login(@Valid @RequestBody Login r) {
        String login = lower(r.login());
        User u = users.findByEmailOrUsername(login, login).orElse(null);
        // Always run bcrypt, so response time does not reveal whether the account exists.
        boolean ok = encoder.matches(r.password(), u == null ? dummyHash : u.passwordHash);
        if (u == null || !ok) throw error(HttpStatus.UNAUTHORIZED, "Wrong email, username or password");
        return session(u);
    }

    @GetMapping("/api/users/me")
    Profile me(@AuthenticationPrincipal CurrentUser me) {
        return profile(find(me.id()));
    }

    /** Returns a new token too, because the name is part of it. */
    @PutMapping("/api/users/me")
    Session update(@AuthenticationPrincipal CurrentUser me, @Valid @RequestBody ProfileUpdate r) {
        User u = find(me.id());
        u.name = r.name().trim();
        u.bio = r.bio().trim();
        return session(users.save(u));
    }

    @GetMapping("/api/users/search")
    List<PublicUser> search(@AuthenticationPrincipal CurrentUser me, @RequestParam String q) {
        String term = lower(q);
        if (term.length() < 2) return List.of();
        term = term.replace("!", "!!").replace("%", "!%").replace("_", "!_");
        return users.search(term, me.id(), Limit.of(10)).stream().map(AuthController::publicUser).toList();
    }

    @GetMapping("/api/users")
    List<PublicUser> byIds(@RequestParam List<Long> ids) {
        if (ids.size() > 200) throw error(HttpStatus.BAD_REQUEST, "Too many ids");
        return users.findAllById(ids).stream().map(AuthController::publicUser).toList();
    }

    @GetMapping("/internal/users/{id}")
    UserInfo internal(@PathVariable long id) {
        User u = find(id);
        return new UserInfo(u.id, u.name, u.username);
    }

    private User find(long id) {
        return users.findById(id).orElseThrow(() -> notFound("User"));
    }

    private Session session(User u) {
        return new Session(jwt.issue(new CurrentUser(u.id, u.name)), profile(u));
    }

    private static Profile profile(User u) {
        return new Profile(u.id, u.name, u.username, u.email, u.bio);
    }

    private static PublicUser publicUser(User u) {
        return new PublicUser(u.id, u.name, u.username, u.bio);
    }

    private static String lower(String s) {
        return s.trim().toLowerCase(Locale.ROOT);
    }
}
