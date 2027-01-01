package com.circleup.common;

import io.jsonwebtoken.JwtException;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.filter.OncePerRequestFilter;

@Configuration
public class SecurityConfig {
    static final String INTERNAL_HEADER = "X-Internal-Key";

    @Bean
    SecurityFilterChain security(HttpSecurity http, JwtService jwt,
                                 @Value("${circleup.internal-key}") String internalKey) throws Exception {
        if (internalKey.length() < 16) {
            throw new IllegalStateException("INTERNAL_KEY must be set to at least 16 characters");
        }
        return http
                // Bearer tokens are never sent automatically by browsers, so CSRF does not apply.
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(e -> e.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
                .authorizeHttpRequests(a -> a
                        .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                        .requestMatchers("/actuator/health/**", "/api/auth/login", "/api/auth/register",
                                "/api/payments/webhook", "/ws").permitAll() // /ws authenticates in its first frame
                        .requestMatchers("/internal/**").hasRole("INTERNAL")
                        .anyRequest().hasRole("USER"))
                .addFilterBefore(new TokenFilter(jwt, internalKey), UsernamePasswordAuthenticationFilter.class)
                .build();
    }

    /** Stops Spring Boot from creating its default in-memory user. */
    @Bean
    UserDetailsService noLocalUsers() {
        return name -> { throw new UsernameNotFoundException(name); };
    }

    private static class TokenFilter extends OncePerRequestFilter {
        private final JwtService jwt;
        private final byte[] internalKey;

        TokenFilter(JwtService jwt, String internalKey) {
            this.jwt = jwt;
            this.internalKey = internalKey.getBytes(StandardCharsets.UTF_8);
        }

        @Override
        protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
                throws ServletException, IOException {
            String internal = req.getHeader(INTERNAL_HEADER);
            String auth = req.getHeader("Authorization");
            if (internal != null) {
                if (MessageDigest.isEqual(internalKey, internal.getBytes(StandardCharsets.UTF_8))) {
                    authenticate("internal", "ROLE_INTERNAL");
                }
            } else if (auth != null && auth.startsWith("Bearer ")) {
                try {
                    authenticate(jwt.verify(auth.substring(7)), "ROLE_USER");
                } catch (JwtException | IllegalArgumentException e) {
                    SecurityContextHolder.clearContext();
                }
            }
            chain.doFilter(req, res);
        }

        private static void authenticate(Object principal, String role) {
            SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                    principal, null, List.of(new SimpleGrantedAuthority(role))));
        }
    }
}
