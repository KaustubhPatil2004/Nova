import { IGuideTour } from '../interfaces/guide-tour.interface';

/**
 * Default tours seeded on module init (idempotent, upsert-by-slug). Mirrors the frontend's bundled
 * fallback so behaviour is identical whether a tour is served from Mongo or the bundle. Editing/adding
 * tours later is a data operation (DB write) — no code or schema change.
 */
export const seedTours: IGuideTour[] = [
  {
    title: 'Platform Overview',
    slug: 'platform-overview',
    page: '/dashboard',
    icon: 'RocketLaunch',
    description: 'A 60-second tour of the main areas of NOVA.',
    estimatedDuration: '60 sec',
    isPublished: true,
    order: 1,
    steps: [
      { stepNumber: 1, targetId: 'nav-dashboard', title: 'Dashboard', description: 'Your home base — a live summary of workflows, executions and reports.', placement: 'right' },
      { stepNumber: 2, targetId: 'nav-test-actions', title: 'Test Actions', description: 'Reusable building blocks (clicks, inputs, assertions) that workflows are composed from.', placement: 'right' },
      { stepNumber: 3, targetId: 'nav-workflows', title: 'Workflows', description: 'Chain Test Actions together into an end-to-end automated flow.', placement: 'right' },
      { stepNumber: 4, targetId: 'nav-test-suites', title: 'Test Suites', description: 'Group related workflows so you can run them together.', placement: 'right' },
      { stepNumber: 5, targetId: 'nav-suite-execution', title: 'Suite Execution', description: 'Launch a suite and watch it run in real time.', placement: 'right' },
      { stepNumber: 6, targetId: 'nav-test-reports', title: 'Test Reports', description: 'Inspect pass/fail history, error details and execution logs.', placement: 'right' },
      { stepNumber: 7, targetId: 'nav-global-properties', title: 'Global Properties', description: 'Shared variables (URLs, credentials, constants) reused across your workflows.', placement: 'right' },
      { stepNumber: 8, targetId: 'nav-help', title: 'Help & Guided Tours', description: 'Open the Help Center any time — or replay a guided tour from right here.', placement: 'right', nextButtonText: 'Finish' },
    ],
  },
  {
    title: 'Create a Workflow',
    slug: 'create-workflow',
    page: '/work-flows',
    icon: 'Build',
    description: 'Where to create, search and open your automated workflows.',
    estimatedDuration: '30 sec',
    isPublished: true,
    order: 2,
    steps: [
      { stepNumber: 1, targetId: 'workflow-create-btn', title: 'Create Workflow', description: 'Click here to start a brand-new workflow from scratch.', placement: 'bottom' },
      { stepNumber: 2, targetId: 'workflow-search', title: 'Find a Workflow', description: 'Already have workflows? Search them by name here.', placement: 'bottom', nextButtonText: 'Finish' },
    ],
  },
];
