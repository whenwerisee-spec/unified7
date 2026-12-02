# Canadian fiat and crypto operating gates

UNIFIED7 can model CAD and USD balances, custody accounts, quotes, conversion orders, fees, and settlement evidence. That data model does not itself create bank deposits, custody, exchange liquidity, or legal authority to provide financial services.

Before enabling customer-facing CAD/USD custody, foreign-exchange dealing, remittance, or virtual-currency exchange/transfer, obtain Canadian regulatory counsel's documented activity-by-activity assessment. FINTRAC states that Canadian MSB status can cover foreign exchange dealing and virtual-currency exchange/transfer, and that covered MSBs must register before operating. Registration is not the same as a banking licence, deposit insurance, or permission to claim funds are held by a bank.

Separately assess the Retail Payment Activities Act. Bank of Canada guidance says a PSP performing scoped retail payment functions—such as maintaining accounts, holding end-user funds, initiating EFTs, or facilitating payment instructions—may need registration before performing retail payment activities, subject to the Act's scope and exclusions.

Production controls:
- CAD and USD must be separate currency-denominated accounts; no merged 'cash' balance.
- Customer cash is shown as held only when a contracted, verified bank/custodian/provider confirms the account and balance. An internal ledger amount is an accounting claim, not proof of cash custody.
- Record legal entity, provider, account reference, currency, account status, statement evidence, reconciliation timestamp, and any relevant restrictions.
- Do not claim deposit insurance or bank custody unless the exact institution, account structure, and applicable coverage are independently confirmed.
- FX and crypto conversions are quote-first and consented: persist quote source, rate, expiry, fees/spread, slippage, exact amount, user approval, provider execution reference, and settlement evidence.
- Disable execution until provider credentials/permissions, contracts, regulatory review, AML/KYC/sanctions controls, safeguarding/custody model, dispute handling, and reconciliation are verified.
- Do not treat a public market price, simulated provider status, or app-generated receipt as an executable quote or settled cash.

Official guidance to review and re-check before launch:
- FINTRAC, Money services businesses: https://fintrac-canafe.canada.ca/msb-esm/msb-eng
- FINTRAC, Register your money services business: https://fintrac-canafe.canada.ca/msb-esm/register-inscrire/reg-ins-eng
- Bank of Canada, Criteria for registering payment service providers: https://www.bankofcanada.ca/2026/06/criteria-for-registering-payment-service-providers/

This is engineering guidance, not a legal opinion. Regulatory scope depends on the actual operating entity, services, counterparties, and funds flow.