export interface Coin {
  id: string;
  name: string;
  symbol: string;
  price: number;
  change24h: number;
  volume24h: number;
  marketCap: number;
  color: string;
  description: string;
  circulatingSupply: string;
  allTimeHigh: number;
  popularity: number;
  sparkline: number[]; // Last 24 hours trend
  history1D: number[];
  history1W: number[];
  history1M: number[];
  history1Y: number[];
}

export interface Holding {
  symbol: string;
  amount: number;
  avgBuyPrice: number;
}

export interface StakedAssetPosition {
  id: string;
  symbol: string;
  name: string;
  stakedAmount: number;
  unclaimedRewards: number;
  apy: number;
  lockupDays: number;
  validator: string;
  slashingProtected: boolean;
  autoCompound: boolean;
  lastCompoundedAt?: number;
  liquidityType: 'Liquid' | 'Epoch-Bound' | 'Flexible' | 'Fixed';
}

export interface Transaction {
  id: string;
  type: 'BUY' | 'SELL' | 'CONVERT' | 'EARN' | 'SEND' | 'RECEIVE';
  assetSymbol: string;
  amount: number;
  fiatAmount: number;
  timestamp: number;
  details: string;
  hash?: string;
  status?: 'pending' | 'completed' | 'failed' | 'processing' | 'settled';
  blockHeight?: number;
  fromAddress?: string;
  toAddress?: string;
  ledgerDebit?: string; // e.g. "Asset Holding Account (BTC)"
  ledgerCredit?: string; // e.g. "Cash Vault Account (USD)"
  progressPercent?: number;
  stage?: 'INITIATED' | 'MEMPOOL_BROADCAST' | 'CONFIRMING' | 'SETTLED' | 'FAILED';
  stageLabel?: string;
  confirmations?: number;
  requiredConfirmations?: number;
  estimatedCompletionTime?: number;
  lastPolledAt?: number;
  network?: string;
}

export type TimeFrame = '1H' | '1D' | '1W' | '1M' | '1Y' | 'ALL';

export type ChainType = 'Ethereum' | 'Polygon' | 'Base' | 'BNB Chain' | 'Solana' | 'Bitcoin';

export interface ChainConfig {
  name: ChainType;
  symbol: string;
  decimals: number;
  rpcUrl: string;
  explorerUrl: string;
  icon: string;
  color: string;
}

export interface BlockchainTransaction {
  txId: string;
  hash: string;
  chain: ChainType;
  type: 'send' | 'receive';
  fromAddress: string;
  toAddress: string;
  amount: string;
  status: 'pending' | 'confirmed' | 'failed';
  timestamp: string;
}

export type OperationType =
  | 'read'
  | 'write'
  | 'create'
  | 'update'
  | 'delete'
  | 'query'
  | 'transaction';

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | null;
    email: string | null;
    emailVerified: boolean | null;
    isAnonymous: boolean | null;
  };
}

export interface OrderBookLevel {
  price: number;
  size: number;
  total: number;
}
export interface OrderBook {
  symbol?: string;
  spread?: number;
  spreadPercent?: number;
  lastUpdated?: number;
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
}
export interface TradeTapeItem {
  id: string;
  price: number;
  size: number;
  side: 'buy' | 'sell' | 'BUY' | 'SELL';
  time?: string;
  timestamp?: number;
}
export interface Candlestick {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}
export interface AdvancedOrder {
  id: string;
  symbol: string;
  type: 'LIMIT' | 'STOP' | 'MARKET';
  side: 'BUY' | 'SELL';
  price: number;
  amount?: number;
  size?: number;
  status: 'OPEN' | 'FILLED' | 'CANCELLED';
  timestamp: number;
}
export interface ChatMessage {
  id: string;
  sender?: 'user' | 'assistant';
  role?: 'user' | 'assistant' | 'system';
  text?: string;
  content?: string;
  timestamp: number;
}
export interface AiMarketInsight {
  id: string;
  title: string;
  summary?: string;
  impact?: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  score?: number;
  category?: string;
  timestamp: number;
  marketTrend?: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  fearGreedIndex?: number;
  confidenceScore?: number;
  macroSummary?: string;
  keyDrivers?: string[];
  whaleActivity?: string;
  riskWarning?: string;
  tokenAnalysis?: any[];
}
export interface ProofOfReserves {
  timestamp: number;
  totalAssetsUsd?: number;
  totalLiabilitiesUsd?: number;
  totalCustomerLiabilitiesUSD?: number;
  totalVaultReservesUSD?: number;
  reserveRatio?: number;
  reserveRatioPercent?: number;
  merkleRoot?: string;
  auditFirm?: string;
  auditorFirm?: string;
  lastAuditDate?: string;
  verifiedStatus?: string;
  assetBreakdown?: any[];
}
export interface LedgerLine {
  accountCode: string;
  accountName: string;
  accountType: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE';
  debit: number;
  credit: number;
  currency: string;
}

export interface JournalEntry {
  id: string;
  timestamp: number;
  transactionId?: string;
  balanced?: boolean;
  accountDebit?: string;
  accountCredit?: string;
  amountUsd?: number;
  memo?: string;
  blockHeight?: number;
  sha256Hash?: string;
  lines?: any[];
}
export interface PriceAlert {
  id: string;
  symbol: string;
  targetPrice?: number;
  targetValue?: number;
  condition: 'ABOVE' | 'BELOW' | 'PERCENT_SWING';
  triggered?: boolean;
  active?: boolean;
  createdAt: number;
  note?: string;
}
export interface RecurringBuyPlan {
  id: string;
  symbol: string;
  amountUsd?: number;
  amountUSD?: number;
  frequency: 'DAILY' | 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'weekly' | 'daily' | 'biweekly' | 'monthly';
  nextExecutionDate: string;
  active?: boolean;
  status?: 'active' | 'paused' | 'ACTIVE' | 'PAUSED';
  totalInvestedUSD?: number;
  totalTokensAcquired?: number;
  paymentMethod?: string;
  createdAt?: number;
}
export interface StakingAssetInfo {
  symbol: string;
  name: string;
  apy?: number;
  apyPercent?: number;
  minAmount?: number;
  minStake?: number;
  lockupDays?: number;
  lockupPeriodDays?: number;
  network?: string;
  validatorName?: string;
  payoutFrequency?: string;
}
export interface StakingPosition {
  id?: string;
  symbol: string;
  stakedAmount?: number;
  amountStaked?: number;
  unclaimedRewards?: number;
  accruedRewardsUSD?: number;
  apy?: number;
  apyPercent?: number;
  stakedAt?: number;
  startDate?: number;
  status?: string;
}
export interface TaxSummary {
  taxYear: number;
  shortTermGains?: number;
  longTermGains?: number;
  totalIncome?: number;
  netGainLoss?: number;
  totalNetGains?: number;
  totalDisposalsUSD?: number;
  stakingRewardsIncome?: number;
  estimatedTaxLiability?: number;
  methodology?: string;
}

export type TabType =
  | 'executive-summary'
  | 'ceo-email'
  | 'ip-declaration'
  | 'buyer-nda'
  | 'patent-outline'
  | 'pitch-deck'
  | 'buyer-pipeline'
  | 'architecture'
  | 'deal-timeline'
  | 'financial-model'
  | 'diligence-vdr'
  | 'term-sheet-loi'
  | 'diligence-faq'
  | 'wallet-assets'
  | 'secrets-manager'
  | 'links-directory';

export interface SovereignAsset {
  id: string;
  name: string;
  symbol: string;
  category: 'Fiat & RTGS Rail' | 'Digital Asset Vault' | 'Physical ATM Cash Float';
  balance: number;
  fiatValueUSD: number;
  unitPriceUSD: number;
  rail: string;
  vaultEnclave: string;
  securityStandard: string;
  status: 'Active' | 'Secured' | 'Quorum Locked' | 'Rebalancing';
  addressOrAccount: string;
  change24h: number;
}

export interface VaultTransaction {
  id: string;
  timestamp: string;
  type: 'Deposit' | 'Disbursement' | 'Rail Settlement' | 'ATM Cassette Sweep' | 'HSM Quorum Transfer';
  assetSymbol: string;
  amount: number;
  amountUSD: number;
  counterparty: string;
  rail: string;
  merkleLeafHash: string;
  bftLatencyMs: number;
  status: 'Finalized' | '2PC Committed' | 'Settled';
}

export interface DealConfig {
  founderName: string;
  projectName: string;
  targetValuation: number;
  valuationMin: number;
  valuationMax: number;
  buyerName: string;
  buyerOrg: string;
  jurisdiction: string;
  ndaTermYears: number;
  watermarkText: string;
  contactEmail: string;
}

export interface BuyerLead {
  id: string;
  name: string;
  company: string;
  category: 'Investment Bank / Advisor' | 'Fintech Platform' | 'ATM Network' | 'Crypto Custody' | 'Tier-1 Bank / Rail';
  contactPerson: string;
  role: string;
  email: string;
  status: 'Targeted' | 'Outreach Ready' | 'Email Sent' | 'NDA Executed' | 'Dossier Under Review' | 'Term Sheet Stage' | 'LOI Executed' | 'Executed / Closed';
  fitScore: number;
  notes: string;
  lastContactDate?: string;
}

export interface SlideData {
  id: number;
  slideNumber: string;
  title: string;
  subtitle: string;
  category: string;
  keyPoints: string[];
  metrics?: { label: string; value: string; detail?: string }[];
  diagramType?: 'architecture' | 'flow' | 'comparison' | 'market' | 'valuation';
  speakerNotes: string;
}

export interface PatentClaim {
  number: number;
  title: string;
  summary: string;
  technicalDetails: string[];
  noveltyAspect: string;
}

export interface ArchitectureComponent {
  id: string;
  title: string;
  subTitle: string;
  legacyReplaced: string;
  spec: string;
  standards: string[];
  securityLevel: string;
  throughput: string;
}

export type SecretCategory =
  | 'Banking & RTGS Rails'
  | 'HSM & Cryptographic Enclave'
  | 'Serverless Email & Dispatch'
  | 'Cloud & Infrastructure'
  | 'Legal, Identity & Compliance';

export interface SovereignSecret {
  id: string;
  name: string;
  category: SecretCategory;
  value: string;
  description: string;
  envVariable: string;
  environment: 'Production' | 'Staging' | 'HSM Enclave';
  lastRotated: string;
  rotationIntervalDays: number;
  sensitivity: 'Critical' | 'High' | 'Medium';
}

export type LinkCategory =
  | 'Banking & RTGS Clearinghouse Rails'
  | 'ATM Networks & Cash Switching'
  | 'HSM & Cryptographic Enclaves'
  | 'M&A Virtual Data Rooms & Deal Platforms'
  | 'Patents & Intellectual Property'
  | 'Regulatory & Anti-Money Laundering';

export interface CategorizedLink {
  id: string;
  title: string;
  category: LinkCategory;
  url: string;
  description: string;
  badge: string;
  isExternal: boolean;
  status: 'Online' | 'Verified' | 'Enclave' | 'Institutional';
  actionLabel?: string;
}

export interface SentEmailRecord {
  id: string;
  timestamp: string;
  recipientEmail: string;
  recipientName: string;
  recipientOrg: string;
  subject: string;
  bodyPreview: string;
  method: 'Serverless API Relay' | 'RFC-822 EML Export' | 'Native Mail Dispatch' | 'Direct Webhook';
  status: 'Delivered' | 'Dispatched' | 'Signed & Sealed';
  messageId: string;
}
export interface TaxHarvestingOpportunity {
  id?: string;
  symbol: string;
  currentValue?: number;
  currentPrice?: number;
  costBasis: number;
  unrealizedLoss?: number;
  unrealizedLossUSD?: number;
  potentialTaxSavings?: number;
  potentialTaxSavingsUSD?: number;
  holdingAmount?: number;
  recommendation?: string;
}
export interface NetworkGasInfo {
  network: string;
  symbol?: string;
  slowGwei?: number;
  standardGwei?: number;
  fastGwei?: number;
  gweiStandard?: number;
  gweiFast?: number;
  estimatedSec?: number;
  blockTimeSeconds?: number;
  usdEstimatedTransferFee?: number;
  status?: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctAnswer: number;
  explanation: string;
}

export interface Quiz {
  id: string;
  title: string;
  description: string;
  rewardAmount: number;
  rewardSymbol: string;
  questions: QuizQuestion[];
  completed: boolean;
}

export interface LedgerAccount {
  id: string;
  name: string;
  type: string;
  balance: number;
  currency: string;
  description: string;
}

export interface LedgerEntry {
  id: string;
  date: string;
  description: string;
  amount: number;
  accountId: string;
  category: string;
  source: string;
  sourceId: string;
  cleared: boolean;
}

export interface LedgerTransaction {
  id: string;
  date: string;
  description: string;
  source: string;
  sourceId: string;
  entries: LedgerEntry[];
}

export interface ExternalTransaction {
  id: string;
  source: string;
  date: string;
  description: string;
  amount: number;
  currency: string;
  category: string;
  raw?: any;
  imported: boolean;
  ledgerTransactionId?: string;
}

export interface IntegrationsState {
  stripe: {
    apiKeySet: boolean;
    connected: boolean;
    mode?: string;
    lastSyncedAt?: string;
  };
  plaid: {
    apiKeySet: boolean;
    connected: boolean;
    mode?: string;
    lastSyncedAt?: string;
  };
  wise: {
    apiKeySet: boolean;
    connected: boolean;
    mode?: string;
    lastSyncedAt?: string;
  };
  coinbase55?: {
    apiKeySet: boolean;
    connected: boolean;
    mode?: string;
    lastSyncedAt?: string;
    error?: string | null;
  };
}

