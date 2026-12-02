import React, { useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { I, ib, cn, PageHeader } from './ui.jsx';
import CreateBuild from './CreateBuild.jsx';
import Connections from './Connections.jsx';
import { Dashboard, History, Images, Creds, Config, Settings } from './pages.jsx';

// Sidebar model: two independent collapsible modules, then Configuration and Settings (Settings is last).
const GROUPS = [
  { id: 'ci', label: 'CI', title: 'Continuous Integration', icon: 'ci', items: [['dash', 'Dashboard', 'dash'], ['create', 'Create Build', 'plus'], ['hist', 'Build History', 'hist'], ['images', 'Docker Images', 'box'], ['creds', 'Registry Credentials', 'key']] },
  { id: 'cd', label: 'CD', title: 'Continuous Deployment', icon: 'cd', items: [['connections', 'Connections', 'server']] },
];
const STANDALONE = [['config', 'Configuration', 'sl'], ['settings', 'Settings', 'gear']];
const META = {
  dash: ['Dashboard', 'Build activity, images and repositories at a glance.'],
  create: ['Create Build', 'Clone a repository, build a Docker image and push it when you are ready.'],
  hist: ['Build History', 'Every build with its status, duration and logs.'],
  images: ['Docker Images', 'Images built on this host.'],
  creds: ['Registry Credentials', 'Saved registry logins used when pushing images.'],
  connections: ['Connections', 'Credentials for the servers you deploy to.'],
  config: ['Configuration', 'Ports, Docker path, workspace and build defaults.'],
  settings: ['Settings', 'Appearance and API access.'],
};
const groupOf = (p) => GROUPS.find((g) => g.items.some((i) => i[0] === p))?.id;

const RAIL = 56, MIN = 200, MAX = 420, DEFAULT = 232, COLLAPSE_AT = 140;
const itemCls = 'flex h-8 w-full min-w-0 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] text-foreground/80 transition-colors hover:bg-black/[0.04] hover:text-foreground dark:hover:bg-white/5';
const activeCls = 'bg-black/[0.06] font-medium text-foreground dark:bg-white/10';

export default function App() {
  const saved = (() => { try { return JSON.parse(localStorage.getItem('dbm_sidebar')) || {}; } catch { return {}; } })();
  const [page, setPage] = useState('create'), [msg, setMsg] = useState('');
  const [col, setCol] = useState(!!saved.col), [sw, setSw] = useState(saved.sw || DEFAULT), [mob, setMob] = useState(false), [drag, setDrag] = useState(false);
  const [open, setOpen] = useState({ ci: true, cd: false }), [conns, setConns] = useState([]);
  const [ports, setPorts] = useState({ fe: '3000', be: '5000' }), [health, setHealth] = useState(null);
  const [dark, setDark] = useState(() => localStorage.getItem('dbm_theme') ? localStorage.getItem('dbm_theme') === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => { document.documentElement.classList.toggle('dark', dark); localStorage.setItem('dbm_theme', dark ? 'dark' : 'light'); }, [dark]);
  useEffect(() => { localStorage.setItem('dbm_sidebar', JSON.stringify({ col, sw })); }, [col, sw]);

  const toast = (m) => { setMsg(m); setTimeout(() => setMsg(''), 3000); };
  const applyCfg = (c) => setPorts({ fe: c.frontendPort, be: c.backendPort });
  const savePorts = async (p) => { const c = await api('/config', { method: 'PUT', body: { frontendPort: p.fe, backendPort: p.be } }); applyCfg(c); toast('Ports saved.'); };

  useEffect(() => {
    api('/config').then(applyCfg).catch(() => {});
    const check = () => api('/health').then(setHealth).catch(() => setHealth({ docker: 'backend unreachable' }));
    check(); const t = setInterval(check, 30000); return () => clearInterval(t);
  }, []);

  const go = (p) => { setPage(p); setMob(false); const g = groupOf(p); if (g) setOpen((o) => ({ ...o, [g]: true })); };
  const toggle = (id) => setOpen((o) => ({ ...o, [id]: !o[id] }));
  const ok = health?.docker === 'connected';

  // Drag the sidebar edge to resize; dragging below COLLAPSE_AT collapses it to the icon rail.
  const startDrag = (e) => {
    if (e.button !== 0) return;
    e.preventDefault(); setDrag(true);
    const sx = e.clientX, w0 = col ? RAIL : sw;
    document.body.style.cursor = 'col-resize'; document.body.style.userSelect = 'none';
    const move = (ev) => { const w = w0 + ev.clientX - sx; if (w < COLLAPSE_AT) setCol(true); else { setCol(false); setSw(Math.min(MAX, Math.max(MIN, w))); } };
    const up = () => { setDrag(false); document.body.style.cursor = ''; document.body.style.userSelect = ''; window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  const handleKey = (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setCol((c) => !c); }
    else if (e.key === 'ArrowLeft') setSw((w) => Math.max(MIN, w - 16));
    else if (e.key === 'ArrowRight') { setCol(false); setSw((w) => Math.min(MAX, w + 16)); }
  };

  const item = (k, l, ic, rail) => <button key={k} title={l} aria-current={page === k ? 'page' : undefined} onClick={() => go(k)} className={cn(itemCls, page === k && activeCls, rail && 'justify-center px-0')}>
    <I n={ic} s={16} c="shrink-0" />{!rail && <span className="truncate">{l}</span>}</button>;

  const group = (g, rail) => {
    const isOpen = open[g.id], has = groupOf(page) === g.id;
    return <div key={g.id} className="mt-1.5 first:mt-0">
      <button onClick={() => toggle(g.id)} aria-expanded={isOpen} aria-controls={'nav-' + g.id} title={`${g.label} – ${g.title}`} className={cn(itemCls, 'font-medium text-foreground', rail && 'justify-center px-0')}>
        <I n={g.icon} s={16} c={cn('shrink-0', has ? 'text-primary' : 'text-muted-foreground')} />
        {!rail && <><span className="flex-1 truncate text-left">{g.label} <span className="text-xs font-normal text-muted-foreground">{g.title}</span></span>
          <I n="chevd" s={14} c={cn('shrink-0 text-muted-foreground transition-transform duration-200', !isOpen && '-rotate-90')} /></>}
      </button>
      {isOpen && <div id={'nav-' + g.id} className={cn('mt-0.5 grid gap-0.5', !rail && 'ml-[18px] border-l pl-2')}>{g.items.map((n) => item(...n, rail))}</div>}
    </div>;
  };

  const body = (rail, drawer) => <div className={cn('flex h-full min-w-0 flex-col pb-3 pt-4', rail ? 'px-2' : 'px-3')}>
    <button onClick={() => go('create')} title="New build" className={cn('flex h-8 items-center gap-2 rounded-lg border bg-card text-[13.5px] font-medium shadow-card transition-colors hover:bg-muted', rail ? 'w-full justify-center' : 'px-2.5')}>
      <I n="plus" s={16} />{!rail && 'New build'}</button>
    <nav aria-label="Main" className="mt-4 min-h-0 flex-1 overflow-y-auto overflow-x-hidden">{GROUPS.map((g) => group(g, rail))}</nav>
    <div className="grid gap-0.5 pt-3">
      {STANDALONE.map((n) => item(...n, rail))}
      {!drawer && <button onClick={() => setCol(!col)} title={col ? 'Expand sidebar' : 'Collapse sidebar'} className={cn(itemCls, 'hidden lg:flex', rail && 'justify-center px-0')}><I n="panel" s={16} c="shrink-0" />{!rail && 'Collapse'}</button>}
    </div>
  </div>;

  const [title, description] = META[page];
  return <div className="flex h-full flex-col bg-background">
    <a href="#main" className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Skip to content</a>
    <header className="z-20 flex h-14 shrink-0 items-center justify-between border-b bg-background px-4 sm:px-5">
      <div className="flex items-center gap-3">
        <button className={ib + ' lg:hidden'} onClick={() => setMob(true)} aria-label="Open navigation"><I n="menu" s={20} /></button>
        <div className="flex items-center gap-2.5"><div className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground"><I n="box" s={18} /></div><b className="text-[15px] font-semibold tracking-tight">DockerBuild Manager</b></div>
      </div>
      <div className="flex items-center gap-2">
        <span className="hidden h-8 items-center gap-2 rounded-lg border bg-card px-2.5 text-xs text-muted-foreground sm:inline-flex"><i className={'size-2 rounded-full ' + (health ? (ok ? 'bg-healthy' : 'bg-critical') : 'bg-muted-foreground')} />{health ? (ok ? `Docker ${health.version}` : `Docker: ${health.docker}`) : 'Checking Docker…'}</span>
        <button className={ib} title="Toggle theme" aria-label="Toggle theme" onClick={() => setDark(!dark)}><I n={dark ? 'sun' : 'moon'} s={18} /></button>
        <div className="grid size-8 place-items-center rounded-full bg-primary/15 text-xs font-semibold text-primary dark:text-accent-foreground" title="Admin (self-hosted)">DB</div>
      </div>
    </header>

    <div className="flex min-h-0 flex-1">
      <aside style={{ width: col ? RAIL : sw }} className="relative hidden shrink-0 border-r bg-sidebar lg:block">
        <div className="h-full overflow-hidden">{body(col, false)}</div>
        <div role="separator" aria-orientation="vertical" aria-label="Resize sidebar" tabIndex={0} title="Drag to resize · drag left to collapse · double-click to reset"
          onPointerDown={startDrag} onKeyDown={handleKey} onDoubleClick={() => { setCol(false); setSw(DEFAULT); }}
          className="group absolute inset-y-0 -right-1.5 z-20 w-3 cursor-col-resize touch-none outline-none">
          <span className={cn('absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-primary opacity-0 transition-opacity group-hover:opacity-60 group-focus-visible:opacity-100', drag && 'opacity-100')} />
        </div>
      </aside>

      {mob && <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
        <div className="absolute inset-0 bg-black/30" onClick={() => setMob(false)} />
        <aside className="absolute inset-y-0 left-0 w-[260px] max-w-[85vw] overflow-y-auto bg-sidebar shadow-xl">{body(false, true)}</aside>
      </div>}

      <main id="main" className="min-w-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-8 lg:px-10">
        <div className="mx-auto w-full max-w-[1400px]">
          <PageHeader title={title} description={description} />
          {page === 'dash' && <Dashboard go={go} />}
          {page === 'create' && <CreateBuild ports={ports} savePorts={savePorts} toast={toast} />}
          {page === 'hist' && <History />}
          {page === 'images' && <Images toast={toast} />}
          {page === 'creds' && <Creds toast={toast} />}
          {page === 'connections' && <Connections toast={toast} conns={conns} setConns={setConns} />}
          {page === 'config' && <Config ports={ports} savePorts={savePorts} health={health} toast={toast} />}
          {page === 'settings' && <Settings dark={dark} setDark={setDark} toast={toast} />}
        </div>
      </main>
    </div>
    {msg && <div className="fixed bottom-6 right-6 z-50 max-w-sm rounded-lg border bg-card px-4 py-2.5 text-sm text-card-foreground shadow-lg">{msg}</div>}
  </div>;
}
