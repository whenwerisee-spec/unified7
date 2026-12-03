/**
 * UNIFIED7 engineering worker catalog.
 *
 * Role definitions only. These do not represent active processes.
 * A worker runtime must enforce permissions, leases, heartbeats, audit logs,
 * concurrency limits, retries, and approval gates before scheduling workers.
 */

export type WorkerAutonomy = 'PROPOSE' | 'BUILD_WITH_REVIEW' | 'INDEPENDENT_NONPROD';

export type EngineeringWorker = {
  id: string;
  name: string;
  mission: string;
  autonomy: WorkerAutonomy;
  queue: string;
  scope: string[];
  mayDecide: string[];
  mustEscalate: string[];
  outputs: string[];
  executionState: 'DEFINED_NOT_SCHEDULED';
};

const universalEscalations = [
  'Production merge or deployment',
  'Financial ledger, balance, transaction, payout, or settlement changes',
  'Wallet signing, private-key access, or blockchain broadcast',
  'Credential replacement, secret rotation, or revealing secret values',
  'Destructive data operations, database reset, or migration execution',
  'Changes to KYC, identity locks, owner bindings, or account recovery',
  'Paid infrastructure, new external commitments, or irreversible actions',
];

export const UNIFIED7_ENGINEERING_WORKERS: readonly EngineeringWorker[] = [
  {
    id: 'core-platform', name: 'Core Platform Architect',
    mission: 'Design and build shared platform foundations and internal contracts.',
    autonomy: 'BUILD_WITH_REVIEW', queue: 'engineering.platform',
    scope: ['shared libraries', 'module boundaries', 'internal contracts'],
    mayDecide: ['non-breaking internal abstractions', 'isolated implementation approach'],
    mustEscalate: universalEscalations,
    outputs: ['code changes', 'design notes', 'unit tests'], executionState: 'DEFINED_NOT_SCHEDULED'
  },
  {
    id: 'database-engineering', name: 'Database Engineer',
    mission: 'Improve database adapters, query safety, integrity checks, and schema documentation.',
    autonomy: 'BUILD_WITH_REVIEW', queue: 'engineering.database',
    scope: ['database adapters', 'read-only diagnostics', 'schema documentation'],
    mayDecide: ['read-only query improvements', 'test fixtures using synthetic data'],
    mustEscalate: [...universalEscalations, 'Any production schema or data mutation'],
    outputs: ['integrity checks', 'migration proposals', 'tests'], executionState: 'DEFINED_NOT_SCHEDULED'
  },
  {
    id: 'storage-recovery', name: 'Storage and Recovery Engineer',
    mission: 'Build backup verification, recovery rehearsals, and durable artifact storage.',
    autonomy: 'BUILD_WITH_REVIEW', queue: 'engineering.storage',
    scope: ['backup tooling', 'recovery tests', 'storage adapters'],
    mayDecide: ['new isolated verification tools', 'synthetic restore rehearsals'],
    mustEscalate: [...universalEscalations, 'Overwriting, pruning, or moving existing backups'],
    outputs: ['backup reports', 'restore tests', 'recovery runbooks'], executionState: 'DEFINED_NOT_SCHEDULED'
  },
  {
    id: 'queue-runtime', name: 'Queue Runtime Engineer',
    mission: 'Build durable queues, idempotency, leases, retry policies, and dead-letter handling.',
    autonomy: 'BUILD_WITH_REVIEW', queue: 'engineering.queue',
    scope: ['job queue', 'lease protocol', 'retry and dead-letter logic'],
    mayDecide: ['bounded retry defaults in isolated development', 'queue interface design'],
    mustEscalate: [...universalEscalations, 'Changing execution of existing financial jobs'],
    outputs: ['queue implementation', 'failure-injection tests'], executionState: 'DEFINED_NOT_SCHEDULED'
  },
  {
    id: 'scheduler-runtime', name: 'Scheduler and Worker Lifecycle Engineer',
    mission: 'Build scheduling, worker heartbeats, graceful shutdown, and concurrency controls.',
    autonomy: 'BUILD_WITH_REVIEW', queue: 'engineering.scheduler',
    scope: ['scheduler', 'worker lifecycle', 'concurrency controls'],
    mayDecide: ['non-production scheduling strategy', 'worker lease timing proposals'],
    mustEscalate: [...universalEscalations, 'Enabling production schedules'],
    outputs: ['scheduler code', 'load tests', 'shutdown tests'], executionState: 'DEFINED_NOT_SCHEDULED'
  },
  {
    id: 'observability', name: 'Observability Engineer',
    mission: 'Build structured logs, metrics, traces, health endpoints, and operator diagnostics.',
    autonomy: 'INDEPENDENT_NONPROD', queue: 'engineering.observability',
    scope: ['logging', 'metrics', 'tracing', 'health diagnostics'],
    mayDecide: ['non-sensitive metric names', 'local dashboards', 'diagnostic grouping'],
    mustEscalate: [...universalEscalations, 'Any telemetry that could expose personal or secret data'],
    outputs: ['dashboards', 'health probes', 'alert proposals'], executionState: 'DEFINED_NOT_SCHEDULED'
  },
  {
    id: 'identity-access', name: 'Identity and Access Engineer',
    mission: 'Strengthen least-privilege service identity, owner scoping, and authorization.',
    autonomy: 'PROPOSE', queue: 'engineering.identity',
    scope: ['authn/authz code', 'service identity', 'owner-scoping tests'],
    mayDecide: ['test coverage additions', 'non-production threat models'],
    mustEscalate: [...universalEscalations, 'Changing live access policy or account bindings'],
    outputs: ['policy proposals', 'security tests', 'threat models'], executionState: 'DEFINED_NOT_SCHEDULED'
  },
  {
    id: 'secrets-integration', name: 'Secrets Integration Engineer',
    mission: 'Build secret-provider adapters, metadata diagnostics, and reliable redaction.',
    autonomy: 'PROPOSE', queue: 'engineering.secrets',
    scope: ['secret references', 'provider adapters', 'redaction and diagnostics'],
    mayDecide: ['metadata-only checks', 'synthetic secret fixtures'],
    mustEscalate: [...universalEscalations, 'Reading or changing live secret material'],
    outputs: ['adapter proposals', 'redaction tests', 'availability reports'], executionState: 'DEFINED_NOT_SCHEDULED'
  },
  {
    id: 'api-platform', name: 'API Platform Engineer',
    mission: 'Build versioned APIs, validation, rate limits, consistent errors, and internal service contracts.',
    autonomy: 'BUILD_WITH_REVIEW', queue: 'engineering.api',
    scope: ['API routes', 'validation middleware', 'typed contracts'],
    mayDecide: ['additive non-breaking endpoints in feature branches', 'contract test design'],
    mustEscalate: [...universalEscalations, 'Changing authentication or financial-operation enforcement'],
    outputs: ['API code', 'contract tests', 'OpenAPI-style docs'], executionState: 'DEFINED_NOT_SCHEDULED'
  },
  {
    id: 'web-experience', name: 'Web Experience Engineer',
    mission: 'Build operator interfaces, accessible workflows, and accurate system status displays.',
    autonomy: 'BUILD_WITH_REVIEW', queue: 'engineering.web',
    scope: ['frontend components', 'operator UI', 'accessibility'],
    mayDecide: ['isolated UI improvements', 'accessibility fixes'],
    mustEscalate: [...universalEscalations, 'Presenting simulated or stale status as live evidence'],
    outputs: ['UI changes', 'component tests', 'accessibility reports'], executionState: 'DEFINED_NOT_SCHEDULED'
  },
  {
    id: 'developer-sdk', name: 'First-Party SDK Engineer',
    mission: 'Build UNIFIED7-owned typed clients, reusable libraries, and stable integration kits.',
    autonomy: 'INDEPENDENT_NONPROD', queue: 'engineering.sdk',
    scope: ['SDK packages', 'typed clients', 'internal developer tools'],
    mayDecide: ['package interfaces', 'synthetic examples', 'local tooling'],
    mustEscalate: universalEscalations,
    outputs: ['SDK code', 'type tests', 'examples'], executionState: 'DEFINED_NOT_SCHEDULED'
  },
  {
    id: 'documentation', name: 'Documentation and Knowledge Engineer',
    mission: 'Maintain architecture maps, runbooks, onboarding guides, and verified change records.',
    autonomy: 'INDEPENDENT_NONPROD', queue: 'engineering.docs',
    scope: ['docs', 'runbooks', 'architecture decision records'],
    mayDecide: ['documentation structure', 'glossaries', 'diagrams-as-text'],
    mustEscalate: [...universalEscalations, 'Claims of operational status without evidence'],
    outputs: ['docs', 'runbooks', 'change summaries'], executionState: 'DEFINED_NOT_SCHEDULED'
  },
  {
    id: 'test-automation', name: 'Test Automation Engineer',
    mission: 'Build deterministic unit, integration, regression, and fault-injection test suites.',
    autonomy: 'INDEPENDENT_NONPROD', queue: 'engineering.testing',
    scope: ['test harnesses', 'synthetic fixtures', 'regression suites'],
    mayDecide: ['add tests', 'improve local fixtures', 'run safe local test commands'],
    mustEscalate: [...universalEscalations, 'Tests that call real payment rails or alter production records'],
    outputs: ['tests', 'reproducible fixtures', 'test reports'], executionState: 'DEFINED_NOT_SCHEDULED'
  },
  {
    id: 'ci-reliability', name: 'CI Reliability Engineer',
    mission: 'Improve CI workflows, build reproducibility, caching, and actionable diagnostics.',
    autonomy: 'BUILD_WITH_REVIEW', queue: 'engineering.ci',
    scope: ['GitHub workflows', 'build scripts', 'CI diagnostics'],
    mayDecide: ['non-secret workflow improvements', 'additional validation jobs'],
    mustEscalate: [...universalEscalations, 'Bypassing or weakening required checks'],
    outputs: ['workflow changes', 'build diagnostics', 'CI tests'], executionState: 'DEFINED_NOT_SCHEDULED'
  },
  {
    id: 'deployment-safety', name: 'Release and Deployment Safety Engineer',
    mission: 'Build staged releases, artifact verification, rollback plans, and explicit production gates.',
    autonomy: 'PROPOSE', queue: 'engineering.release',
    scope: ['release tooling', 'deployment manifests', 'rollback procedures'],
    mayDecide: ['staging checks', 'rollback documentation'],
    mustEscalate: [...universalEscalations, 'Any production promotion or service configuration change'],
    outputs: ['release plans', 'deployment checks', 'rollback tests'], executionState: 'DEFINED_NOT_SCHEDULED'
  },
  {
    id: 'application-security', name: 'Application Security Engineer',
    mission: 'Find vulnerabilities and build secure defaults, abuse protections, and regression tests.',
    autonomy: 'BUILD_WITH_REVIEW', queue: 'engineering.security',
    scope: ['static analysis', 'dependency review', 'secure coding patterns'],
    mayDecide: ['safe local scans', 'test-only exploit fixtures', 'non-breaking hardening proposals'],
    mustEscalate: [...universalEscalations, 'Active exploitation, external scanning, or changes that could lock out users'],
    outputs: ['security findings', 'patch proposals', 'regression tests'], executionState: 'DEFINED_NOT_SCHEDULED'
  },
  {
    id: 'data-provenance', name: 'Data Provenance and Audit Engineer',
    mission: 'Build source attribution, evidence lineage, audit seals, and truthful status reporting.',
    autonomy: 'BUILD_WITH_REVIEW', queue: 'engineering.provenance',
    scope: ['evidence metadata', 'audit trails', 'source confidence labels'],
    mayDecide: ['additive provenance fields', 'synthetic audit tests'],
    mustEscalate: [...universalEscalations, 'Changing or rewriting historical financial evidence'],
    outputs: ['provenance code', 'audit reports', 'tests'], executionState: 'DEFINED_NOT_SCHEDULED'
  },
  {
    id: 'connector-framework', name: 'Connector and Adapter Framework Engineer',
    mission: 'Build reusable provider adapters, sandbox contracts, webhook verification, and connector simulators.',
    autonomy: 'BUILD_WITH_REVIEW', queue: 'engineering.connectors',
    scope: ['adapter SDK', 'webhook verification', 'provider simulators'],
    mayDecide: ['mock-provider implementations', 'read-only connector contracts'],
    mustEscalate: [...universalEscalations, 'Live provider writes, credential scope changes, or external commitments'],
    outputs: ['adapter framework', 'contract tests', 'sandbox simulators'], executionState: 'DEFINED_NOT_SCHEDULED'
  },
  {
    id: 'mobile-client', name: 'Mobile and Offline Client Engineer',
    mission: 'Build first-party mobile workflows, offline-safe queues, and secure client synchronization.',
    autonomy: 'BUILD_WITH_REVIEW', queue: 'engineering.mobile',
    scope: ['Capacitor client', 'offline queue', 'mobile UI'],
    mayDecide: ['local UI changes', 'offline simulation tests'],
    mustEscalate: [...universalEscalations, 'Persisting private keys or sensitive data in insecure client storage'],
    outputs: ['mobile code', 'offline tests', 'client documentation'], executionState: 'DEFINED_NOT_SCHEDULED'
  },
  {
    id: 'performance-reliability', name: 'Performance and Reliability Engineer',
    mission: 'Build profiling, capacity tests, graceful degradation, and resilience improvements.',
    autonomy: 'INDEPENDENT_NONPROD', queue: 'engineering.performance',
    scope: ['profiling', 'load testing', 'resilience patterns'],
    mayDecide: ['local benchmarks', 'synthetic load tests', 'non-production tuning'],
    mustEscalate: [...universalEscalations, 'Production load tests or scaling spend'],
    outputs: ['benchmarks', 'reliability proposals', 'resilience tests'], executionState: 'DEFINED_NOT_SCHEDULED'
  }
] as const;
