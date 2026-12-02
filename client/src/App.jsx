import React, { useEffect, useState } from 'react';
import { api } from './api.js';
import { I, ib } from './ui.jsx';
import CreateBuild from './CreateBuild.jsx';
import Connections from './Connections.jsx';
import { Dashboard, History, Images, Creds, Config, Settings } from './pages.jsx';

// Sidebar model: two independent collapsible modules, then standalone items (Settings stays last).
const GROUPS = [
  { id: 'ci', label: 'CI', title: 'Continuous Integration', icon: 'ci', items: [['dash', 'Dashboard', 'dash'], ['create', 'Create Build', 'plus'], ['hist', 'Build History', 'hist'], ['images', 'Docker Images', 'box'], ['creds', 'Registry Credentials', 'key']] },
  { id: 'cd', label: 'CD', title: 'Continuous Deployment', icon: 'cd', items: [['connections', 'Connections', 'server']] },
];
const STANDALONE = [['config', 'Configuration', 'sl'], ['settings', 'Settings', 'gear']];
const TITLES = Object.fromEntries([...GROUPS.flatMap((g) => g.items), ...STANDALONE].map(([k, l]) => [k, l]));
const groupOf = (p) => GROUPS.find((g) => g.items.some((i) => i[0] === p))?.id;

export default function App() {
  const [page, setPage] = useState('create'), [col, setCol] = useState(false), [mob, setMob] = useState(false), [msg, setMsg] = useState('');
  const [open, setOpen] = useState({ ci: true, cd: false }), [conns, setConns] = useState([]);
  const [ports, setPorts] = useState({ fe: '3000', be: '5000' }), [health, setHealth] = useState(null);
  const [dark, setDark] = useState(() => localStorage.getItem('dbm_theme') ? localStorage.getItem('dbm_theme') === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => { document.documentElement.classList.toggle('dark', dark); localStorage.setItem('dbm_theme', dark ? 'dark' : 'light'); }, [dark]);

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
  const title = TITLES[page];

  const item = (k, l, ic, sub) => <button key={k} title={l} aria-current={page === k ? 'page' : undefined} onClick={() => go(k)} className={'w-full flex items-center gap-2.5 px-3 mb-1 rounded-[5px] border ' + (sub && !col ? 'h-[38px] text-[14px] ' : 'h-[42px] text-[15px] ') + (page === k ? 'bg-primary-soft text-primary border-primary-line dark:bg-primary/15 dark:text-blue-300 dark:border-primary/30' : 'border-transparent text-slate-900 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800')}><span className={page === k ? '' : 'text-slate-700 dark:text-slate-400'}><I n={ic} s={19} /></span>{!col && <span className="truncate">{l}</span>}</button>;

  const group = (g) => {
    const isOpen = open[g.id], has = groupOf(page) === g.id;
    return <div key={g.id} className="mb-1">
      <button onClick={() => toggle(g.id)} aria-expanded={isOpen} title={g.title} className={'w-full flex items-center gap-2.5 h-[42px] px-3 mb-1 rounded-[5px] text-[15px] font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 ' + (has && !isOpen ? 'text-primary dark:text-blue-300' : 'text-slate-900 dark:text-slate-200')}>
        <span className={has ? 'text-primary dark:text-blue-300' : 'text-slate-700 dark:text-slate-400'}><I n={g.icon} s={19} /></span>
        {!col && <><span className="flex-1 text-left truncate">{g.label} <span className="font-normal text-slate-500 dark:text-slate-400 text-[13px]">· {g.title.split(' ')[0]}</span></span><I n="chevd" s={16} c={'text-slate-400 transition-transform duration-200 ' + (isOpen ? '' : '-rotate-90')} /></>}
      </button>
      {isOpen && <div className={col ? '' : 'ml-[18px] pl-2 border-l border-slate-200 dark:border-slate-800'}>{g.items.map((n) => item(...n, true))}</div>}
    </div>;
  };

  return <div className="h-full lg:p-3">
   <div className="h-full flex overflow-hidden bg-white dark:bg-slate-900 lg:rounded-[10px] lg:shadow-window">
    {mob && <div className="fixed inset-0 bg-slate-900/50 z-30 lg:hidden" onClick={() => setMob(false)} />}
    <aside className={'z-40 fixed lg:static inset-y-0 left-0 flex flex-col bg-white dark:bg-slate-900 border-r border-slate-100 dark:border-slate-800 transition-all ' + (mob ? 'translate-x-0' : '-translate-x-full lg:translate-x-0') + (col ? ' lg:w-[76px] w-60' : ' w-60')}>
      <div className="h-[72px] flex items-center gap-2 pl-5 shrink-0"><div className="w-9 h-9 rounded-full bg-primary text-white grid place-items-center shrink-0"><I n="box" s={20} /></div>{!col && <b className="text-[22px] font-bold tracking-tight">DockerBuild</b>}</div>
      <nav className="flex-1 overflow-y-auto px-3 pt-2">
        {GROUPS.map(group)}
        <div className="h-px bg-slate-200 dark:bg-slate-800 my-3.5 mx-3" />
        {STANDALONE.map((n) => item(...n))}
      </nav>
      <button onClick={() => setCol(!col)} className="hidden lg:flex mx-3 mb-4 h-10 rounded-[5px] bg-slate-100 dark:bg-slate-800 items-center gap-2.5 px-3.5 text-[15px] text-slate-500"><I n="menu" s={18} />{!col && 'Collapse'}</button>
    </aside>
    <div className="flex-1 flex flex-col min-w-0">
      <header className="h-[72px] shrink-0 flex items-center justify-between px-4 sm:px-6 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-3"><button className={ib + ' lg:hidden'} onClick={() => setMob(true)}><I n="menu" s={20} /></button><h1 className="text-[24px] font-normal tracking-tight">{title}</h1></div>
        <div className="flex items-center gap-3">
          <span className="hidden sm:flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 h-7 px-2.5 rounded-full border border-slate-200 dark:border-slate-700"><i className={'w-2 h-2 rounded-full ' + (health ? (ok ? 'bg-emerald-500' : 'bg-red-500') : 'bg-slate-400')} />{health ? (ok ? `Docker ${health.version}` : `Docker: ${health.docker}`) : 'Checking Docker…'}</span>
          <button className={ib} title="Toggle theme" onClick={() => setDark(!dark)}><I n={dark ? 'sun' : 'moon'} s={18} /></button>
          <div className="flex items-center gap-2"><div className="w-8 h-8 rounded-full bg-primary-soft text-primary dark:bg-primary/20 dark:text-blue-300 grid place-items-center text-xs font-semibold">DB</div><div className="hidden sm:block leading-tight"><b className="block font-medium text-[14px]">Admin</b><small className="text-[10.5px] tracking-wide text-slate-400">SELF-HOSTED</small></div></div>
        </div>
      </header>
      <main className="flex-1 overflow-y-auto p-4 sm:p-6 dark:bg-slate-950/40"><div className="max-w-[1400px] mx-auto">
        {page === 'dash' && <Dashboard go={go} />}
        {page === 'create' && <CreateBuild ports={ports} savePorts={savePorts} toast={toast} />}
        {page === 'hist' && <History />}
        {page === 'images' && <Images toast={toast} />}
        {page === 'creds' && <Creds toast={toast} />}
        {page === 'connections' && <Connections toast={toast} conns={conns} setConns={setConns} />}
        {page === 'config' && <Config ports={ports} savePorts={savePorts} health={health} toast={toast} />}
        {page === 'settings' && <Settings dark={dark} setDark={setDark} toast={toast} />}
      </div></main>
    </div>
   </div>
    {msg && <div className="fixed bottom-6 right-6 z-50 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm px-4 py-2.5 rounded-md shadow-lg max-w-sm">{msg}</div>}
  </div>;
}
