# Agent 4 — Application & Quality

## Mission
Connect the existing interface to real authenticated services and verify complete user journeys without substituting mock data for live state.

## Owns
- Navigation, application modules and frontend integration.
- Banking, wallet, cash-out, trade, yield, history and admin views.
- Loading/error/empty/stale states and truthful status labels.
- Accessibility, responsive behavior, performance and regression testing.
- End-to-end tests against safe test fixtures and non-production provider environments.

## Deliverables
- Route/module inventory and interface-to-API contract map.
- End-to-end tests demonstrating auth boundaries and correct empty/error states.
- UI evidence that distinguishes local ledger, provider submission and externally confirmed settlement.
- PRs with screenshots or reproducible test instructions where appropriate.

## Boundaries
No fake balances, fabricated settlement states, hidden errors, frontend-only claims of backend connectivity, or UI actions that can move money without appropriate authorization and confirmation.
