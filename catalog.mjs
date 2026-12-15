// Capability IDs are stable; exclusions must remain visible in the generated registry.
export const domains = ['purpose','architecture','repository','identity','data','contracts','reliability','security','frontend','validation','operations','governance'];
// Short prompts used to generate .ai/intake.md; the detailed reference stays in references/intake.md.
export const domainPrompts = {
  purpose: ['What must this phase deliver, and what is explicitly out of scope?','README, requirements, acceptance criteria'],
  architecture: ['Is the stack decided, or are recommendations needed? What are the module responsibilities and dependency directions?','Build manifests, module structure, design decisions'],
  repository: ['Single or multiple repositories? Branch, commit, review and release conventions? Who owns each repository?','Git boundaries, contribution guides, workflow configuration'],
  identity: ['Who may do what? Are there multiple tenants or isolation boundaries? Is missing authentication intentional?','Authentication entrypoints, permission checks, scope propagation, rejection tests'],
  data: ['What is stored, and what must never be lost or duplicated? Migration and audit-field requirements? Which write paths exist?','Models, DDL, migrations, write mechanisms, trusted actor sources'],
  contracts: ['Who consumes the interfaces? Compatibility, error, idempotency and external dependency requirements?','OpenAPI, routes, DTOs, message definitions'],
  reliability: ['Concurrency, timeout, retry and recovery expectations? Explicit capacity or SLO targets?','Jobs, queues, resource configuration, load-test and monitoring evidence'],
  security: ['Which data is sensitive? How are secrets managed, and what must be redacted from logs? Organizational requirements?','Security design, variable names, logging policy; never record secret values'],
  frontend: ['Is there a UI? Design system, accessibility target, state and form conventions?','Components, routing, design standards, interaction tests'],
  validation: ['How is acceptance determined? Which suites and environments are required?','Test scripts, discovery/exclusion configuration, recent results'],
  operations: ['Deployment targets, configuration, rollback and migration ownership?','Deployment manifests, operations guides, CI/CD'],
  governance: ['Which AI tools and clients are used? Response language, change permissions and exception owners?','Client entrypoints, existing rules, contribution guides']
};
// Which topic a domain must be read through; the generated router table is built from this.
export const domainTopics = {
  purpose: [],
  architecture: ['architecture','naming','code-normalization'],
  repository: ['governance'],
  identity: ['security'],
  data: ['data','transactions','code-normalization','sql-functions-triggers'],
  contracts: ['contracts','messaging','cross-service-contract'],
  reliability: ['capacity','transactions'],
  security: ['security','logging'],
  frontend: ['ui-foundations','ui-interactions','ui-review'],
  validation: ['testing','test-design'],
  operations: ['operations'],
  governance: ['governance']
};
// Short "when does this matter" text used as the first column of the router table.
export const domainTriggers = {
  purpose: 'Scope, phase boundary or acceptance criteria change',
  architecture: 'New module, package layout or dependency direction',
  repository: 'Git layout, branch, commit or review process',
  identity: 'Authentication, authorization or tenant scope',
  data: 'Schema, migration, write path or audit field',
  contracts: 'HTTP API, DTO, event or error code',
  reliability: 'Jobs, retries, timeouts or capacity targets',
  security: 'Secrets, sensitive data or logging of user data',
  frontend: 'UI, forms, tables or interaction states',
  validation: 'Test discovery, suites or acceptance evidence',
  operations: 'Deployment, runtime configuration or rollback',
  governance: 'Rules, exceptions, AI workflow or approvals'
};
export const topics = [
  ['architecture','Architecture and module boundaries',null],
  ['naming','Naming and domain vocabulary',null],
  ['code-normalization','Code values and their normalisation',null],
  ['security','Identity, authorization and secrets',null],
  ['data','Data access, migrations and auditing','backend'],
  ['sql-functions-triggers','SQL functions, triggers and aggregates','backend'],
  ['transactions','Transactions, concurrency and idempotency','backend'],
  ['contracts','API and schema contracts','backend'],
  ['cross-service-contract','Cross-service contracts and their consumers',null],
  ['messaging','Messages and background jobs','backend'],
  ['logging','Logging and exception handling',null],
  ['capacity','Capacity and dependency protection',null],
  ['testing','Test discovery and truthful evidence',null],
  ['test-design','Test design and case authoring',null],
  ['operations','Deployment and recovery',null],
  ['governance','Reviews, exceptions and rule maintenance',null],
  ['ui-foundations','UI foundations and components','frontend'],
  ['ui-interactions','UI interactions and accessibility','frontend'],
  ['ui-review','UI acceptance checklist','frontend']
].map(([id,title,profile])=>({id,title,profile,path:`.ai/rules/topics/${id}.md`}));
export const workflows = ['change','audit','field-trace','release','rule-maintenance','test-design'];
export const tools = ['ai.mjs','lib.mjs','check.mjs','scan.mjs','verify.mjs','gate.mjs','sync.mjs','policy.mjs','tooling.mjs','history.mjs','migrations.mjs','review.mjs','repository-review.mjs','message-review.mjs','field-review.mjs','live-fields.mjs','contract-review.mjs','wire-review.mjs','ship.mjs','ci.mjs','pushverify.mjs'];
// Writing prompts are a class of their own: they are not workflow skills, so they are generated apart from the
// ten Kiro skills and registered as `prompts`, and their client entries stay triggerable by the model.
export const prompts = ['dev-mess','func-test-mess'];
export const version = '1.0.0';
