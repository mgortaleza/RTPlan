package com.rtplan.service;

import tools.jackson.databind.ObjectMapper;
import com.rtplan.config.GoogleApiProperties;
import com.rtplan.dto.request.OptimizeRouteRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class RouteOptimizationServiceTest {

    private RouteOptimizationService optimizationService;

    @BeforeEach
    void setUp() {
        GoogleApiProperties properties = new GoogleApiProperties();
        properties.getIntegrations().getGoogleMaps().setApiKey(null); // Force local fallback
        optimizationService = new RouteOptimizationService(
                RestClient.builder().build(),
                properties,
                new ObjectMapper()
        );
    }

    @Test
    @DisplayName("OptimizeRouteRequest should default routing options appropriately")
    void testOptimizeRouteRequestDefaults() {
        OptimizeRouteRequest request = OptimizeRouteRequest.builder()
                .driverId(1L)
                .build();

        assertTrue(request.isFactorInTraffic(), "factorInTraffic should default to true");
        assertFalse(request.isAvoidTolls(), "avoidTolls should default to false");
        assertFalse(request.isAvoidHighways(), "avoidHighways should default to false");
    }

    @Test
    @DisplayName("Should handle empty and 1-2 stops without calling external API")
    void testSmallStops() {
        assertTrue(optimizationService.optimizeRouteSequence(List.of()).isEmpty());

        var stop1 = RouteOptimizationService.OptimizableStop.builder()
                .originalIndex(0)
                .address("Origin, CA")
                .latitude(BigDecimal.valueOf(34.05))
                .longitude(BigDecimal.valueOf(-118.25))
                .build();

        var sequenced = optimizationService.optimizeRouteSequence(List.of(stop1));
        assertEquals(1, sequenced.size());
        assertEquals(0, sequenced.get(0).getOptimizedSequence());

        var stop2 = RouteOptimizationService.OptimizableStop.builder()
                .originalIndex(1)
                .address("Destination, CA")
                .latitude(BigDecimal.valueOf(34.06))
                .longitude(BigDecimal.valueOf(-118.26))
                .build();

        var sequenced2 = optimizationService.optimizeRouteSequence(List.of(stop1, stop2), true, true, false);
        assertEquals(2, sequenced2.size());
        assertEquals(0, sequenced2.get(0).getOptimizedSequence());
        assertEquals(1, sequenced2.get(1).getOptimizedSequence());
    }

    @Test
    @DisplayName("Should fall back to local heuristic TSP when API key is unset")
    void testLocalTspFallback() {
        var s1 = RouteOptimizationService.OptimizableStop.builder()
                .originalIndex(0)
                .address("Start")
                .latitude(BigDecimal.valueOf(34.0))
                .longitude(BigDecimal.valueOf(-118.0))
                .build();

        var s2 = RouteOptimizationService.OptimizableStop.builder()
                .originalIndex(1)
                .address("Far")
                .latitude(BigDecimal.valueOf(35.0))
                .longitude(BigDecimal.valueOf(-119.0))
                .build();

        var s3 = RouteOptimizationService.OptimizableStop.builder()
                .originalIndex(2)
                .address("Near")
                .latitude(BigDecimal.valueOf(34.01))
                .longitude(BigDecimal.valueOf(-118.01))
                .build();

        List<RouteOptimizationService.SequencedStop> result =
                optimizationService.optimizeRouteSequence(List.of(s1, s2, s3), true, false, false);

        assertEquals(3, result.size());
        assertEquals(0, result.get(0).getStop().getOriginalIndex()); // Start is sequence 0
        assertEquals(2, result.get(1).getStop().getOriginalIndex()); // Near visited before Far
        assertEquals(1, result.get(2).getStop().getOriginalIndex()); // Far visited last
    }

    @Test
    @DisplayName("Should keep explicit Final Stop locked at the end even when closer to origin")
    void testLockedFinalStop() {
        var origin = RouteOptimizationService.OptimizableStop.builder()
                .originalIndex(0)
                .address("Origin Depot")
                .latitude(BigDecimal.valueOf(34.0))
                .longitude(BigDecimal.valueOf(-118.0))
                .build();

        var farDelivery = RouteOptimizationService.OptimizableStop.builder()
                .originalIndex(1)
                .address("Far Delivery")
                .latitude(BigDecimal.valueOf(35.0))
                .longitude(BigDecimal.valueOf(-119.0))
                .build();

        var nearFinalStop = RouteOptimizationService.OptimizableStop.builder()
                .originalIndex(2)
                .address("Pinned Final Stop Near Origin")
                .latitude(BigDecimal.valueOf(34.001))
                .longitude(BigDecimal.valueOf(-118.001))
                .build();

        List<RouteOptimizationService.SequencedStop> result =
                optimizationService.optimizeRouteSequence(
                        List.of(origin, farDelivery, nearFinalStop), true, false, false, true);

        assertEquals(3, result.size());
        assertEquals(0, result.get(0).getStop().getOriginalIndex(), "Origin must be first");
        assertEquals(1, result.get(1).getStop().getOriginalIndex(), "Intermediate delivery visited before final");
        assertEquals(2, result.get(2).getStop().getOriginalIndex(), "Pinned Final Stop must remain last");
    }
}
