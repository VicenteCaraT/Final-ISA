package ar.edu.um.finalisa.service;

import ar.edu.um.finalisa.domain.*;
import ar.edu.um.finalisa.repository.*;
import ar.edu.um.finalisa.service.dto.OfflineCommand;
import ar.edu.um.finalisa.service.dto.OfflineCommand.*;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.validation.ConstraintViolationException;
import jakarta.validation.Validator;
import java.util.Objects;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@Service
public class OfflineSyncService {

    private static final Logger LOG = LoggerFactory.getLogger(OfflineSyncService.class);
    private final OfflineReceiptRepository receipts;
    private final UserRepository users;
    private final ProjectRepository projects;
    private final ProjectService projectService;
    private final TaskService taskService;
    private final EntityManager em;
    private final Validator validator;
    private final ObjectMapper mapper;

    public OfflineSyncService(
        OfflineReceiptRepository receipts,
        UserRepository users,
        ProjectRepository projects,
        ProjectService projectService,
        TaskService taskService,
        EntityManager em,
        Validator validator,
        ObjectMapper mapper
    ) {
        this.receipts = receipts;
        this.users = users;
        this.projects = projects;
        this.projectService = projectService;
        this.taskService = taskService;
        this.em = em;
        this.validator = validator;
        this.mapper = mapper;
    }

    @Transactional
    public Result apply(OfflineCommand command, String login) {
        // A database lock serializes retries from multiple tabs/devices for this user.
        User user = users.findOneByLogin(login).orElseThrow(() -> new OfflineConflictException("Usuario no disponible"));
        em.lock(user, LockModeType.PESSIMISTIC_WRITE);
        String requestJson = mapper.writeValueAsString(command);
        var previous = receipts.findById(command.operationId());
        if (previous.isPresent()) {
            var receipt = previous.orElseThrow();
            if (!receipt.getUserLogin().equals(login) || !receipt.getRequestJson().equals(requestJson)) {
                throw new OfflineConflictException("El identificador de operación ya fue utilizado con otros datos");
            }
            return mapper.readValue(receipt.getResponseJson(), Result.class);
        }
        if (command.action() != Action.CREATE && (command.entityId() == null || command.entityId() <= 0)) {
            throw new OfflineConflictException("Identificador de registro inválido");
        }
        Result result = command.entity() == EntityType.PROJECT ? applyProject(command) : applyTask(command);
        em.flush();
        receipts.saveAndFlush(new OfflineReceipt(command.operationId(), login, requestJson, mapper.writeValueAsString(result)));
        LOG.info(
            "offline_operation_applied operationId={} entity={} action={} entityId={}",
            command.operationId(),
            command.entity(),
            command.action(),
            result.entityId()
        );
        return result;
    }

    private Result applyProject(OfflineCommand command) {
        Project project =
            command.action() == Action.CREATE ? new Project() : em.find(Project.class, command.entityId(), LockModeType.PESSIMISTIC_WRITE);
        if (project == null) throw new OfflineConflictException("El proyecto ya no existe en el servidor");
        if (command.action() != Action.CREATE) checkBase(projectData(project), command.base());
        if (command.action() == Action.DELETE) {
            projectService.delete(project.getId());
            return new Result(command.operationId(), command.entityId(), null);
        }
        Data data = requireData(command);
        project.name(data.name()).description(data.description());
        validate(project);
        project = command.action() == Action.CREATE ? projectService.save(project) : projectService.update(project);
        return new Result(command.operationId(), project.getId(), projectData(project));
    }

    private Result applyTask(OfflineCommand command) {
        Task task =
            command.action() == Action.CREATE ? new Task() : em.find(Task.class, command.entityId(), LockModeType.PESSIMISTIC_WRITE);
        if (task == null) throw new OfflineConflictException("La tarea ya no existe en el servidor");
        if (command.action() != Action.CREATE) checkBase(taskData(task), command.base());
        if (command.action() == Action.DELETE) {
            taskService.delete(task.getId());
            return new Result(command.operationId(), command.entityId(), null);
        }
        Data data = requireData(command);
        if (data.projectId() == null) throw new OfflineConflictException("La tarea requiere un proyecto");
        Project project = projects
            .findById(data.projectId())
            .orElseThrow(() -> new OfflineConflictException("El proyecto de la tarea ya no existe"));
        task.title(data.title()).description(data.description()).status(data.status()).project(project);
        validate(task);
        task = command.action() == Action.CREATE ? taskService.save(task) : taskService.update(task);
        return new Result(command.operationId(), task.getId(), taskData(task));
    }

    private Data requireData(OfflineCommand command) {
        if (command.data() == null) throw new OfflineConflictException("Faltan los datos de la operación");
        return command.data();
    }

    private void checkBase(Data current, Data base) {
        if (!Objects.equals(current, base)) throw new OfflineConflictException(
            "El registro cambió en el servidor. La cola se detuvo para no sobrescribir esos cambios"
        );
    }

    private <T> void validate(T entity) {
        var violations = validator.validate(entity);
        if (!violations.isEmpty()) throw new ConstraintViolationException(violations);
    }

    private Data projectData(Project project) {
        return new Data(project.getName(), null, project.getDescription(), null, null);
    }

    private Data taskData(Task task) {
        return new Data(null, task.getTitle(), task.getDescription(), task.getStatus(), task.getProject().getId());
    }
}
