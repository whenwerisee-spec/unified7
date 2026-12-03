import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FileUp, FolderOpen, RefreshCw, Search, Download, Trash2, ShieldCheck, AlertTriangle, Tags, Wallet, FileText } from 'lucide-react';

type Category =
  | 'Banking & Statements'
  | 'Wallets & Address Registry'
  | 'Trading & Execution Receipts'
  | 'Tax & Cost Basis'
  | 'Reconciliation & Audit Evidence'
  | 'Infrastructure & Configuration'
  | 'Backups & Snapshots'
  | 'General Documents';

interface AutoSortFile {
  id: string;
  originalName: string;
  relativePath: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  category: Category;
  confidence: number;
  reasons: string[];
  metadata: Record<string, unknown>;
  currencies: string[];
  walletAddresses: Array<{ chain: 'ethereum' | 'bitcoin' | 'solana'; address: string }>;
  preview: string;
  previewRedacted: boolean;
  quarantined: boolean;
  releasedAt?: string;
  createdAt: string;
}

interface AutoSortStatus {
  encryptionConfigured: boolean;
  storageMode: string;
  persistentMountAvailable: boolean;
  maxFileBytes: number;
  maxBatchBytes: number;
  maxBatchFiles: number;
  googleDriveImport: string;
}

interface Props {
  folderId?: string;
}

const CATEGORIES: Category[] = [
  'Banking & Statements',
  'Wallets & Address Registry',
  'Trading & Execution Receipts',
  'Tax & Cost Basis',
  'Reconciliation & Audit Evidence',
  'Infrastructure & Configuration',
  'Backups & Snapshots',
  'General Documents'
];

function getAuthHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const token = sessionStorage.getItem('cb_auth_jwt_token') || localStorage.getItem('cb_auth_jwt_token');
  return { ...extra, ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      if (comma < 0) return reject(new Error('Invalid file encoding'));
      resolve(result.slice(comma + 1));
    };
    reader.readAsDataURL(file);
  });
}

export default function GoogleDriveFolderHub(_props: Props) {
  const [files, setFiles] = useState<AutoSortFile[]>([]);
  const [status, setStatus] = useState<AutoSortStatus | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category | 'All'>('All');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [statusResponse, filesResponse] = await Promise.all([
        fetch('/api/autosort/status', { headers: getAuthHeaders() }),
        fetch('/api/autosort/files', { headers: getAuthHeaders() })
      ]);
      if (!statusResponse.ok || !filesResponse.ok) {
        const failed = !statusResponse.ok ? statusResponse : filesResponse;
        const body = await failed.json().catch(() => ({}));
        throw new Error(body.message || body.error || `AutoSort request failed (${failed.status})`);
      }
      const statusData = await statusResponse.json();
      const filesData = await filesResponse.json();
      setStatus(statusData);
      setFiles(Array.isArray(filesData.files) ? filesData.files : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load AutoSort');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => files.filter((file) => {
    const matchesCategory = category === 'All' || file.category === category;
    const haystack = `${file.originalName} ${file.relativePath} ${file.sha256} ${file.currencies.join(' ')}`.toLowerCase();
    return matchesCategory && haystack.includes(query.toLowerCase());
  }), [files, category, query]);

  const handleUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files || []);
    event.target.value = '';
    if (!selected.length) return;
    if (selected.length > 10) {
      setError('Choose up to 10 files per batch.');
      return;
    }
    if (selected.some((file) => file.size > 5 * 1024 * 1024)) {
      setError('Each file must be 5 MB or smaller in this first release.');
      return;
    }
    if (selected.reduce((sum, file) => sum + file.size, 0) > 12 * 1024 * 1024) {
      setError('The combined batch limit is 12 MB.');
      return;
    }

    setBusy(true);
    setError('');
    setMessage('');
    try {
      const payload = [];
      for (const file of selected) {
        payload.push({
          originalName: file.name,
          relativePath: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          contentBase64: await readFileBase64(file)
        });
      }
      const response = await fetch('/api/autosort/upload', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ files: payload })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || data.error || `Upload failed (${response.status})`);
      setMessage(`AutoSort stored ${data.stored} file(s); ${data.duplicatesSkipped} duplicate(s) skipped.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  };

  const changeCategory = async (file: AutoSortFile, next: Category) => {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/autosort/files/${encodeURIComponent(file.id)}/category`, {
        method: 'PATCH',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ category: next })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Could not update category');
      setMessage(`Moved ${file.originalName} to ${next}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Category update failed');
    } finally {
      setBusy(false);
    }
  };

  const downloadFile = async (file: AutoSortFile) => {
    if (file.quarantined) {
      if (!window.confirm(`Review quarantine warning for ${file.originalName}. Release this file from quarantine to permit download? Only release files you trust.`)) return;
      const releaseResponse = await fetch(`/api/autosort/files/${encodeURIComponent(file.id)}/release`, {
        method: 'POST', headers: getAuthHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ ownerApproval: true })
      });
      if (!releaseResponse.ok) { setError('Could not release file from quarantine.'); return; }
      await load();
    }
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/autosort/files/${encodeURIComponent(file.id)}/download`, { headers: getAuthHeaders() });
      if (!response.ok) throw new Error('Download failed or file could not be decrypted');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = file.originalName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed');
    } finally {
      setBusy(false);
    }
  };

  const importAddresses = async (file: AutoSortFile) => {
    if (!window.confirm(`Explicit approval: register public addresses detected in ${file.originalName} as watch-only candidates? This does not verify ownership or authorize spending.`)) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/autosort/files/${encodeURIComponent(file.id)}/import-addresses`, {
        method: 'POST', headers: getAuthHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ ownerApproval: true })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Address import failed');
      setMessage(`${data.imported} public address(es) registered as watch-only. No ownership or spendability was asserted.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Address import failed');
    } finally {
      setBusy(false);
    }
  };

  const deleteFile = async (file: AutoSortFile) => {
    if (!window.confirm(`Permanently delete ${file.originalName} from AutoSort storage?`)) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/autosort/files/${encodeURIComponent(file.id)}`, {
        method: 'DELETE', headers: getAuthHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ ownerApproval: true })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Delete failed');
      setMessage(`Deleted ${file.originalName}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setBusy(false);
    }
  };

  const downloadManifest = async () => {
    try {
      const response = await fetch('/api/autosort/manifest', { headers: getAuthHeaders() });
      if (!response.ok) throw new Error('Manifest export failed');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'unified7-autosort-manifest.json';
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Manifest export failed');
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      <section className="rounded-2xl border border-blue-800/40 bg-gradient-to-r from-slate-950 via-blue-950 to-slate-900 p-6 text-white shadow-xl">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-400/10 px-3 py-1 text-xs font-semibold text-blue-200">
              <ShieldCheck className="h-4 w-4" /> UNIFIED7 AutoSort · encrypted file vault
            </div>
            <h1 className="text-2xl font-bold sm:text-3xl">File Organizer & Knowledge Vault</h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-300">
              Upload files and folders, classify by metadata, search the index, and retain an auditable file manifest.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold hover:bg-blue-500">
              <FileUp className="h-4 w-4" /> {busy ? 'Working…' : 'Upload files'}
              <input type="file" multiple className="hidden" onChange={handleUpload} disabled={busy} />
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-600 bg-slate-800 px-4 py-3 text-sm font-semibold hover:bg-slate-700">
              <FolderOpen className="h-4 w-4" /> Upload folder
              <input type="file" multiple className="hidden" onChange={handleUpload} disabled={busy} {...({ webkitdirectory: '', directory: '' } as any)} />
            </label>
            <button onClick={() => void load()} disabled={loading || busy} className="inline-flex items-center gap-2 rounded-xl border border-slate-600 px-4 py-3 text-sm hover:bg-slate-800 disabled:opacity-50">
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
        </div>
      </section>

      {status && (
        <section className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
            <div className="text-xs text-slate-500">Encryption</div>
            <div className="mt-1 flex items-center gap-2 font-semibold">
              {status.encryptionConfigured ? <ShieldCheck className="h-4 w-4 text-emerald-500" /> : <AlertTriangle className="h-4 w-4 text-amber-500" />}
              {status.encryptionConfigured ? 'Configured' : 'Encryption key required'}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
            <div className="text-xs text-slate-500">Storage</div>
            <div className="mt-1 font-semibold">{status.storageMode === 'configured_data_mount' ? 'Configured /data mount' : 'Local / unverified storage'}</div>
            <div className="text-xs text-slate-500">{status.persistentMountAvailable ? 'Mount directory detected' : 'Persistent mount not detected'}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
            <div className="text-xs text-slate-500">Google Drive</div>
            <div className="mt-1 font-semibold">Not yet connected to AutoSort</div>
            <div className="text-xs text-slate-500">No simulated sync status is shown</div>
          </div>
        </section>
      )}

      {!status?.encryptionConfigured && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
          Uploads are disabled until a strong server-side database encryption key is configured. Existing financial data and keys are not modified.
        </div>
      )}
      {status && !status.persistentMountAvailable && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
          Persistent storage is not currently verified. Files may be lost if the service restarts or redeploys. Configure an approved persistent mount before relying on this as the authoritative archive.
        </div>
      )}
      {message && <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">{message}</div>}
      {error && <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-900 dark:border-red-800 dark:bg-red-950/30 dark:text-red-200">{error}</div>}

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 font-semibold"><Tags className="h-5 w-5" /> Organized files <span className="text-sm font-normal text-slate-500">({files.length})</span></div>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search files, paths, hashes…" className="w-full rounded-lg border border-slate-300 bg-transparent py-2 pl-9 pr-3 text-sm dark:border-slate-700 sm:w-64" />
            </div>
            <select value={category} onChange={(e) => setCategory(e.target.value as Category | 'All')} className="rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700">
              <option value="All">All categories</option>
              {CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            <button onClick={() => void downloadManifest()} className="rounded-lg border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">Export manifest</button>
          </div>
        </div>

        {loading ? <div className="py-10 text-center text-sm text-slate-500">Loading AutoSort index…</div> :
          filtered.length === 0 ? <div className="py-10 text-center text-sm text-slate-500"><FileText className="mx-auto mb-2 h-8 w-8 opacity-40" />No files indexed yet. Upload a folder or files to begin.</div> :
          <div className="space-y-3">
            {filtered.map((file) => (
              <article key={file.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="break-words font-semibold">{file.originalName}</div>
                    {file.quarantined && <div className="mt-1 inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200"><AlertTriangle className="h-3 w-3" /> QUARANTINED — preview/download blocked until owner release</div>}
                    <div className="mt-1 break-all text-xs text-slate-500">{file.relativePath}</div>
                    <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-500">
                      <span>{formatBytes(file.sizeBytes)}</span>
                      <span>· SHA-256 {file.sha256.slice(0, 16)}…</span>
                      <span>· {file.confidence}% heuristic classification score</span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {file.reasons.map((reason, i) => <span key={i} className="rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">{reason}</span>)}
                    </div>
                    {file.preview && <p className="mt-3 whitespace-pre-wrap break-words text-xs text-slate-500">{file.preview}</p>}
                    {file.walletAddresses.length > 0 && (
                      <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
                        <Wallet className="h-4 w-4" /> {file.walletAddresses.length} public address(es) detected; importing registers watch-only addresses.
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 lg:max-w-xs">
                    <select value={file.category} onChange={(e) => void changeCategory(file, e.target.value as Category)} disabled={busy} className="max-w-full rounded-lg border border-slate-300 bg-transparent px-2 py-2 text-xs dark:border-slate-700">
                      {CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
                    </select>
                    <button onClick={() => void downloadFile(file)} disabled={busy} title="Download" className="rounded-lg border border-slate-300 p-2 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"><Download className="h-4 w-4" /></button>
                    {file.walletAddresses.length > 0 && <button onClick={() => void importAddresses(file)} disabled={busy} title="Register detected addresses as watch-only" className="rounded-lg border border-slate-300 p-2 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"><Wallet className="h-4 w-4" /></button>}
                    <button onClick={() => void deleteFile(file)} disabled={busy} title="Delete file" className="rounded-lg border border-red-300 p-2 text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:hover:bg-red-950"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              </article>
            ))}
          </div>}
      </section>
    </div>
  );
}
