package com.circleup.trip;

import static com.circleup.common.ApiErrors.error;
import static com.circleup.common.ApiErrors.notFound;

import com.circleup.common.CurrentUser;
import com.circleup.common.InternalClient;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClientException;

@RestController
@RequestMapping("/api/trips")
class TripController {
    record TripInput(@NotBlank @Size(max = 100) String title, @NotBlank @Size(max = 100) String destination,
                     @NotNull LocalDate startDate, @NotNull LocalDate endDate,
                     @NotNull @PositiveOrZero @Digits(integer = 10, fraction = 2) BigDecimal budget,
                     @NotNull @Size(max = 2000) String notes) {}
    record ItemInput(@NotNull LocalDate itemDate, @NotNull @Pattern(regexp = "|([01]\\d|2[0-3]):[0-5]\\d") String startTime,
                     @NotBlank @Size(max = 120) String title, @NotNull @Size(max = 120) String place,
                     @NotNull @PositiveOrZero @Digits(integer = 10, fraction = 2) BigDecimal cost) {}
    record Invite(long userId) {}
    record TripView(Trip trip, List<TripMember> members, List<TripItem> items) {}
    record TripInvitation(long tripId, String title, String destination, LocalDate startDate, String inviterName) {}

    private final TripRepository trips;
    private final TripMemberRepository members;
    private final TripItemRepository items;
    private final InternalClient internal;
    private final Weather weather;

    TripController(TripRepository trips, TripMemberRepository members, TripItemRepository items,
                   InternalClient internal, Weather weather) {
        this.trips = trips;
        this.members = members;
        this.items = items;
        this.internal = internal;
        this.weather = weather;
    }

    @GetMapping
    List<Trip> list(@AuthenticationPrincipal CurrentUser me) {
        List<Long> ids = members.findByUserIdAndStatus(me.id(), "JOINED").stream().map(m -> m.tripId).toList();
        return trips.findAllById(ids).stream().sorted(Comparator.comparing(t -> t.startDate)).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public TripView create(@AuthenticationPrincipal CurrentUser me, @Valid @RequestBody TripInput r) {
        Trip t = new Trip();
        t.ownerId = me.id();
        apply(t, r);
        trips.save(t);
        addMember(t.id, me.id(), me.name(), me.name(), "JOINED");
        return view(t);
    }

    @GetMapping("/{id}")
    TripView get(@AuthenticationPrincipal CurrentUser me, @PathVariable long id) {
        return view(require(me, id));
    }

    @PutMapping("/{id}")
    TripView update(@AuthenticationPrincipal CurrentUser me, @PathVariable long id, @Valid @RequestBody TripInput r) {
        Trip t = require(me, id);
        apply(t, r);
        return view(trips.save(t));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@AuthenticationPrincipal CurrentUser me, @PathVariable long id) {
        Trip t = require(me, id);
        if (t.ownerId != me.id()) throw error(HttpStatus.FORBIDDEN, "Only the person who created the trip can delete it");
        trips.delete(t); // items and members go with it (ON DELETE CASCADE)
    }

    @PostMapping("/{id}/items")
    @ResponseStatus(HttpStatus.CREATED)
    TripItem addItem(@AuthenticationPrincipal CurrentUser me, @PathVariable long id, @Valid @RequestBody ItemInput r) {
        Trip t = require(me, id);
        if (r.itemDate().isBefore(t.startDate) || r.itemDate().isAfter(t.endDate)) {
            throw error(HttpStatus.BAD_REQUEST, "Pick a day within the trip");
        }
        TripItem i = new TripItem();
        i.tripId = id;
        i.itemDate = r.itemDate();
        i.startTime = r.startTime();
        i.title = r.title().trim();
        i.place = r.place().trim();
        i.cost = r.cost();
        i.addedBy = me.name();
        return items.save(i);
    }

    @DeleteMapping("/{id}/items/{itemId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteItem(@AuthenticationPrincipal CurrentUser me, @PathVariable long id, @PathVariable long itemId) {
        require(me, id);
        items.delete(items.findById(itemId).filter(i -> i.tripId == id).orElseThrow(() -> notFound("Plan")));
    }

    @PostMapping("/{id}/invite")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void invite(@AuthenticationPrincipal CurrentUser me, @PathVariable long id, @RequestBody Invite r) {
        Trip t = require(me, id);
        if (members.findByTripIdAndUserId(id, r.userId()).isPresent()) {
            throw error(HttpStatus.CONFLICT, "They are already on this trip or invited");
        }
        addMember(id, r.userId(), internal.user(r.userId()).name(), me.name(), "INVITED");
        internal.notify(r.userId(), "TRIP", me.name() + " invited you on a trip", t.title + ", " + t.destination, "/invitations");
    }

    @GetMapping("/invitations")
    List<TripInvitation> invitations(@AuthenticationPrincipal CurrentUser me) {
        return members.findByUserIdAndStatus(me.id(), "INVITED").stream().map(m -> {
            Trip t = trips.findById(m.tripId).orElseThrow();
            return new TripInvitation(t.id, t.title, t.destination, t.startDate, m.inviterName);
        }).toList();
    }

    @PostMapping("/{id}/accept")
    TripView accept(@AuthenticationPrincipal CurrentUser me, @PathVariable long id) {
        TripMember m = invited(me, id);
        m.status = "JOINED";
        members.save(m);
        Trip t = trips.findById(id).orElseThrow();
        internal.notify(t.ownerId, "TRIP", me.name() + " is coming to " + t.destination, t.title, "/trips/" + id);
        return view(t);
    }

    @PostMapping("/{id}/decline")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void decline(@AuthenticationPrincipal CurrentUser me, @PathVariable long id) {
        members.delete(invited(me, id));
    }

    @GetMapping("/{id}/weather")
    Weather.Forecast weather(@AuthenticationPrincipal CurrentUser me, @PathVariable long id) {
        Trip t = require(me, id);
        Weather.Forecast f;
        try {
            f = weather.forecast(t.destination);
        } catch (RestClientException e) {
            throw error(HttpStatus.BAD_GATEWAY, "The weather service is not available right now");
        }
        if (f == null) throw notFound("Weather for " + t.destination);
        return f;
    }

    private Trip require(CurrentUser me, long id) {
        members.findByTripIdAndUserId(id, me.id()).filter(m -> m.status.equals("JOINED")).orElseThrow(() -> notFound("Trip"));
        return trips.findById(id).orElseThrow(() -> notFound("Trip"));
    }

    private TripMember invited(CurrentUser me, long id) {
        return members.findByTripIdAndUserId(id, me.id()).filter(m -> m.status.equals("INVITED"))
                .orElseThrow(() -> notFound("Invitation"));
    }

    private void addMember(long tripId, long userId, String name, String inviter, String status) {
        TripMember m = new TripMember();
        m.tripId = tripId;
        m.userId = userId;
        m.userName = name;
        m.inviterName = inviter;
        m.status = status;
        members.save(m);
    }

    private static void apply(Trip t, TripInput r) {
        if (r.endDate().isBefore(r.startDate())) throw error(HttpStatus.BAD_REQUEST, "The trip must end after it starts");
        t.title = r.title().trim();
        t.destination = r.destination().trim();
        t.startDate = r.startDate();
        t.endDate = r.endDate();
        t.budget = r.budget();
        t.notes = r.notes().trim();
    }

    private TripView view(Trip t) {
        return new TripView(t, members.findByTripIdOrderById(t.id), items.findByTripIdOrderByItemDateAscStartTimeAscIdAsc(t.id));
    }
}
