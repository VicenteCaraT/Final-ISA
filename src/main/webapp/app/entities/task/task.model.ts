import { TaskStatus } from 'app/entities/enumerations/task-status.model';
import { IProject } from 'app/entities/project/project.model';

export interface ITask {
  id: number;
  title?: string | null;
  description?: string | null;
  status?: keyof typeof TaskStatus | null;
  project?: IProject | null;
}

export type NewTask = Omit<ITask, 'id'> & { id: null };
