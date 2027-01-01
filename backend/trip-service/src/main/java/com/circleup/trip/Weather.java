package com.circleup.trip;

import com.fasterxml.jackson.databind.JsonNode;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/** Forecasts from Open-Meteo, a public API that needs no key. Only the destination name is sent. */
@Component
class Weather {
    record Day(String date, int code, double max, double min, int rainChance) {}
    record Forecast(String place, List<Day> days) {}

    private final RestClient http;

    Weather() {
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(Duration.ofSeconds(8));
        http = RestClient.builder().requestFactory(factory).build();
    }

    /** Next 16 days, or null when the place is unknown. */
    Forecast forecast(String destination) {
        JsonNode place = http.get()
                .uri("https://geocoding-api.open-meteo.com/v1/search?count=1&name={name}", destination)
                .retrieve().body(JsonNode.class).path("results").path(0);
        if (place.isMissingNode()) return null;
        JsonNode daily = http.get()
                .uri("https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&timezone=auto&forecast_days=16"
                                + "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
                        place.path("latitude").asDouble(), place.path("longitude").asDouble())
                .retrieve().body(JsonNode.class).path("daily");
        List<Day> days = new ArrayList<>();
        for (int i = 0; i < daily.path("time").size(); i++) {
            if (daily.path("temperature_2m_max").path(i).isNull()) continue;
            days.add(new Day(daily.path("time").path(i).asText(), daily.path("weather_code").path(i).asInt(),
                    daily.path("temperature_2m_max").path(i).asDouble(), daily.path("temperature_2m_min").path(i).asDouble(),
                    daily.path("precipitation_probability_max").path(i).asInt()));
        }
        return new Forecast(place.path("name").asText() + ", " + place.path("country").asText(), days);
    }
}
