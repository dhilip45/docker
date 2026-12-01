import React, { useEffect, useState } from 'react';
import { api } from './api.js';
import { I, ib } from './ui.jsx';
import CreateBuild from './CreateBuild.jsx';
import { Dashboard, History, Images, Creds, Config, Settings } from './pages.jsx';

const NAV = [['dash', 'Dashboard', 'dash'], ['create', 'Create Build', 'plus'], ['hist', 'Build History', 'hist'], ['images', 'Docker Images', 'box'], ['creds', 'Registry Credentials', 'key'], ['config', 'Configuration', 'sl'], ['settings', 'Settings', 'gear']];

export default function App() {
  const [page, setPage] = useState('create'), [col, setCol] = useState(false), [mob, setMob] = useState(false), [msg, setMsg] = useState('');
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

  const go = (p) => { setPage(p); setMob(false); };
  const ok = health?.docker === 'connected';
  const title = NAV.find((n) => n[0] === page)[1];

  return <div className="h-full flex overflow-hidden">
    {mob && <div className="fixed inset-0 bg-slate-900/50 z-30 lg:hidden" onClick={() => setMob(false)} />}
    <aside className={'z-40 fixed lg:static inset-y-0 left-0 flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 transition-all ' + (mob ? 'translate-x-0' : '-translate-x-full lg:translate-x-0') + (col ? ' lg:w-16 w-60' : ' w-60')}>
      <div className="h-14 flex items-center gap-2.5 px-4 border-b border-slate-200 dark:border-slate-800 shrink-0"><div className="w-8 h-8 rounded-md bg-[#1b3a6b] dark:bg-blue-700 text-white flex items-center justify-center"><I n="box" s={18} /></div>{!col && <span className="font-semibold">DockerBuild</span>}</div>
      <nav className="flex-1 overflow-y-auto p-2 space-y-1">{NAV.map(([k, l, ic]) => <button key={k} title={l} onClick={() => go(k)} className={'w-full flex items-center gap-3 px-3 h-10 rounded-md text-sm ' + (page === k ? 'bg-[#e8eef8] text-[#1b3a6b] dark:bg-blue-950 dark:text-blue-300 font-medium' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800')}><I n={ic} s={18} />{!col && <span className="truncate">{l}</span>}</button>)}</nav>
      <div className="p-2 border-t border-slate-200 dark:border-slate-800 hidden lg:block"><button onClick={() => setCol(!col)} className="w-full flex items-center gap-3 px-3 h-9 rounded-md text-sm text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><I n="menu" s={18} />{!col && 'Collapse'}</button></div>
    </aside>
    <div className="flex-1 flex flex-col min-w-0">
      <header className="h-14 shrink-0 flex items-center justify-between px-4 sm:px-6 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3"><button className={ib + ' lg:hidden'} onClick={() => setMob(true)}><I n="menu" s={20} /></button><h1 className="text-lg font-semibold">{title}</h1></div>
        <div className="flex items-center gap-3">
          <span className="hidden sm:flex items-center gap-2 text-xs text-slate-500"><i className={'w-2 h-2 rounded-full ' + (health ? (ok ? 'bg-emerald-500' : 'bg-red-500') : 'bg-slate-400')} />{health ? (ok ? `Docker ${health.version}` : `Docker: ${health.docker}`) : 'Checking Docker…'}</span>
          <button className={ib} title="Toggle theme" onClick={() => setDark(!dark)}><I n={dark ? 'sun' : 'moon'} s={18} /></button>
          <div className="w-8 h-8 rounded-full bg-[#e8eef8] text-[#1b3a6b] dark:bg-blue-950 dark:text-blue-300 flex items-center justify-center text-xs font-semibold">DB</div>
        </div>
      </header>
      <main className="flex-1 overflow-y-auto p-4 sm:p-6"><div className="max-w-[1400px] mx-auto">
        {page === 'dash' && <Dashboard go={go} />}
        {page === 'create' && <CreateBuild ports={ports} savePorts={savePorts} toast={toast} />}
        {page === 'hist' && <History />}
        {page === 'images' && <Images toast={toast} />}
        {page === 'creds' && <Creds toast={toast} />}
        {page === 'config' && <Config ports={ports} savePorts={savePorts} health={health} toast={toast} />}
        {page === 'settings' && <Settings dark={dark} setDark={setDark} toast={toast} />}
      </div></main>
    </div>
    {msg && <div className="fixed bottom-6 right-6 z-50 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm px-4 py-2.5 rounded-md shadow-lg max-w-sm">{msg}</div>}
  </div>;
}
