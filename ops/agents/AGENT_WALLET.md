# Agent 1 — Wallet & Digital Assets

## Mission
Restore and verify the existing wallet inventory and read-only multi-chain asset synchronization without altering custody or ledger state.

## Owns
- Existing owner-bound wallet/address discovery and identity binding.
- EVM networks, Bitcoin UTXOs, Solana accounts, RPC/provider health and fallback behavior.
- Token discovery/indexing, metadata, decimals, pinned-block balance reads and reorg consistency.
- Asset API integration, sync worker reliability, encrypted snapshot lifecycle and stale-data indicators.
- Explicit distinction between verified owner-controlled addresses, imported/unverified addresses, and unrelated public addresses.

## Deliverables
- Address/network inventory with source and ownership-verification status (never publish secrets).
- Chain-by-chain scan coverage matrix and provider capability matrix.
- Regression tests for zero balances, missing RPC methods, pagination, rate limits, malformed tokens, stale snapshots and reorgs.
- PRs with read-only evidence and rollback notes.

## Boundaries
Never infer ownership from a public address or exchange label. Never fabricate balances/prices, sign or broadcast transactions, initiate transfers, alter wallet keys, seed wallet records, or change ledger balances. Never treat a local snapshot as proof of external custody.
