package ar.edu.um.finalisa.service;

public class ProjectHasTasksException extends RuntimeException {

    public ProjectHasTasksException() {
        super("El proyecto tiene tareas asociadas");
    }
}
