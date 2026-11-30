package com.rtplan.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import lombok.*;

import java.time.LocalDate;
import java.util.List;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class OptimizeRouteRequest {

    @NotNull(message = "Driver ID is required")
    private Long driverId;

    private String createdBy;

    private LocalDate routeDate;

    @Builder.Default
    private Boolean factorInTraffic = true;

    @Builder.Default
    private Boolean avoidTolls = false;

    @Builder.Default
    private Boolean avoidHighways = false;

    @Builder.Default
    private Boolean hasFinalStop = false;

    @NotEmpty(message = "At least one stop must be provided")
    @Valid
    private List<StopInputDto> stops;

    public boolean isFactorInTraffic() {
        return factorInTraffic == null || factorInTraffic;
    }

    public boolean isAvoidTolls() {
        return Boolean.TRUE.equals(avoidTolls);
    }

    public boolean isAvoidHighways() {
        return Boolean.TRUE.equals(avoidHighways);
    }

    public boolean isHasFinalStop() {
        return Boolean.TRUE.equals(hasFinalStop);
    }
}
