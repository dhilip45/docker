import React, { useEffect, useRef, useState } from 'react';
import { api, stream, useLoad } from './api.js';

const P = { chevd: 'M6 9l6 6 6-6', ci: 'M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3', cd: 'M12 12v8M8 16l4-4 4 4M20 16.5A4.5 4.5 0 0 0 18 8a6 6 0 0 0-11.7 1.5A4 4 0 0 0 6 17h2', server: 'M3 4h18v6H3zM3 14h18v6H3zM7 7h.01M7 17h.01', lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4', dash: 'M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z', plus: 'M12 5v14M5 12h14', hist: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l4 2', box: 'M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8', key: 'M15 7a4 4 0 1 1-3 6.5L4 21H2v-3l8-8a4 4 0 0 1 5-3z', sl: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6', gear: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2', menu: 'M3 6h18M3 12h18M3 18h18', search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3', trash: 'M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14', eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', up: 'M12 16V4M7 9l5-5 5 5M4 20h16', file: 'M14 3H6v18h12V7zM14 3v4h4', folder: 'M3 6h6l2 2h10v12H3z', x: 'M6 6l12 12M18 6L6 18', play: 'M6 4l14 8-14 8z', edit: 'M4 20h4L19 9l-4-4L4 16z', plug: 'M12 22v-5M9 8V2M15 8V2M6 8h12v4a6 6 0 0 1-12 0z', moon: 'M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z', sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 1v3M12 20v3M1 12h3M20 12h3M4 4l2 2M18 18l2 2M20 4l-2 2M6 18l-2 2', term: 'M4 5h16v14H4zM7 10l3 2-3 2M12 15h5', branch: 'M6 3v12M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 9c0 6-12 3-12 6' };
export const I = ({ n, s = 16, c = '' }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={c}><path d={P[n]} /></svg>;

export const card = 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[10px] shadow-card';
export const inp = 'w-full h-10 px-3 text-sm rounded-[5px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 placeholder:text-slate-400 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60';
export const bp = 'inline-flex items-center justify-center gap-2 h-10 px-4 rounded-[5px] text-sm font-medium bg-primary hover:bg-primary-dark text-white disabled:opacity-50 disabled:cursor-not-allowed';
export const bs = 'inline-flex items-center justify-center gap-2 h-10 px-3.5 rounded-[5px] text-sm font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50';
export const bgh = 'inline-flex items-center justify-center gap-2 h-10 px-4 rounded-[5px] text-sm font-medium bg-primary-ghost border border-primary-ghostline text-primary hover:bg-primary-soft dark:bg-primary/10 dark:border-primary/30 dark:text-blue-300 disabled:opacity-50';
export const ib = 'p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white';
export const TYPES = ['Docker Hub', 'GitHub Container Registry', 'AWS Elastic Container Registry', 'Custom Private Registry'];

const SC = {
  Success: 'text-green-600 border-green-300 dark:text-green-400 dark:border-green-800',
  Failed: 'text-red-500 border-red-200 dark:text-red-400 dark:border-red-900',
  Running: 'text-primary border-primary-line dark:text-blue-300 dark:border-primary/40',
  Queued: 'text-primary border-primary-line dark:text-blue-300 dark:border-primary/40',
  Default: 'text-primary border-primary-line dark:text-blue-300 dark:border-primary/40',
};
export const Badge = ({ s }) => <span className={'inline-block px-2 py-0.5 rounded-[3px] border text-xs font-medium bg-white dark:bg-transparent ' + (SC[s] || 'text-slate-600 border-slate-200 dark:text-slate-300 dark:border-slate-700')}>{s}</span>;
export const Td = ({ children, c = '' }) => <td className={'px-3 py-3.5 whitespace-nowrap text-slate-700 dark:text-slate-300 ' + c}>{children}</td>;
export const Table = ({ head, children, empty }) => (
  <div className="overflow-x-auto"><table className="w-full text-[14px]">
    <thead><tr>{head.map((h) => <th key={h} className="text-left font-medium text-[13px] text-slate-700 dark:text-slate-300 px-3 h-12 whitespace-nowrap bg-slate-100 dark:bg-slate-800/60">{h}</th>)}</tr></thead>
    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">{children}</tbody>
  </table>{empty && <div className="p-8 text-center text-sm text-slate-500">{empty}</div>}</div>
);
export const Section = ({ title, desc, icon, right, children }) => (
  <section className={card}>
    <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-800">
      <div className="flex items-center gap-3 min-w-0">
        {icon && <div className="w-10 h-10 shrink-0 rounded-lg border border-slate-200 dark:border-slate-700 grid place-items-center text-slate-700 dark:text-slate-300 shadow-sm"><I n={icon} s={19} /></div>}
        <div className="min-w-0"><h2 className="text-[17px] font-medium leading-tight">{title}</h2>{desc && <p className="text-[12.5px] text-slate-600 dark:text-slate-400 mt-0.5">{desc}</p>}</div>
      </div>{right}
    </div>
    <div className="p-5">{children}</div>
  </section>
);
export const Field = ({ label, err, hint, children }) => (
  <label className="block"><span className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">{label}</span>{children}
    {hint && !err && <span className="block text-xs text-slate-500 mt-1">{hint}</span>}
    {err && <span className="block text-xs text-red-600 dark:text-red-400 mt-1">{err}</span>}</label>
);
export const ErrBox = ({ err }) => err ? <div className="rounded-md border border-red-300 bg-red-50 dark:bg-red-950/40 dark:border-red-900 text-red-800 dark:text-red-200 text-sm px-3 py-2">{err}. Check that the backend is running and the API token in Settings is correct.</div> : null;
export const Modal = ({ title, onClose, children }) => (
  <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={onClose}>
    <div className={card + ' w-full max-w-2xl max-h-[85vh] flex flex-col'} onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 dark:border-slate-800"><h3 className="font-semibold">{title}</h3><button className={ib} onClick={onClose}><I n="x" /></button></div>
      <div className="p-5 overflow-y-auto">{children}</div>
    </div>
  </div>
);
export const Term = ({ lines, h = 'h-56' }) => {
  const r = useRef();
  useEffect(() => { if (r.current) r.current.scrollTop = r.current.scrollHeight; }, [lines]);
  return <div ref={r} className={'bg-[#0a1526] text-slate-300 font-mono text-xs rounded-md p-3 overflow-y-auto leading-5 whitespace-pre-wrap break-all ' + h}>
    {lines.length ? lines.map((l, i) => <div key={i} className={/^ERROR|failed/i.test(l) ? 'text-red-400' : /^Successfully|^Pushed/.test(l) ? 'text-emerald-400' : ''}>{l}</div>) : <div className="text-slate-500">Waiting for output…</div>}
  </div>;
};
export const Progress = ({ v, s }) => <div className="h-2 rounded bg-slate-200 dark:bg-slate-800 overflow-hidden"><div className={'h-full transition-all ' + (s === 'Failed' ? 'bg-red-500' : s === 'Success' ? 'bg-emerald-500' : 'bg-primary') + (v == null ? ' animate-pulse' : '')} style={{ width: (v ?? 100) + '%' }} /></div>;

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
    {creds && !creds.length && <p className="text-sm text-slate-500">No saved credentials yet. Add one on the Registry Credentials page.</p>}
    <div className="grid grid-cols-2 gap-3">
      <Field label="Registry"><select className={inp} value={reg} onChange={(e) => { setReg(e.target.value); const n = (creds || []).find((x) => x.type === e.target.value); setCid(n ? String(n.id) : ''); }}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
      <Field label="Saved credential"><select className={inp} value={cid} onChange={(e) => setCid(e.target.value)}>{list.map((x) => <option key={x.id} value={x.id}>{x.name}{x.isDefault ? ' (default)' : ''}</option>)}</select></Field>
    </div>
    <div className="text-xs font-mono bg-slate-100 dark:bg-slate-800 rounded px-2 py-1.5 break-all">{ref}</div>
    <div className="flex items-center gap-3">
      <button className={enabled ? bp : bs} disabled={!enabled || !cid || st === 'Running'} onClick={push}><I n="up" s={14} />Push image</button>
      {!enabled && <span className="text-xs text-slate-500">Build the image first.</span>}{st !== 'Idle' && <Badge s={st} />}
    </div>
    {st !== 'Idle' && <><Progress v={st === 'Running' ? null : 100} s={st} /><Term lines={lines} h="h-32" /></>}
  </div>;
}
