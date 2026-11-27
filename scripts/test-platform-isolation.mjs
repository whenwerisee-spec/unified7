import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const compose = await readFile(new URL("../ops/platform/compose.yaml", import.meta.url), "utf8");
const doctor = await readFile(new URL("../ops/platform/doctor.sh", import.meta.url), "utf8");
const adapter = await readFile(new URL("../ops/platform/ADAPTER_CONTRACT.md", import.meta.url), "utf8");
const manifestSchema = JSON.parse(await readFile(new URL("../ops/platform/adapter-manifest.schema.json", import.meta.url), "utf8"));

function section(name, nextName) {
  const start = compose.indexOf(`  ${name}:\n`);
  assert.notEqual(start, -1, `missing service: ${name}`);
  const end = nextName ? compose.indexOf(`  ${nextName}:\n`, start + 1) : compose.indexOf("\nvolumes:", start);
  assert.notEqual(end, -1, `could not delimit service: ${name}`);
  return compose.slice(start, end);
}

const app = section("activepieces", "activepieces-worker");
const worker = section("activepieces-worker", "postgres");
const postgres = section("postgres", "redis");
const redis = section("redis", null);

assert.match(app, /127\.0\.0\.1:8080:80/, "UI must bind only to loopback");
assert.doesNotMatch(worker, /\benv_file\s*:/, "worker must not inherit the app .env file");
assert.doesNotMatch(worker, /POSTGRES_PASSWORD|AP_POSTGRES_PASSWORD|REDIS_PASSWORD|AP_ENCRYPTION_KEY|AP_JWT_SECRET/, "worker must not receive database or app encryption credentials");
assert.match(worker, /AP_WORKER_TOKEN:\s*\$\{AP_WORKER_TOKEN\}/, "worker must receive its scoped worker token");
assert.match(worker, /AP_EXECUTION_MODE:\s*SANDBOX_CODE_ONLY/, "worker code execution must remain sandboxed");
assert.match(worker, /AP_NETWORK_MODE:\s*STRICT/, "worker egress must remain restricted");
assert.match(worker, /networks:\s*\[worker_link\]/, "worker must remain on the worker-only network");
assert.doesNotMatch(worker, /integration_data/, "worker must not join the database network");
assert.match(app, /networks:\s*\[integration_data, worker_link\]/, "app must bridge only the two isolated lab networks");
assert.match(postgres, /networks:\s*\[integration_data\]/, "PostgreSQL must remain internal");
assert.match(redis, /networks:\s*\[integration_data\]/, "Redis must remain internal");
assert.doesNotMatch(postgres + redis, /\bports\s*:/, "data services must not publish host ports");
assert.doesNotMatch(compose, /container_name:|privileged:\s*true|network_mode:\s*host/, "avoid fixed container names, privileged mode and host networking");
assert.match(adapter, /M1[\s\S]*Deny/, "money-moving adapter permission must default to deny");
assert.match(adapter, /fail closed/i, "adapter contract must require fail-closed behavior");
assert.ok(manifestSchema.required.includes("operations"), "manifest must declare operations");
assert.deepEqual(manifestSchema.properties.operations.items.properties.permission.enum, ["R0", "R1", "W1", "M1"]);
assert.equal(manifestSchema.properties.logging.properties.storesRawPayloads.const, false, "raw payload logging must be disabled");
assert.equal(manifestSchema.properties.logging.properties.redactsAuthorization.const, true, "authorization redaction must be mandatory");
assert.match(doctor, /config --quiet/, "doctor must validate Compose without printing resolved secrets");
assert.match(doctor, /ps -q/, "doctor must inspect each service container");
assert.match(doctor, /docker inspect --format/, "doctor must inspect only container state and health");
assert.match(doctor, /activepieces\|postgres\|redis/, "doctor must require healthchecks for the app and data services");
assert.match(doctor, /127\.0\.0\.1:8080/, "doctor must probe the loopback-only UI endpoint");
assert.match(doctor, /values withheld/, "doctor must not print local secret values");
assert.doesNotMatch(doctor, /docker compose[^\n]*(?: up | down | pull| restart| rm )/, "doctor must not mutate containers");
assert.doesNotMatch(doctor, /docker exec|docker run|docker compose[^\n]*logs/, "doctor must not execute inside containers or dump logs");

console.log("PASS: isolated integration lab static security invariants");
