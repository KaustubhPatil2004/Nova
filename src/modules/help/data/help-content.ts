import { HelpCategory, HelpFaq } from '../interfaces/help.interface';

/**
 * Canonical Help Center content (source of truth for the backend Help API).
 *
 * This is deliberately a plain data module — no logic, no framework imports — so non-engineers can
 * edit copy without risk. The frontend keeps a structurally identical bundled copy for offline/lazy
 * use and can also fetch this over the API. Kept as a `.ts` constant (rather than JSON) because the
 * backend build does not copy loose JSON assets into `dist`; a compiled module ships reliably.
 *
 * Route ids (e.g. '/test-reports', '/work-flows') mirror the frontend router so contextual help can
 * map the current screen to the right category.
 */
export const HELP_CATEGORIES: HelpCategory[] = [
  {
    id: 'getting-started',
    title: 'Getting Started',
    description: 'Learn the basics and set up your account.',
    icon: 'RocketLaunch',
    keywords: ['start', 'begin', 'setup', 'account', 'onboarding', 'basics', 'intro'],
    routes: ['/', '/dashboard'],
    articles: [
      {
        id: 'gs-overview',
        title: 'Overview',
        description: 'What NOVA is and how the pieces fit together.',
        keywords: ['overview', 'introduction', 'platform', 'nova'],
        sections: [
          {
            heading: 'What is NOVA?',
            body: 'NOVA is a no-code visual automation platform. You build Test Actions, compose them into Workflows (test cases), group Workflows into Suites, execute those Suites against live environments, and review Execution Reports — all without writing code.',
          },
          {
            heading: 'The core building blocks',
            body: 'Test Actions are the smallest reusable steps. Workflows chain actions into a business flow. Suites bundle Workflows for execution. Global Properties hold reusable environment values shared across everything.',
          },
        ],
      },
      {
        id: 'gs-first-test-case',
        title: 'Create your first Workflow',
        description: 'Build your first workflow from reusable Test Actions.',
        keywords: ['create', 'workflow', 'test case', 'first', 'build'],
        sections: [
          {
            heading: 'Steps',
            body: '1. Open Test Actions and create the steps you need. 2. Go to Workflows and add a new Workflow. 3. Drag your actions into the Workflow canvas in order. 4. Save. Your Workflow is now available to add to a Suite.',
          },
        ],
      },
      {
        id: 'gs-first-suite',
        title: 'Execute your first Suite',
        description: 'Run a Suite and watch it live.',
        keywords: ['execute', 'run', 'suite', 'first'],
        sections: [
          {
            heading: 'Steps',
            body: '1. Create a Suite and add one or more Workflows. 2. Open Suite Execution and pick your Suite. 3. Start the run and monitor live status as each step executes.',
          },
        ],
      },
      {
        id: 'gs-view-reports',
        title: 'View Reports',
        description: 'Find and read your Execution Reports.',
        keywords: ['reports', 'results', 'view', 'execution report'],
        sections: [
          {
            heading: 'Where to look',
            body: 'Open Test Reports to see every executed Workflow with its latest status and timestamp. Click a row to drill into step-by-step results and failure details.',
          },
        ],
      },
      {
        id: 'gs-common-workflow',
        title: 'Common Workflow',
        description: 'The end-to-end path most teams follow.',
        keywords: ['workflow', 'common', 'end to end', 'process'],
        sections: [
          {
            heading: 'The typical loop',
            body: 'Author Actions → assemble a Workflow → add it to a Suite → execute the Suite → review Reports → fix and re-run. Global Properties keep environment values consistent across every run.',
          },
        ],
        video: {
          title: 'NOVA in 5 minutes',
          description: 'A quick tour of the end-to-end authoring and execution flow.',
          youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          thumbnail: 'https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
          duration: '5:00',
        },
      },
    ],
  },
  {
    id: 'test-management',
    title: 'Test Management',
    description: 'Create and manage Test Cases, Test Actions, Workflows and Suites.',
    icon: 'FactCheck',
    keywords: ['test', 'action', 'workflow', 'suite', 'manage', 'author', 'test case'],
    routes: ['/test-actions', '/work-flows', '/test-suites'],
    articles: [
      {
        id: 'tm-actions',
        title: 'Test Actions',
        description: 'Create and reuse the smallest test steps.',
        keywords: ['action', 'step', 'reuse', 'toolbox'],
        sections: [
          {
            heading: 'Authoring actions',
            body: 'A Test Action is a single reusable step (click, type, verify, API call). Build it once and reuse it across many Workflows. Edit an action from the Test Actions screen.',
          },
        ],
      },
      {
        id: 'tm-workflows',
        title: 'Workflows',
        description: 'Chain actions into a business flow.',
        keywords: ['workflow', 'test case', 'chain', 'canvas', 'flow'],
        sections: [
          {
            heading: 'Building a Workflow',
            body: 'Open a Workflow and drag actions onto the canvas in the order they should run. Workflows are what you group into Suites for execution.',
          },
        ],
      },
      {
        id: 'tm-suites',
        title: 'Test Suites',
        description: 'Group Workflows for execution.',
        keywords: ['suite', 'group', 'bundle', 'batch'],
        sections: [
          {
            heading: 'Organising suites',
            body: 'A Suite is a collection of Workflows executed together. Add or remove Workflows, then run the whole Suite from Suite Execution.',
          },
        ],
      },
    ],
  },
  {
    id: 'execution',
    title: 'Execution',
    description: 'Execute Suites, monitor execution and view live status.',
    icon: 'PlayCircle',
    keywords: ['execute', 'run', 'suite', 'monitor', 'live', 'status', 'queue', 'retry', 'stop'],
    routes: ['/suite-execution'],
    articles: [
      {
        id: 'ex-run-suite',
        title: 'Run Suite',
        description: 'Start a Suite execution.',
        keywords: ['run', 'start', 'suite', 'execute'],
        sections: [
          {
            heading: 'Starting a run',
            body: 'From Suite Execution, choose a Suite and press Run. Execution is queued and begins as soon as a runner is free.',
          },
        ],
      },
      {
        id: 'ex-stop',
        title: 'Stop Execution',
        description: 'Halt a run in progress.',
        keywords: ['stop', 'cancel', 'abort', 'halt'],
        sections: [
          {
            heading: 'Stopping',
            body: 'Use Stop on an in-progress run to halt remaining steps. Already-completed steps keep their recorded results.',
          },
        ],
      },
      {
        id: 'ex-retry',
        title: 'Retry',
        description: 'Re-run failed executions.',
        keywords: ['retry', 're-run', 'rerun', 'again'],
        sections: [
          {
            heading: 'Retrying',
            body: 'After a failure, Retry re-queues the Suite (or the failed Workflows) without rebuilding anything. Useful for flaky-environment failures.',
          },
        ],
      },
      {
        id: 'ex-status',
        title: 'Execution Status',
        description: 'Understand live and final statuses.',
        keywords: ['status', 'queue', 'running', 'passed', 'failed', 'live'],
        sections: [
          {
            heading: 'Status values',
            body: 'Queued → Running → Passed/Failed. Live status updates stream as each step completes so you can watch progress in real time.',
          },
        ],
      },
      {
        id: 'ex-failure-reasons',
        title: 'Failure Reasons',
        description: 'Why executions fail and what to check.',
        keywords: ['failure', 'failed', 'error', 'reason', 'debug'],
        sections: [
          {
            heading: 'Common causes',
            body: 'Locator not found, environment down, timeout, or bad Global Property values are the usual suspects. Open the report to see the failing step and its message.',
          },
        ],
      },
    ],
  },
  {
    id: 'reports',
    title: 'Reports',
    description: 'Understand Execution Reports and failures.',
    icon: 'Assessment',
    keywords: ['report', 'result', 'execution report', 'export', 'failure', 'pass', 'fail'],
    routes: ['/test-reports'],
    articles: [
      {
        id: 'rp-execution-reports',
        title: 'Execution Reports',
        description: 'Read pass/fail results per Workflow.',
        keywords: ['execution report', 'results', 'pass', 'fail', 'summary'],
        sections: [
          {
            heading: 'Reading a report',
            body: 'The Test Reports list shows each executed Workflow, its latest status and timestamp. Totals and passed counts sit at the top. Click a row for step-level detail.',
          },
        ],
      },
      {
        id: 'rp-failed-reports',
        title: 'Failed Reports',
        description: 'Investigate failures quickly.',
        keywords: ['failed', 'failure', 'error', 'investigate'],
        sections: [
          {
            heading: 'Drilling in',
            body: 'Open a failed report to find the exact failing step, its error message and any captured screenshot, so you can reproduce and fix the issue.',
          },
        ],
      },
      {
        id: 'rp-export',
        title: 'Export Reports',
        description: 'Share results outside NOVA.',
        keywords: ['export', 'download', 'share', 'csv'],
        sections: [
          {
            heading: 'Exporting',
            body: 'Use the report screen to export results for sharing with stakeholders or attaching to a ticket.',
          },
        ],
      },
    ],
  },
  {
    id: 'global-properties',
    title: 'Global Properties',
    description: 'Configure reusable environment variables.',
    icon: 'Settings',
    keywords: ['global', 'property', 'variable', 'environment', 'config', 'reusable', 'secret'],
    routes: ['/global-properties'],
    articles: [
      {
        id: 'gp-overview',
        title: 'What are Global Properties?',
        description: 'Reusable values shared across tests.',
        keywords: ['global property', 'variable', 'environment', 'reuse'],
        sections: [
          {
            heading: 'Purpose',
            body: 'Global Properties are named values (URLs, credentials, environment names) referenced across Actions and Workflows, so you change a value in one place instead of everywhere.',
          },
        ],
      },
      {
        id: 'gp-protected',
        title: 'Protected properties',
        description: 'Store sensitive values safely.',
        keywords: ['protected', 'secret', 'sensitive', 'encrypt', 'password'],
        sections: [
          {
            heading: 'Marking as protected',
            body: 'Enable "Protected" when saving a property to encrypt sensitive values. Protected values are hidden in the UI and never returned in plain text by list APIs.',
          },
        ],
      },
    ],
  },
  {
    id: 'troubleshooting',
    title: 'Troubleshooting',
    description: 'Common problems and solutions.',
    icon: 'Build',
    keywords: ['troubleshoot', 'problem', 'issue', 'fix', 'solution', 'error', 'help'],
    routes: [],
    articles: [
      {
        id: 'ts-locator-not-found',
        title: 'Locator not found',
        description: 'A step cannot find its target element.',
        keywords: ['locator', 'element', 'not found', 'selector'],
        sections: [
          {
            heading: 'Problem',
            body: 'Execution fails with "element not found" for a step.',
          },
          {
            heading: 'Solution',
            body: 'Re-generate the locator for the action, confirm the target page has loaded before the step runs, and check the environment matches the one the locator was captured on.',
            image: '',
          },
        ],
      },
      {
        id: 'ts-auth-expired',
        title: 'Session/login issues',
        description: 'You are redirected to login unexpectedly.',
        keywords: ['login', 'session', 'unauthorized', '401', 'token', 'expired'],
        sections: [
          {
            heading: 'Problem',
            body: 'The app bounces you to the login screen mid-session.',
          },
          {
            heading: 'Solution',
            body: 'Your auth token expired. Log back in. If it recurs quickly, clear the Authorization cookie and sign in again.',
          },
        ],
      },
      {
        id: 'ts-execution-stuck',
        title: 'Execution stuck in Queued',
        description: 'A run never leaves the queue.',
        keywords: ['queue', 'stuck', 'pending', 'not running', 'hang'],
        sections: [
          {
            heading: 'Problem',
            body: 'A Suite stays Queued and never starts.',
          },
          {
            heading: 'Solution',
            body: 'A runner may be busy or unavailable. Wait for the current run to finish, or Stop and Retry. If it persists, contact support with the execution id.',
          },
        ],
      },
    ],
  },
];

/** Accordion FAQs, grouped by category label. */
export const HELP_FAQS: HelpFaq[] = [
  {
    id: 'faq-what-is-workflow',
    category: 'Getting Started',
    question: 'What is a Workflow?',
    answer: 'A Workflow (also called a test case) is an ordered chain of Test Actions that models one business flow. Workflows are grouped into Suites for execution.',
    keywords: ['workflow', 'test case', 'what is'],
  },
  {
    id: 'faq-run-suite',
    category: 'Execution',
    question: 'How do I run a Suite?',
    answer: 'Open Suite Execution, select a Suite, and press Run. You can monitor live status as each step executes.',
    keywords: ['run', 'suite', 'execute', 'start'],
  },
  {
    id: 'faq-why-failed',
    category: 'Reports',
    question: 'Why did my execution fail?',
    answer: 'Open the Execution Report and read the failing step message. Common causes are a missing locator, an unavailable environment, a timeout, or an incorrect Global Property value.',
    keywords: ['failed', 'failure', 'why', 'report', 'error'],
  },
  {
    id: 'faq-protect-property',
    category: 'Global Properties',
    question: 'How do I store a secret value?',
    answer: 'When saving a Global Property, enable "Protected". The value is encrypted, hidden in the UI, and never returned in plain text.',
    keywords: ['secret', 'protected', 'password', 'global property', 'encrypt'],
  },
  {
    id: 'faq-retry',
    category: 'Execution',
    question: 'Can I retry only the failed parts?',
    answer: 'Yes. After a failure, use Retry to re-queue the Suite or the failed Workflows without rebuilding anything.',
    keywords: ['retry', 'rerun', 'failed', 'again'],
  },
];
