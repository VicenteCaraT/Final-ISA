package ar.edu.um.finalisa.web.rest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import ar.edu.um.finalisa.IntegrationTest;
import ar.edu.um.finalisa.domain.Project;
import ar.edu.um.finalisa.domain.Task;
import ar.edu.um.finalisa.domain.enumeration.TaskStatus;
import ar.edu.um.finalisa.repository.*;
import ar.edu.um.finalisa.service.dto.OfflineCommand;
import ar.edu.um.finalisa.service.dto.OfflineCommand.*;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@IntegrationTest
@AutoConfigureMockMvc
@WithMockUser(username = "admin")
@Transactional
class OfflineSyncResourceIT {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private ObjectMapper mapper;

    @Autowired
    private ProjectRepository projects;

    @Autowired
    private TaskRepository tasks;

    @Autowired
    private OfflineReceiptRepository receipts;

    @Test
    void retryingCreateReturnsSameIdWithoutDuplicate() throws Exception {
        long count = projects.count();
        var command = new OfflineCommand(UUID.randomUUID(), EntityType.PROJECT, Action.CREATE, null, projectData("Offline"), null);
        String first = send(command, 200);
        String second = send(command, 200);
        assertThat(second).isEqualTo(first);
        assertThat(projects.count()).isEqualTo(count + 1);
    }

    @Test
    void reusingOperationIdForDifferentPayloadIsRejected() throws Exception {
        UUID id = UUID.randomUUID();
        send(new OfflineCommand(id, EntityType.PROJECT, Action.CREATE, null, projectData("Primero"), null), 200);
        send(new OfflineCommand(id, EntityType.PROJECT, Action.CREATE, null, projectData("Otro"), null), 409);
    }

    @Test
    void concurrentServerEditRejectsStaleUpdateAndKeepsServerValue() throws Exception {
        Project project = projects.saveAndFlush(new Project().name("Servidor actualizado"));
        var command = new OfflineCommand(
            UUID.randomUUID(),
            EntityType.PROJECT,
            Action.UPDATE,
            project.getId(),
            projectData("Cambio offline"),
            projectData("Valor anterior")
        );
        send(command, 409);
        assertThat(projects.findById(project.getId()).orElseThrow().getName()).isEqualTo("Servidor actualizado");
        assertThat(receipts.existsById(command.operationId())).isFalse();
    }

    @Test
    void projectDeletionStillRejectsAssociatedTasks() throws Exception {
        Project project = projects.saveAndFlush(new Project().name("Proyecto"));
        tasks.saveAndFlush(new Task().title("Tarea").status(TaskStatus.PENDIENTE).project(project));
        send(new OfflineCommand(UUID.randomUUID(), EntityType.PROJECT, Action.DELETE, project.getId(), null, projectData("Proyecto")), 400);
        assertThat(projects.existsById(project.getId())).isTrue();
    }

    @Test
    void canCreateUpdateAndDeleteTaskAndRetryDeletion() throws Exception {
        Project project = projects.saveAndFlush(new Project().name("Proyecto"));
        Data initial = new Data(null, "Tarea offline", null, TaskStatus.PENDIENTE, project.getId());
        String response = send(new OfflineCommand(UUID.randomUUID(), EntityType.TASK, Action.CREATE, null, initial, null), 200);
        long id = mapper.readTree(response).get("entityId").asLong();
        Data updated = new Data(null, "Editada offline", null, TaskStatus.HECHA, project.getId());
        send(new OfflineCommand(UUID.randomUUID(), EntityType.TASK, Action.UPDATE, id, updated, initial), 200);
        assertThat(tasks.findById(id).orElseThrow().getStatus()).isEqualTo(TaskStatus.HECHA);
        var deletion = new OfflineCommand(UUID.randomUUID(), EntityType.TASK, Action.DELETE, id, null, updated);
        send(deletion, 200);
        send(deletion, 200);
        assertThat(tasks.existsById(id)).isFalse();
    }

    @Test
    void validatesEntitiesBeforePersistingOrAcknowledging() throws Exception {
        var command = new OfflineCommand(UUID.randomUUID(), EntityType.PROJECT, Action.CREATE, null, projectData(null), null);
        send(command, 400);
        assertThat(receipts.existsById(command.operationId())).isFalse();
    }

    private Data projectData(String name) {
        return new Data(name, null, null, null, null);
    }

    private String send(OfflineCommand command, int expected) throws Exception {
        return mvc
            .perform(post("/api/offline-sync").contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsBytes(command)))
            .andExpect(status().is(expected))
            .andReturn()
            .getResponse()
            .getContentAsString();
    }
}
