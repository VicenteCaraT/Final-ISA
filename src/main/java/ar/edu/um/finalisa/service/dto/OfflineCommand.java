package ar.edu.um.finalisa.service.dto;

import ar.edu.um.finalisa.domain.enumeration.TaskStatus;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record OfflineCommand(
    @NotNull UUID operationId,
    @NotNull EntityType entity,
    @NotNull Action action,
    Long entityId,
    Data data,
    Data base
) {
    public enum EntityType {
        PROJECT,
        TASK,
    }

    public enum Action {
        CREATE,
        UPDATE,
        DELETE,
    }

    public record Data(String name, String title, String description, TaskStatus status, Long projectId) {}

    public record Result(UUID operationId, Long entityId, Data data) {}
}
