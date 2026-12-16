import { Routes } from '@angular/router';

const routes: Routes = [
  {
    path: 'user-management',
    title: 'userManagement.home.title',
    loadChildren: () => import('./admin/user-management/user-management.routes'),
  },
  {
    path: 'authority',
    title: 'finalIsaApp.adminAuthority.home.title',
    loadChildren: () => import('./admin/authority/authority.routes'),
  },
  {
    path: 'project',
    title: 'finalIsaApp.project.home.title',
    loadChildren: () => import('./project/project.routes'),
  },
  {
    path: 'task',
    title: 'finalIsaApp.task.home.title',
    loadChildren: () => import('./task/task.routes'),
  },
  // jhipster-needle-add-entity-route - JHipster will add entity modules routes here
];

export default routes;
