import React, { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { I, ib, cn, PageHeader, Tip, Toasts } from './ui.jsx';
import CreateBuild from './CreateBuild.jsx';
import Connections from './Connections.jsx';
import Home from './Home.jsx';
import { Deployments, DeploymentHistory } from './Cd.jsx';
import { Dashboard, History, Images, Creds, Config, Settings } from './pages.jsx';

// Sidebar order: Dashboard, CI (collapsible), CD (collapsible), Configuration, Settings (always last).
const TOP = [['home', 'Dashboard', 'home']];
const GROUPS = [
  { id: 'ci', label: 'CI', title: 'Continuous Integration', icon: 'ci', items: [['dash', 'CI Dashboard', 'dash'], ['create', 'Create Build', 'create'], ['hist', 'Build History', 'hist'], ['images', 'Docker Images', 'box'], ['creds', 'Registry Credentials', 'key']] },
  { id: 'cd', label: 'CD', title: 'Continuous Deployment', icon: 'cd', items: [['connections', 'Connections', 'server'], ['deploy', 'Deployments', 'rocket'], ['dhist', 'Deployment History', 'hist']] },
];
const STANDALONE = [['config', 'Configuration', 'sl'], ['settings', 'Settings', 'gear']];
const META = {
  home: ['Dashboard', 'Continuous integration and deployment at a glance.'],
  dash: ['CI Dashboard', 'Build activity, images and repositories.'],
  create: ['Create Build', 'Clone a repository, build a Docker image and push it when you are ready.'],
  hist: ['Build History', 'Every build with its status, duration and logs.'],
  images: ['Docker Images', 'Images built on this host.'],
  creds: ['Registry Credentials', 'Saved registry logins used when pushing images.'],
  connections: ['Connections', 'SSH connections to the servers you deploy to.'],
  deploy: ['Deployments', 'Roll images out to your connected servers.'],
  dhist: ['Deployment History', 'Past deployments and their logs.'],
  config: ['Configuration', 'Ports, Docker path, workspace and build defaults.'],
  settings: ['Settings', 'Appearance and API access.'],
};
const groupOf = (p) => GROUPS.find((g) => g.items.some((i) => i[0] === p))?.id;
const fromHash = () => { const h = location.hash.replace(/^#\/?/, ''); return META[h] ? h : 'home'; };

const RAIL = 56, MIN = 200, MAX = 420, DEFAULT = 232, COLLAPSE_AT = 140;
const itemCls = 'flex h-8 w-full min-w-0 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] text-foreground/80 transition-colors duration-150 hover:bg-black/[0.04] hover:text-foreground dark:hover:bg-white/5';
const activeCls = 'bg-black/[0.06] font-medium text-foreground dark:bg-white/10';

export default function App() {
  const saved = (() => { try { return JSON.parse(localStorage.getItem('dbm_sidebar')) || {}; } catch { return {}; } })();
  const [page, setPage] = useState(fromHash), [toasts, setToasts] = useState([]);
  const [col, setCol] = useState(!!saved.col), [sw, setSw] = useState(saved.sw || DEFAULT), [mob, setMob] = useState(false), [drag, setDrag] = useState(false);
  const [open, setOpen] = useState(() => ({ ci: true, cd: false, ...(saved.open || {}), ...(groupOf(fromHash()) ? { [groupOf(fromHash())]: true } : {}) }));
  const [ports, setPorts] = useState({ fe: '3000', be: '5000' }), [health, setHealth] = useState(null);
  const [dark, setDark] = useState(() => localStorage.getItem('dbm_theme') ? localStorage.getItem('dbm_theme') === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => { document.documentElement.classList.toggle('dark', dark); localStorage.setItem('dbm_theme', dark ? 'dark' : 'light'); }, [dark]);
  useEffect(() => { localStorage.setItem('dbm_sidebar', JSON.stringify({ col, sw, open })); }, [col, sw, open]);

  // Toasts: toast(message) or toast(message, 'success' | 'error' | 'info'). Without a type, failure-sounding text shows as an error.
  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback((msg, type) => {
    const id = Date.now() + Math.random();
    const kind = type || (/fail|error|cannot|can't|invalid|unable|denied|unreachable/i.test(msg) ? 'error' : 'success');
    setToasts((t) => [...t.slice(-3), { id, msg, type: kind }]);
    setTimeout(() => dismiss(id), kind === 'error' ? 6000 : 3500);
  }, [dismiss]);

  const toggleTheme = () => {
    const el = document.documentElement; el.classList.add('theme-anim');
    setDark((d) => !d); setTimeout(() => el.classList.remove('theme-anim'), 350);
  };

  const applyCfg = (c) => setPorts({ fe: c.frontendPort, be: c.backendPort });
  const savePorts = async (p) => { const c = await api('/config', { method: 'PUT', body: { frontendPort: p.fe, backendPort: p.be } }); applyCfg(c); toast('Ports saved.'); };

  useEffect(() => {
    api('/config').then(applyCfg).catch(() => {});
    const check = () => api('/health').then(setHealth).catch(() => setHealth({ docker: 'backend unreachable' }));
    check(); const t = setInterval(check, 30000); return () => clearInterval(t);
  }, []);

  // Browser back/forward and reload keep the current page.
  useEffect(() => {
    const on = () => { const p = fromHash(); setPage(p); const g = groupOf(p); if (g) setOpen((o) => ({ ...o, [g]: true })); };
    window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on);
  }, []);
  useEffect(() => { if (!mob) return; const k = (e) => e.key === 'Escape' && setMob(false); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [mob]);

  const go = (p) => { if (location.hash !== '#/' + p) history.pushState(null, '', '#/' + p); setPage(p); setMob(false); const g = groupOf(p); if (g) setOpen((o) => ({ ...o, [g]: true })); document.getElementById('main')?.scrollTo({ top: 0 }); };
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

  const item = (k, l, ic, rail) => <Tip key={k} label={l} show={rail}>
    <button aria-label={l} aria-current={page === k ? 'page' : undefined} onClick={() => go(k)} className={cn(itemCls, page === k && activeCls, rail && 'justify-center px-0')}>
      <I n={ic} s={16} c={cn('shrink-0 transition-colors', page === k && 'text-primary')} />{!rail && <span className="truncate">{l}</span>}</button>
  </Tip>;

  const group = (g, rail) => {
    const isOpen = open[g.id], has = groupOf(page) === g.id;
    return <div key={g.id} className="mt-1.5">
      <Tip label={`${g.label} – ${g.title}`} show={rail}>
        <button onClick={() => toggle(g.id)} aria-expanded={isOpen} aria-controls={'nav-' + g.id} aria-label={`${g.label} – ${g.title}`} className={cn(itemCls, 'font-medium text-foreground', rail && 'justify-center px-0')}>
          <I n={g.icon} s={16} c={cn('shrink-0', has ? 'text-primary' : 'text-muted-foreground')} />
          {!rail && <><span className="flex-1 truncate text-left">{g.label} <span className="text-xs font-normal text-muted-foreground">{g.title}</span></span>
            <I n="chevd" s={14} c={cn('shrink-0 text-muted-foreground transition-transform duration-200', !isOpen && '-rotate-90')} /></>}
        </button>
      </Tip>
      {/* grid-rows 0fr -> 1fr animates height without measuring; hidden items leave the tab order once closed */}
      <div id={'nav-' + g.id} className={cn('grid transition-[grid-template-rows,visibility] duration-200 ease-out', isOpen ? 'grid-rows-[1fr] visible' : 'grid-rows-[0fr] invisible')}>
        <div className="min-h-0 overflow-hidden"><div className={cn('mt-0.5 grid gap-0.5', !rail && 'ml-[18px] border-l pl-2')}>{g.items.map((n) => item(...n, rail))}</div></div>
      </div>
    </div>;
  };

  const body = (rail, drawer) => <div className={cn('flex h-full min-w-0 flex-col pb-3 pt-4', rail ? 'px-2' : 'px-3')}>
    <Tip label="New build" show={rail}>
      <button onClick={() => go('create')} aria-label="New build" className={cn('flex h-8 w-full items-center gap-2 rounded-lg border bg-card text-[13.5px] font-medium shadow-card transition-colors hover:bg-muted', rail ? 'justify-center' : 'px-2.5')}>
        <I n="plus" s={16} />{!rail && 'New build'}</button>
    </Tip>
    <nav aria-label="Main" className="mt-4 min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
      <div className="grid gap-0.5">{TOP.map((n) => item(...n, rail))}</div>
      {GROUPS.map((g) => group(g, rail))}
    </nav>
    <div className="grid gap-0.5 pt-3">
      {STANDALONE.map((n) => item(...n, rail))}
      {!drawer && <Tip label={col ? 'Expand sidebar' : 'Collapse sidebar'} show={rail}><button onClick={() => setCol(!col)} aria-label={col ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!col} className={cn(itemCls, 'hidden lg:flex', rail && 'justify-center px-0')}><I n="panel" s={16} c="shrink-0" />{!rail && 'Collapse'}</button></Tip>}
    </div>
  </div>;

  const [title, description] = META[page];
  return <div className="flex h-full flex-col bg-background">
    <a href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }} className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Skip to content</a>
    <header className="z-20 flex h-14 shrink-0 items-center justify-between border-b bg-background px-4 sm:px-5">
      <div className="flex items-center gap-3">
        <button className={ib + ' lg:hidden'} onClick={() => setMob(true)} aria-label="Open navigation"><I n="menu" s={20} /></button>
        <button onClick={() => go('home')} aria-label="DockerBuild Manager home" className="flex items-center gap-2.5 rounded-lg"><div className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground"><I n="box" s={18} /></div><b className="text-[15px] font-semibold tracking-tight">DockerBuild Manager</b></button>
      </div>
      <div className="flex items-center gap-2">
        <span role="status" className="hidden h-8 items-center gap-2 rounded-lg border bg-card px-2.5 text-xs text-muted-foreground sm:inline-flex"><i className={'size-2 rounded-full ' + (health ? (ok ? 'bg-healthy' : 'bg-critical') : 'bg-muted-foreground')} />{health ? (ok ? `Docker ${health.version}` : `Docker: ${health.docker}`) : 'Checking Docker…'}</span>
        <button className={ib} title={dark ? 'Switch to light theme' : 'Switch to dark theme'} aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'} onClick={toggleTheme}><I n={dark ? 'sun' : 'moon'} s={18} /></button>
        <div className="grid size-8 place-items-center rounded-full bg-primary/15 text-xs font-semibold text-primary dark:text-accent-foreground" title="Admin (self-hosted)">DB</div>
      </div>
    </header>

    <div className="flex min-h-0 flex-1">
      <aside style={{ width: col ? RAIL : sw }} className={cn('relative hidden shrink-0 border-r bg-sidebar lg:block', !drag && 'transition-[width] duration-200 ease-out')}>
        <div className="h-full overflow-hidden">{body(col, false)}</div>
        <div role="separator" aria-orientation="vertical" aria-label="Resize sidebar" tabIndex={0} title="Drag to resize · drag left to collapse · double-click to reset"
          onPointerDown={startDrag} onKeyDown={handleKey} onDoubleClick={() => { setCol(false); setSw(DEFAULT); }}
          className="group absolute inset-y-0 -right-1.5 z-20 w-3 cursor-col-resize touch-none outline-none">
          <span className={cn('absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-primary opacity-0 transition-opacity group-hover:opacity-60 group-focus-visible:opacity-100', drag && 'opacity-100')} />
        </div>
      </aside>

      {mob && <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
        <div className="absolute inset-0 animate-fade-in bg-black/30" onClick={() => setMob(false)} />
        <aside className="absolute inset-y-0 left-0 w-[260px] max-w-[85vw] animate-slide-in overflow-y-auto bg-sidebar shadow-xl">{body(false, true)}</aside>
      </div>}

      <main id="main" tabIndex={-1} className="min-w-0 flex-1 overflow-y-auto px-4 py-6 outline-none sm:px-8 sm:py-8 lg:px-10">
        <div key={page} className="mx-auto w-full max-w-[1400px] animate-fade-in">
          <PageHeader title={title} description={description} />
          {page === 'home' && <Home go={go} />}
          {page === 'dash' && <Dashboard go={go} />}
          {page === 'create' && <CreateBuild ports={ports} savePorts={savePorts} toast={toast} />}
          {page === 'hist' && <History />}
          {page === 'images' && <Images toast={toast} />}
          {page === 'creds' && <Creds toast={toast} />}
          {page === 'connections' && <Connections toast={toast} health={health} />}
          {page === 'deploy' && <Deployments go={go} />}
          {page === 'dhist' && <DeploymentHistory go={go} />}
          {page === 'config' && <Config ports={ports} savePorts={savePorts} health={health} toast={toast} />}
          {page === 'settings' && <Settings dark={dark} setDark={setDark} toast={toast} />}
        </div>
      </main>
    </div>
    <Toasts items={toasts} dismiss={dismiss} />
  </div>;
}
