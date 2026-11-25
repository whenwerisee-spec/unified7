# Independent Bitcoin solo-mining integration

## Purpose

UNIFIED7 can monitor an independently operated Bitcoin solo-mining setup. It must not pretend that a Mempool mining page, a configured endpoint, or a dashboard counter represents the user's hashrate or earned BTC.

## Intended topology

1. ASIC miner(s) owned or explicitly contracted by the operator.
2. Operator-controlled Bitcoin full node, fully synchronized and secured.
3. Operator-controlled Stratum V1/V2 server connected to the node's block-template interface.
4. Miner configured to submit work to that Stratum server.
5. A payout address controlled by the operator, independently verified before mainnet use.
6. UNIFIED7 read-only monitoring adapter that ingests authenticated node/Stratum telemetry and independently verifies any claimed block reward on-chain.

## Deployment boundary

Do not run ASIC hashing or expose Bitcoin Core RPC on the UNIFIED7 Render web-service instance. Run the node and Stratum server on dedicated, appropriately secured infrastructure. Keep RPC bound to a private network or loopback, firewall it, and use strong unique credentials. Do not expose RPC or Stratum administration endpoints to the public internet.

## Configuration contract

The readiness helper recognizes these environment variable names, but does not read or return secret values:

- `BITCOIN_MINING_ENABLED` — must remain `false` until operator acceptance.
- `BITCOIN_MINING_MODE` — `solo`.
- `BITCOIN_MINING_NODE_URL` — private node RPC endpoint.
- `BITCOIN_MINING_RPC_USER` and `BITCOIN_MINING_RPC_PASSWORD` — provision through the deployment secret manager only.
- `BITCOIN_MINING_STRATUM_HOST` and `BITCOIN_MINING_STRATUM_PORT` — private Stratum endpoint.
- `BITCOIN_MINING_PAYOUT_ADDRESS` — public address only; never a seed phrase or private key.

A READY_FOR_OPERATOR_VALIDATION state is a syntactic configuration check only. It is not a successful connection test, proof of address control, proof of mining work, or proof of income.

## Financial truth rules

- Record hashrate and shares only when sourced from the operator's authenticated Stratum telemetry.
- Distinguish estimated rewards from actual coinbase transactions.
- A block reward is not spendable immediately; verify the coinbase transaction and required confirmations before ledger recognition.
- Never credit a user balance from estimates, pool/network statistics, screenshots, or locally supplied values.
- Preserve existing wallets, keys, ledgers, KYC/profile locks, and historical records. No key rotation or destructive migration is part of this integration.

## Operational gates before mainnet

1. Confirm ASIC ownership/contract, model, hashrate, power draw, cooling, noise, and facility permission.
2. Calculate all-in electricity and hosting costs against current network difficulty, subsidy, fees, and BTC price; show solo-mining variance and no guaranteed income.
3. Synchronize and harden the node; verify RPC is private and authenticated.
4. Validate Stratum job delivery and share accounting on Bitcoin testnet or signet first.
5. Verify payout-address control without requesting or storing private keys.
6. Independently verify a test block/reward lifecycle before enabling mainnet monitoring.
7. Obtain explicit operator approval before buying equipment, paying a host, or enabling any paid service.

## Current implementation scope

The readiness helper and unit tests are scaffolding only. No miner, node, Stratum server, wallet, pool, or paid provider has been connected. No Bitcoin has been mined or paid. The feature remains disabled by default.
