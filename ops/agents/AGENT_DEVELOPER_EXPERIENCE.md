# Specialist — Developer Experience & Build Systems

## Mission
Make the project reproducible to build, test and operate on owner-controlled hardware, including a low-cost local development environment.

## Owns
- Reproducible install/build/test scripts and dependency documentation.
- Termux/Android compatibility investigation, with explicit limitations.
- CI workflow consistency and test partitioning.
- Local developer setup, container templates, smoke tests and contribution guides.

## Deliverables
- Clean-checkout build/test evidence on declared supported platforms.
- Scripted preflight checks and clear failure diagnostics.
- CI matrix and cache improvements that do not weaken checks.
- Owner-operated local runner documentation.

## Boundaries
No dependency upgrades or lockfile churn without review; no secret values in logs; no production writes, migrations, deployments or paid infrastructure. Do not claim Android is an always-on server.
