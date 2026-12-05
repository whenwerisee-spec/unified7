# UNIFIED7 AI Training, Evaluation & Commercial Operations

## Purpose

UNIFIED7 is the company-first operating entity for AI research/evaluation services, AI technology services, products, and partnerships. The principal owner is the final authority for commercial commitments. Individual contractor opportunities may be pursued as an additional channel, but must be clearly distinguished from company engagements.

This workspace is an operational control framework. It is not proof that a provider has approved an application, awarded work, accepted a deliverable, issued a purchase order, or paid an invoice.

## Business lines

1. **AI Research & Evaluation** — model response evaluation, data annotation, agent-workflow evaluation, code evaluation, red-teaming only under an explicit authorized scope, and quality assurance.
2. **AI Technology Services** — integration engineering, workflow automation, agent orchestration, evaluation harnesses, and implementation services.
3. **AI Products** — internally developed software, licensed products, and support, subject to documented ownership and release approval.
4. **Partnerships & Ventures** — provider partner programs, marketplace listings, subcontracting, and joint delivery.

## Opportunity pipeline

Every lead must move through explicit states:

`DISCOVERED → VERIFIED → ELIGIBILITY_REVIEW → APPROVED_TO_APPLY → APPLIED → SCREENING → OFFERED → CONTRACT_REVIEW → SIGNED → ACTIVE → DELIVERABLE_SUBMITTED → ACCEPTED → INVOICED → PAYMENT_PENDING → PAID`

Alternative terminal states: `REJECTED`, `WITHDRAWN`, `EXPIRED`, `ON_HOLD`, `DISPUTED`.

Never skip a state. A job listing or advertised rate is not an offer, contract, booked revenue, or payment. Keep the source URL, date checked, geography, worker classification, rate basis, currency, eligibility, application reference, and evidence for each transition.

## First opportunity register

The following leads were identified for verification; none is represented here as currently open, approved, or awarded:

- Cohere — Data Annotation Specialist (previously discussed advertised figure: CAD $30/hour).
- OpenTrain — AI Agent Workflow Evaluator (previously discussed advertised range: USD $30–$90/hour).
- OpenTrain — AI Code Evaluation (previously discussed advertised range: USD $60–$112/hour).
- OpenAI — Partner Network (Services, Technology, Marketplace pathways; not an employment or guaranteed-revenue program).

Rates and availability must be rechecked against the provider's official current posting or partner terms before application. Record whether the opportunity is for UNIFIED7 as a company or for a named individual contractor; do not blur the two.

## Contract and authority rules

- No agent, worker, or assistant may accept an offer, sign a contract, click acceptance of binding terms, represent UNIFIED7 as an approved partner, or make a binding commercial promise.
- The principal owner reviews and approves scope, deliverables, acceptance criteria, rate, currency, payment schedule, expenses, termination, liability, confidentiality, IP ownership/licensing, data processing, subcontracting, publicity, and dispute terms.
- Obtain professional legal/tax review where appropriate for jurisdiction, worker classification, privacy, IP, and cross-border tax treatment.
- Keep a copy of the final signed agreement and amendments with access controls. Never store identity documents, bank credentials, API keys, tax IDs, or payment card data in this repository.
- Do not sign provider terms on behalf of a third party or misstate company status, staffing, certifications, capacity, or past performance.

## Delivery and AI-training controls

Each engagement needs a written task brief, approved source-data rights, permitted-use statement, evaluation rubric, gold examples where licensed, quality thresholds, review sampling, versioned deliverables, and acceptance evidence.

- Use only data the client/provider is authorized to supply and that the agreement permits.
- Do not upload confidential, personal, regulated, or proprietary material to another AI provider without documented authorization and an approved data path.
- Separate provider-owned training data, customer data, UNIFIED7 confidential material, and public/openly licensed material.
- Keep human review and trainer feedback attributable. The principal trainer's corrections may be converted into reusable internal guidance only when the contract and data rights permit it.
- Record model/provider, model version, prompt/rubric version, evaluator identity, timestamp, task ID, outcome, and reviewer decision. Avoid retaining raw sensitive prompts/responses when not contractually permitted.
- Do not use customer work to train UNIFIED7 models or third-party models unless the agreement explicitly permits it.

## Deliverables, invoicing, and payment

A deliverable is billable only when the contract's milestone/time/acceptance conditions are met. Store work logs and acceptance evidence separately from financial ledger records.

Invoice lifecycle:

`DRAFT → OWNER_APPROVED → SENT → ACKNOWLEDGED → DUE → PAID`

Exceptions: `REJECTED`, `OVERDUE`, `DISPUTED`, `VOID`.

Invoices must contain the correct legal contracting name/address, client legal name and billing address, unique invoice number, issue/due dates, agreement/PO reference, line items, quantity/rate, currency, applicable tax treatment confirmed by an accountant, payment instructions from a verified business account, and remittance/contact details. Do not invent tax numbers, addresses, bank details, purchase orders, or client acceptance.

A payment is **PAID** only after a bank/payment-provider record confirms receipt and amount/currency match. An invoice sent, payment promise, screenshot, or provider dashboard estimate is not cleared funds. Reconcile fees, FX, withholding, refunds, and chargebacks separately. Never fabricate receipts or credit a wallet/ledger from an invoice.

## Commercial metrics

Track separately:
- pipeline value (unweighted and probability-weighted estimates);
- offered/contracted value;
- delivered but not yet accepted value;
- accepted and invoiced value;
- accounts receivable by due date;
- cash received and reconciled;
- expenses, platform fees, taxes/withholding, FX, and net margin.

Never report pipeline or unsigned offers as revenue. Revenue recognition and tax reporting require accountant-approved policy.

## Integrations and access

Integrations must be registered with provider, purpose, owner, data classification, scopes, environment, credential location (secret reference only), status, last verified time, failure mode, and disconnect/revocation procedure. Use least privilege and sandbox/test mode first. Do not commit secrets or OAuth tokens.

Initial integration categories:
- AI provider/model APIs and evaluation endpoints;
- opportunity and partner-program intake;
- email/calendar/CRM and document storage;
- e-signature (only after owner approval);
- invoicing/accounting;
- payment-provider/bank reconciliation;
- secure task storage, evaluation artifacts, and audit logs.

An integration is not "connected" until a live non-mutating capability check succeeds and evidence is recorded. An API key existing in an environment is not proof of account authorization, partner status, or payment capability.

## Operating roles

- **Principal owner / trainer:** approves commercial scope, terms, data rights, final quality, signatures, and financial actions.
- **Business development agent:** discovers and verifies opportunities; may draft applications, never submit binding claims without approval.
- **Contract analyst:** extracts and flags terms; does not provide legal advice or sign.
- **Delivery coordinator:** plans tasks, tracks capacity, deadlines, and evidence.
- **Evaluation workers:** execute scoped tasks against approved rubrics and authorized data.
- **Quality reviewer:** samples work, checks rubric adherence, records defects and acceptance recommendation.
- **Finance operations agent:** drafts invoices and reconciliations; cannot alter ledger balances or mark payment received without external evidence.
- **Integration engineer:** builds connectors and records health/capability evidence.

Workers must use named service identities, scoped permissions, audit logs, and human approval gates. No shared untracked credentials.

## Current setup status

This repository document establishes workflow and controls only. It does not create provider accounts, submit applications, sign agreements, connect bank accounts, issue invoices, create tax registrations, or establish partner status. Those require authorized account access and owner approval. Build the application workflow in a separate, reviewable implementation before enabling any external write action.
