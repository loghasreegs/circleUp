package com.circleup.chat;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

/** Lets other services reach a user's open browser windows. Internal only. */
@RestController
class PushController {
    record Push(long userId, JsonNode event) {}

    private final Sessions sessions;

    PushController(Sessions sessions) {
        this.sessions = sessions;
    }

    @PostMapping("/internal/push")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void push(@RequestBody Push r) {
        sessions.send(List.of(r.userId()), r.event());
    }
}
