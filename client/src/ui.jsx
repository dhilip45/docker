import React, { useEffect, useRef, useState } from 'react';
import { api, stream, useLoad } from './api.js';

import {
  PanelLeft, ChevronDown, GitBranch, CloudUpload, Server, Lock, LayoutDashboard, Plus, PlusCircle, History, Container, KeyRound, SlidersHorizontal,
  Settings, Menu, Search, Trash2, Eye, EyeOff, Upload, FileText, Folder, X, Play, Pencil, Plug, Moon, Sun, Terminal, Rocket, Check, CheckCircle2,
  AlertTriangle, XCircle, Loader2, Info, ShieldCheck, ShieldAlert, Activity, FileKey, RefreshCw, Inbox, Gauge,
} from 'lucide-react';

// One icon set (Lucide), one size and one stroke width everywhere. Names are kept short for use as <I n="..." />.
const ICONS = {
  panel: PanelLeft, chevd: ChevronDown, ci: GitBranch, cd: CloudUpload, server: Server, lock: Lock, dash: Gauge, home: LayoutDashboard,
  plus: Plus, create: PlusCircle, hist: History, box: Container, key: KeyRound, sl: SlidersHorizontal, gear: Settings, menu: Menu, search: Search,
  trash: Trash2, eye: Eye, eyeoff: EyeOff, up: Upload, file: FileText, folder: Folder, x: X, play: Play, edit: Pencil, plug: Plug, moon: Moon, sun: Sun,
  term: Terminal, branch: GitBranch, rocket: Rocket, check: Check, ok: CheckCircle2, warn: AlertTriangle, fail: XCircle, spin: Loader2, info: Info,
  shield: ShieldCheck, shieldx: ShieldAlert, activity: Activity, sshkey: FileKey, refresh: RefreshCw, inbox: Inbox, gauge: Gauge,
};
export const I = ({ n, s = 16, c = '' }) => { const C = ICONS[n]; return C ? <C size={s} strokeWidth={1.75} className={c} aria-hidden="true" /> : null; };

export const cn = (...a) => a.filter(Boolean).join(' ');
export const card = 'rounded-xl border bg-card text-card-foreground shadow-card';
export const inp = 'flex h-9 w-full rounded-lg border border-input bg-surface/60 px-3 py-1 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-offset-0 disabled:cursor-not-allowed disabled:opacity-50';
export const ta = inp.replace('h-9', 'min-h-[4.5rem]').replace('py-1', 'py-2');
const btn = 'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg h-9 text-sm font-medium transition-all duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0 ';
export const bp = btn + 'px-4 bg-primary text-primary-foreground shadow-sm hover:bg-primary/90';
export const bs = btn + 'px-3.5 border border-input bg-transparent hover:bg-accent hover:text-accent-foreground';
export const bgh = btn + 'px-4 border border-primary/20 bg-primary/10 text-primary hover:bg-primary/15';
export const ib = 'inline-flex items-center justify-center rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground';
export const TYPES = ['Docker Hub', 'GitHub Container Registry', 'AWS Elastic Container Registry', 'Custom Private Registry'];

const SC = {
  Success: 'border-healthy/30 bg-healthy/10 text-healthy',
  Failed: 'border-critical/30 bg-critical/10 text-critical',
  Running: 'border-info/30 bg-info/10 text-info',
  Queued: 'border-info/30 bg-info/10 text-info',
  Connected: 'border-healthy/30 bg-healthy/10 text-healthy',
  Disconnected: 'border-critical/30 bg-critical/10 text-critical',
  'Authentication Failed': 'border-warning/30 bg-warning/10 text-warning',
  'Not Tested': 'border-border bg-muted text-muted-foreground',
  Default: 'border-transparent bg-primary/15 text-primary dark:text-accent-foreground',
};
export const Badge = ({ s }) => <span className={'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ' + (SC[s] || 'text-muted-foreground')}>{s}</span>;
export const Td = ({ children, c = '' }) => <td className={'px-4 py-3 whitespace-nowrap text-foreground/80 ' + c}>{children}</td>;
export const Table = ({ head, children, empty, stickyLast }) => (
  <div className="overflow-x-auto rounded-xl"><table className={'w-full text-sm' + (stickyLast ? ' [&_th:last-child]:sticky [&_th:last-child]:right-0 [&_td:last-child]:sticky [&_td:last-child]:right-0 [&_td:last-child]:bg-card [&_th:last-child]:bg-surface-raised' : '')}>
    <thead><tr className="border-b">{head.map((h) => <th key={h} scope="col" className="h-10 whitespace-nowrap bg-surface-raised/95 px-4 text-left align-middle text-xs font-medium text-muted-foreground">{h}</th>)}</tr></thead>
    <tbody className="divide-y divide-border">{children}</tbody>
  </table>{empty && <div className="p-8 text-center text-sm text-muted-foreground">{empty}</div>}</div>
);
export const Section = ({ title, desc, icon, right, children }) => (
  <section className={card}>
    <div className="flex items-center justify-between gap-3 border-b px-5 py-4">
      <div className="flex min-w-0 items-center gap-3">
        {icon && <div className="grid size-9 shrink-0 place-items-center rounded-lg border bg-muted/50 text-muted-foreground"><I n={icon} s={17} /></div>}
        <div className="min-w-0"><h2 className="text-base font-semibold leading-tight tracking-tight">{title}</h2>{desc && <p className="mt-0.5 text-[13px] text-muted-foreground">{desc}</p>}</div>
      </div>{right}
    </div>
    <div className="p-5">{children}</div>
  </section>
);
export const Field = ({ label, err, hint, children }) => (
  <label className="block"><span className="mb-1.5 block text-[13px] font-medium">{label}</span>{children}
    {hint && !err && <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>}
    {err && <span className="mt-1 block text-xs text-critical">{err}</span>}</label>
);
export const PageHeader = ({ title, description, actions }) => (
  <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
    <div className="min-w-0"><h1 className="text-2xl font-semibold tracking-tight">{title}</h1>{description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}</div>
    {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
  </div>
);
export const ErrBox = ({ err }) => err ? <div className="rounded-lg border border-critical/30 bg-critical/10 px-3 py-2 text-sm text-critical">{err}. Check that the backend is running and the API token in Settings is correct.</div> : null;
export const Modal = ({ title, onClose, children, size = 'max-w-2xl' }) => {
  const ref = useRef();
  useEffect(() => {
    const prev = document.activeElement;
    ref.current && ref.current.focus();
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => { window.removeEventListener('keydown', k); prev && prev.focus && prev.focus(); };
  }, []); // eslint-disable-line
  return <div className="fixed inset-0 z-50 flex animate-fade-in items-center justify-center bg-black/40 p-4" onClick={onClose}>
    <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={card + ' flex max-h-[85vh] w-full animate-pop-in flex-col outline-none ' + size} onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center justify-between border-b px-5 py-3"><h3 className="font-semibold">{title}</h3><button className={ib} onClick={onClose} aria-label="Close dialog"><I n="x" /></button></div>
      <div className="overflow-y-auto p-5">{children}</div>
    </div>
  </div>;
};

// Confirmation before anything destructive. onConfirm may be async; the button shows a spinner while it runs.
export function ConfirmDialog({ title, children, confirmLabel = 'Confirm', danger, onConfirm, onCancel }) {
  const [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); try { await onConfirm(); } finally { setBusy(false); } };
  return <Modal title={title} onClose={busy ? () => {} : onCancel} size="max-w-md">
    <div className="text-sm text-foreground/80">{children}</div>
    <div className="mt-5 flex justify-end gap-2">
      <button className={bs} onClick={onCancel} disabled={busy}>Cancel</button>
      <button className={(danger ? btn + 'px-4 bg-critical text-white shadow-sm hover:bg-critical/90' : bp)} onClick={go} disabled={busy}>{busy && <I n="spin" c="animate-spin" />}{confirmLabel}</button>
    </div>
  </Modal>;
}

export const Skel = ({ c = 'h-4 w-full' }) => <div className={'animate-pulse rounded-md bg-muted ' + c} aria-hidden="true" />;
export const Spinner = ({ s = 16 }) => <I n="spin" s={s} c="animate-spin" />;
export const Empty = ({ icon = 'inbox', title, children }) => (
  <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
    <div className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground"><I n={icon} s={20} /></div>
    <p className="text-sm font-medium">{title}</p>{children && <p className="max-w-sm text-[13px] text-muted-foreground">{children}</p>}
  </div>
);

// Tooltip for icon-only controls (collapsed sidebar). Fixed-positioned so scrolling/overflow containers cannot clip it.
export const Tip = ({ label, show = true, children }) => {
  const [pos, setPos] = useState(null);
  if (!show) return children;
  const open = (e) => { const r = e.currentTarget.getBoundingClientRect(); setPos({ x: r.right + 8, y: r.top + r.height / 2 }); };
  return <div onMouseEnter={open} onMouseLeave={() => setPos(null)} onFocus={open} onBlur={() => setPos(null)}>
    {children}
    {pos && <span role="tooltip" style={{ left: pos.x, top: pos.y }} className="pointer-events-none fixed z-[70] -translate-y-1/2 animate-fade-in whitespace-nowrap rounded-md bg-foreground px-2 py-1 text-xs text-background shadow-lg">{label}</span>}
  </div>;
};

const TOAST = { success: ['ok', 'text-healthy'], error: ['fail', 'text-critical'], info: ['info', 'text-info'] };
export const Toasts = ({ items, dismiss }) => (
  <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2" role="region" aria-label="Notifications" aria-live="polite">
    {items.map((t) => { const [ic, col] = TOAST[t.type] || TOAST.info; return (
      <div key={t.id} className="pointer-events-auto flex animate-slide-in items-start gap-2.5 rounded-lg border bg-card px-3.5 py-3 text-sm text-card-foreground shadow-lg">
        <I n={ic} s={18} c={'mt-0.5 shrink-0 ' + col} /><span className="min-w-0 flex-1 break-words">{t.msg}</span>
        <button className={ib + ' -m-1'} onClick={() => dismiss(t.id)} aria-label="Dismiss notification"><I n="x" s={14} /></button>
      </div>); })}
  </div>
);

export const Term = ({ lines, h = 'h-56' }) => {
  const r = useRef();
  useEffect(() => { if (r.current) r.current.scrollTop = r.current.scrollHeight; }, [lines]);
  return <div ref={r} className={'overflow-y-auto whitespace-pre-wrap break-all rounded-lg border bg-[#0a1526] p-3 font-mono text-xs leading-5 text-slate-300 ' + h}>
    {lines.length ? lines.map((l, i) => <div key={i} className={/^ERROR|failed/i.test(l) ? 'text-red-400' : /^Successfully|^Pushed/.test(l) ? 'text-emerald-400' : ''}>{l}</div>) : <div className="text-muted-foreground">Waiting for output…</div>}
  </div>;
};
export const Progress = ({ v, s }) => <div className="h-2 overflow-hidden rounded-full bg-muted"><div className={'h-full rounded-full transition-all ' + (s === 'Failed' ? 'bg-critical' : s === 'Success' ? 'bg-healthy' : 'bg-primary') + (v == null ? ' animate-pulse' : '')} style={{ width: (v ?? 100) + '%' }} /></div>;

export function LogModal({ id, title, onClose }) {
  const [lines, setLines] = useState([]); const [st, setSt] = useState('Running');
  useEffect(() => { const es = stream(`/builds/${id}/logs`, (l) => setLines((x) => [...x, l]), setSt); return () => es.close(); }, [id]);
  return <Modal title={title} onClose={onClose}><div className="mb-3"><Badge s={st} /></div><Term lines={lines} h="h-72" /></Modal>;
}

// Manual push: choose registry + saved credential, then push. Never runs automatically.
export function PushPanel({ image, tag, enabled = true, toast }) {
  const { data: creds, err } = useLoad(() => api('/credentials'));
  const [reg, setReg] = useState(''); const [cid, setCid] = useState('');
  const [st, setSt] = useState('Idle'); const [lines, setLines] = useState([]);
  const es = useRef(); useEffect(() => () => es.current && es.current.close(), []);
  useEffect(() => {
    if (!creds || cid) return;
    const d = creds.find((c) => c.isDefault) || creds[0];
    if (d) { setReg(d.type); setCid(String(d.id)); }
  }, [creds]); // eslint-disable-line
  const list = (creds || []).filter((c) => c.type === reg);
  const c = (creds || []).find((x) => String(x.id) === String(cid));
  const hub = c && (c.type === 'Docker Hub' || c.type === 'GitHub Container Registry');
  const ref = c ? `${c.type === 'Docker Hub' ? 'docker.io' : c.url}/${hub ? c.username.toLowerCase() + '/' : ''}${image}:${tag}` : `${image}:${tag}`;
  const push = async () => {
    setLines([]); setSt('Running');
    try {
      const r = await api('/push', { method: 'POST', body: { image, tag, credentialId: +cid } });
      es.current = stream(`/push/${r.id}/logs`, (l) => setLines((x) => [...x, l]), setSt);
    } catch (e) { setSt('Failed'); setLines(['ERROR: ' + e.message]); toast && toast(e.message); }
  };
  return <div className="space-y-3">
    <ErrBox err={err} />
    {creds && !creds.length && <p className="text-sm text-muted-foreground">No saved credentials yet. Add one on the Registry Credentials page.</p>}
    <div className="grid grid-cols-2 gap-3">
      <Field label="Registry"><select className={inp} value={reg} onChange={(e) => { setReg(e.target.value); const n = (creds || []).find((x) => x.type === e.target.value); setCid(n ? String(n.id) : ''); }}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
      <Field label="Saved credential"><select className={inp} value={cid} onChange={(e) => setCid(e.target.value)}>{list.map((x) => <option key={x.id} value={x.id}>{x.name}{x.isDefault ? ' (default)' : ''}</option>)}</select></Field>
    </div>
    <div className="text-xs font-mono bg-muted dark:bg-muted rounded px-2 py-1.5 break-all">{ref}</div>
    <div className="flex items-center gap-3">
      <button className={enabled ? bp : bs} disabled={!enabled || !cid || st === 'Running'} onClick={push}><I n="up" s={14} />Push image</button>
      {!enabled && <span className="text-xs text-muted-foreground">Build the image first.</span>}{st !== 'Idle' && <Badge s={st} />}
    </div>
    {st !== 'Idle' && <><Progress v={st === 'Running' ? null : 100} s={st} /><Term lines={lines} h="h-32" /></>}
  </div>;
}
