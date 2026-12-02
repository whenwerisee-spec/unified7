import React, { useState, useEffect } from 'react';
import {
  X,
  Building2,
  CheckCircle2,
  ShieldCheck,
  Lock,
  RefreshCw,
  ArrowRight,
  DollarSign,
  Plus,
  Landmark,
  ChevronRight,
  CreditCard,
  AlertCircle,
  Sparkles,
  ExternalLink,
  Check
} from 'lucide-react';
import { Holding, Transaction } from '../types';

export interface PlaidAccount {
  id: string;
  name: string;
  officialName?: string;
  type: 'depository' | 'credit' | 'loan' | 'investment';
  subtype: 'checking' | 'savings' | 'credit card' | 'money market' | 'cd';
  mask: string;
  balance: number;
  currency: string;
  institution: string;
}

interface PlaidLinkModalProps {
  isOpen: boolean;
  onClose: () => void;
  holdings: Holding[];
  onUpdateHoldings: (newHoldings: Holding[]) => void;
  onAddTransaction?: (tx: Transaction) => void;
  showToast: (message: string, type: 'success' | 'info' | 'error') => void;
  userEmail?: string;
  citizenship?: string;
}

const DEFAULT_PLAID_ACCOUNTS: PlaidAccount[] = [];

export default function PlaidLinkModal({
  isOpen,
  onClose,
  holdings,
  onUpdateHoldings,
  onAddTransaction,
  showToast,
  userEmail = 'user@sovereigns.ca',
  citizenship = 'US'
}: PlaidLinkModalProps) {
  const [step, setStep] = useState<'intro' | 'connecting' | 'accounts' | 'success'>('intro');
  const [isLoadingToken, setIsLoadingToken] = useState<boolean>(false);
  const [plaidAccounts, setPlaidAccounts] = useState<PlaidAccount[]>(DEFAULT_PLAID_ACCOUNTS);
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [isLinking, setIsLinking] = useState<boolean>(false);
  const [linkedAccount, setLinkedAccount] = useState<PlaidAccount | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Load Plaid Link SDK Script dynamically
  useEffect(() => {
    if (!isOpen) return;

    if (!document.getElementById('plaid-link-js')) {
      const script = document.createElement('script');
      script.id = 'plaid-link-js';
      script.src = 'https://cdn.plaid.com/link/v2/stable/link-initialize.js';
      script.async = true;
      document.body.appendChild(script);
    }
  }, [isOpen]);

  // Reset state on open
  useEffect(() => {
    if (isOpen) {
      setStep('intro');
      setErrorMsg(null);
      setSelectedAccountId('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // Initialize Plaid Link Flow via SDK or API endpoint
  const handleStartPlaidLink = async () => {
    setIsLoadingToken(true);
    setErrorMsg(null);
    setStep('connecting');

    try {
      const tokenResponse = await fetch('/api/plaid/create-link-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include'
      });
      if (!tokenResponse.ok) throw new Error('Plaid Link backend is unavailable. No bank account was linked.');
      const tokenData = await tokenResponse.json();
      const linkToken = String(tokenData?.link_token || '').trim();
      if (!linkToken) throw new Error('No genuine Plaid link token was returned. No bank account was linked.');

      const win = window as any;
      if (!win.Plaid) throw new Error('Plaid Link SDK is not loaded. No bank account was linked.');

      const handler = win.Plaid.create({
        token: linkToken,
        onSuccess: async (publicToken: string, metadata: any) => {
          try {
            const exchangeResponse = await fetch('/api/plaid/exchange-public-token', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({ public_token: publicToken, metadata })
            });
            if (!exchangeResponse.ok) throw new Error('Plaid token exchange failed. No account was linked.');
            const exchangeData = await exchangeResponse.json();
            const accounts = Array.isArray(exchangeData?.accounts) ? exchangeData.accounts : [];
            const verifiedAccounts = accounts.filter((account: any) =>
              account && account.provider === 'plaid' && account.verificationStatus === 'verified'
              && account.id && account.name && account.institution && account.mask && account.currency
              && Number.isFinite(Number(account.balance))
            );
            if (verifiedAccounts.length === 0) throw new Error('Plaid did not return any server-verified bank accounts. No cash was credited.');
            setPlaidAccounts(verifiedAccounts);
            setSelectedAccountId(String(verifiedAccounts[0].id));
            setStep('accounts');
          } catch (error: any) {
            setErrorMsg(error?.message || 'Plaid account verification failed.');
            setStep('intro');
          } finally {
            setIsLoadingToken(false);
          }
        },
        onExit: (error: any) => {
          if (error) setErrorMsg('Plaid authorization did not complete. No bank account was linked.');
          setIsLoadingToken(false);
        }
      });
      handler.open();
    } catch (error: any) {
      setIsLoadingToken(false);
      setStep('intro');
      setErrorMsg(error?.message || 'Plaid Link is unavailable. No bank account was linked.');
    }
  };

  const handleLinkSelectedAccount = async () => {
    const account = plaidAccounts.find((candidate) => candidate.id === selectedAccountId);
    if (!account || account.provider !== 'plaid' || account.verificationStatus !== 'verified') {
      setErrorMsg('Select a bank account returned and verified by Plaid.');
      return;
    }

    // Linking an account is not a deposit. Never add its balance to wallet holdings
    // or create a completed RECEIVE transaction merely because it was linked.
    setLinkedAccount(account);
    setStep('success');
    showToast(`Linked ${account.institution} (${account.mask}). Cash remains separate until a provider-confirmed settlement is recorded.`, 'info');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col">
        {/* Header Bar */}
        <div className="px-6 py-5 bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-400">
              <Landmark className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-base font-bold tracking-tight">Plaid Link SDK</h3>
                <span className="text-[10px] font-extrabold uppercase bg-amber-500/20 text-amber-200 px-2 py-0.5 rounded-full border border-amber-500/30">Provider authorization required</span>
              </div>
              <p className="text-xs text-slate-300">Connect bank accounts directly to Unified Finance Hub</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* STEP 1: INTRO */}
          {step === 'intro' && (
            <div className="space-y-6 text-center py-2">
              <div className="w-16 h-16 mx-auto rounded-3xl bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-100 shadow-sm">
                <Building2 className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <h4 className="text-lg font-bold text-slate-900">Secure Direct Bank Linking</h4>
                <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                  Plaid Link uses end-to-end 256-bit AES encryption to authorize instant ACH deposits and balance sync for your Unified Finance Hub account.
                </p>
              </div>

              {/* Feature Highlights */}
              <div className="grid grid-cols-2 gap-3 text-left">
                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 space-y-1">
                  <div className="flex items-center space-x-1.5 text-xs font-bold text-slate-800">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>Hardware Security</span>
                  </div>
                  <p className="text-[11px] text-slate-500">Tokenized zero-knowledge authentication.</p>
                </div>

                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 space-y-1">
                  <div className="flex items-center space-x-1.5 text-xs font-bold text-slate-800">
                    <Sparkles className="w-4 h-4 text-indigo-600" />
                    <span>Bank Balance Visibility</span>
                  </div>
                  <p className="text-[11px] text-slate-500">Shows provider-reported cash separately; linking never credits wallet holdings.</p>
                </div>
              </div>

              <button
                onClick={handleStartPlaidLink}
                className="w-full py-3.5 px-6 bg-[#0052FF] hover:bg-blue-600 text-white text-sm font-bold rounded-2xl shadow-lg shadow-blue-500/20 transition-all flex items-center justify-center space-x-2 cursor-pointer"
              >
                <span>Launch Plaid Link SDK</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* STEP 2: CONNECTING */}
          {step === 'connecting' && (
            <div className="py-10 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-full bg-blue-50 text-[#0052FF] flex items-center justify-center border border-blue-100 animate-pulse">
                <RefreshCw className="w-7 h-7 animate-spin" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-slate-900">Connecting to Plaid Link API...</h4>
                <p className="text-xs text-slate-500">Fetching authorized financial institution accounts...</p>
              </div>
            </div>
          )}

          {/* STEP 3: ACCOUNTS LIST */}
          {step === 'accounts' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Select Bank Account to Link</h4>
                  <p className="text-xs text-slate-500">Retrieved from Plaid secure bank authorization feed</p>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 bg-slate-100 text-slate-600 rounded-full font-mono">
                  {plaidAccounts.length} Available
                </span>
              </div>

              {/* Accounts Radio List */}
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {plaidAccounts.map((acc) => {
                  const isSelected = selectedAccountId === acc.id;
                  return (
                    <div
                      key={acc.id}
                      onClick={() => setSelectedAccountId(acc.id)}
                      className={`p-3.5 rounded-2xl border cursor-pointer transition-all flex items-center justify-between ${
                        isSelected
                          ? 'bg-blue-50/60 border-[#0052FF] shadow-sm'
                          : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
                      }`}
                    >
                      <div className="flex items-center space-x-3 min-w-0">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold shrink-0 ${
                          isSelected ? 'bg-[#0052FF] text-white' : 'bg-slate-100 text-slate-700'
                        }`}>
                          <Building2 className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center space-x-2">
                            <h5 className="text-xs font-bold text-slate-900 truncate">{acc.name}</h5>
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 shrink-0">
                              ••• {acc.mask}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 truncate">{acc.officialName || acc.institution}</p>
                        </div>
                      </div>

                      <div className="text-right shrink-0 pl-3">
                        <div className="text-xs font-extrabold text-slate-900">
                          ${acc.balance.toLocaleString('en-US', { minimumFractionDigits: 2 })} {acc.currency}
                        </div>
                        <div className="text-[10px] text-slate-400 capitalize">{acc.subtype}</div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Linking Action Button */}
              <div className="pt-2 space-y-2">
                <button
                  onClick={handleLinkSelectedAccount}
                  disabled={isLinking || !selectedAccountId}
                  className="w-full py-3 px-5 bg-[#0052FF] hover:bg-blue-600 text-white text-sm font-bold rounded-2xl shadow-lg shadow-blue-500/20 transition-all flex items-center justify-center space-x-2 disabled:opacity-50 cursor-pointer"
                >
                  {isLinking ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Linking verified bank account...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Link Bank Account</span>
                    </>
                  )}
                </button>
                <p className="text-[10px] text-center text-slate-400 flex items-center justify-center space-x-1">
                  <Lock className="w-3 h-3 text-slate-400" />
                  <span>256-Bit Encrypted ACH Authorization</span>
                </p>
              </div>
            </div>
          )}

          {/* STEP 4: SUCCESS */}
          {step === 'success' && linkedAccount && (
            <div className="py-6 text-center space-y-5">
              <div className="w-16 h-16 mx-auto rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100 shadow-sm">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <div className="space-y-1">
                <h4 className="text-base font-bold text-slate-900">Bank Account Linked</h4>
                <p className="text-xs text-slate-500 max-w-xs mx-auto">
                  <strong className="text-slate-800">{linkedAccount.institution} ({linkedAccount.mask})</strong> is now connected to your Unified Finance Hub account.
                </p>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 text-left space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">Linked Account:</span>
                  <span className="font-bold text-slate-800">{linkedAccount.name}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">Provider-reported balance (not wallet cash):</span>
                  <span className="font-extrabold text-emerald-600 font-mono">
                    ${linkedAccount.balance.toLocaleString('en-US', { minimumFractionDigits: 2 })} {linkedAccount.currency}
                  </span>
                </div>
                <div className="flex justify-between items-center text-xs pt-1 border-t border-slate-200"><span className="text-slate-500">Cash credited to wallet:</span><span className="font-bold text-amber-700">No — account linking is not a deposit</span></div>
              </div>

              <button
                onClick={onClose}
                className="w-full py-3 px-5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold rounded-2xl transition-all cursor-pointer"
              >
                Done
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
