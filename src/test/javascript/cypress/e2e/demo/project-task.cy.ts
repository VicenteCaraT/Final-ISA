describe('Flujo mínimo de proyectos y tareas', () => {
  let projectId: number | undefined;
  let taskId: number | undefined;
  let token = '';

  afterEach(() => {
    if (token) {
      const headers = { Authorization: `Bearer ${token}` };
      if (taskId) cy.request({ method: 'DELETE', url: `/api/tasks/${taskId}`, headers });
      if (projectId) cy.request({ method: 'DELETE', url: `/api/projects/${projectId}`, headers });
    }
  });

  it('inicia sesión, crea un proyecto y completa una tarea', () => {
    const suffix = `cypress-${Date.now()}-${Cypress._.random(1000000)}`;
    const projectName = `Proyecto ${suffix}`;
    const title = `Tarea ${suffix}`;

    cy.intercept('POST', '/api/authenticate').as('login');
    cy.visit('/login');
    cy.get('[data-cy="username"]').type('admin');
    cy.get('[data-cy="password"]').type('admin', { log: false });
    cy.get('[data-cy="submit"]').click();
    cy.wait('@login').then(({ response }) => {
      expect(response?.statusCode).to.equal(200);
      token = response?.body.id_token;
    });
    cy.get('#home-logged-message').should('be.visible');

    cy.visit('/project');
    cy.get('[data-cy="entityCreateButton"]').click();
    cy.get('[data-cy="name"]').type(projectName);
    cy.intercept('POST', '/api/projects').as('createProject');
    cy.get('[data-cy="entityCreateSaveButton"]').click();
    cy.wait('@createProject').then(({ response }) => {
      expect(response?.statusCode).to.equal(201);
      projectId = response?.body.id;
    });
    cy.contains('[data-cy="entityTable"]', projectName).should('be.visible');

    cy.visit('/task');
    cy.get('[data-cy="entityCreateButton"]').click();
    cy.get('[data-cy="title"]').type(title);
    cy.get('[data-cy="status"]').select('PENDIENTE');
    cy.get('[data-cy="project"]').select(projectName);
    cy.intercept('POST', '/api/tasks').as('createTask');
    cy.get('[data-cy="entityCreateSaveButton"]').click();
    cy.wait('@createTask').then(({ response }) => {
      expect(response?.statusCode).to.equal(201);
      taskId = response?.body.id;
    });
    cy.contains('[data-cy="entityTable"]', title).find('[data-cy="entityEditButton"]').click();
    cy.get('[data-cy="status"]').select('HECHA');
    cy.intercept('PUT', '/api/tasks/*').as('updateTask');
    cy.get('[data-cy="entityCreateSaveButton"]').click();
    cy.wait('@updateTask').its('response.statusCode').should('equal', 200);
    cy.contains('[data-cy="entityTable"]', title).should('contain.text', 'HECHA');
    cy.then(() => {
      cy.request({ url: `/api/tasks/${taskId}`, headers: { Authorization: `Bearer ${token}` } })
        .its('body.status')
        .should('equal', 'HECHA');
    });
  });
});
