package ar.edu.um.finalisa.service;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

import ar.edu.um.finalisa.repository.ProjectRepository;
import ar.edu.um.finalisa.repository.TaskRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class ProjectServiceTest {

    @Mock
    private ProjectRepository projectRepository;

    @Mock
    private TaskRepository taskRepository;

    private ProjectService service;

    @BeforeEach
    void setUp() {
        service = new ProjectService(projectRepository, taskRepository);
    }

    @Test
    void rejectsDeletionWhenProjectHasTasks() {
        when(taskRepository.existsByProjectId(1L)).thenReturn(true);

        assertThatThrownBy(() -> service.delete(1L))
            .isInstanceOf(ProjectHasTasksException.class)
            .hasMessage("El proyecto tiene tareas asociadas");

        verify(projectRepository, never()).deleteById(anyLong());
    }

    @Test
    void deletesProjectWithoutTasks() {
        when(taskRepository.existsByProjectId(1L)).thenReturn(false);

        service.delete(1L);

        verify(projectRepository).deleteById(1L);
    }
}
