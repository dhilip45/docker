import React, { useEffect, useRef, useState } from 'react';
import { api, stream } from './api.js';
import { I, inp, bp, bs, Badge, Section, Field, Term, Progress, PushPanel } from './ui.jsx';

const FOLDERS = { Client: ['client/Dockerfile', 'client'], Server: ['server/Dockerfile', 'server'], Root: ['Dockerfile', '.'], Custom: ['', '.'] };
const AUTH = { ssh: 'SSH key (from the host user)', token: 'Personal access token (HTTPS)', none: 'None (public HTTPS)' };
const KEY = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function PortsForm({ ports, onSave }) {
  const [d, setD] = useState(ports); const [err, setErr] = useState({});
  useEffect(() => setD(ports), [ports.fe, ports.be]); // eslint-disable-line
  const save = async () => {
    const e = {};
    [['fe', 'Frontend'], ['be', 'Backend']].forEach(([k, l]) => { const n = +d[k]; if (!(Number.isInteger(n) && n >= 1 && n <= 65535)) e[k] = `${l} port must be 1–65535.`; });
    if (!e.fe && !e.be && +d.fe === +d.be) e.be = 'Frontend and backend ports must differ.';
    setErr(e); if (Object.keys(e).length) return;
    try { await onSave(d); } catch (x) { setErr({ be: x.message }); }
  };
  return <div>
    <div className="grid sm:grid-cols-2 gap-4">
      <Field label="Frontend port" err={err.fe}><input className={inp} inputMode="numeric" value={d.fe} onChange={(e) => setD({ ...d, fe: e.target.value })} /></Field>
      <Field label="Backend port" err={err.be}><input className={inp} inputMode="numeric" value={d.be} onChange={(e) => setD({ ...d, be: e.target.value })} /></Field>
    </div>
    <div className="flex items-center gap-3 mt-3"><button className={bs} onClick={save}>Save ports</button><span className="text-xs text-slate-500 font-mono">{ports.fe}:{ports.fe} (frontend) · {ports.be}:{ports.be} (backend)</span></div>
  </div>;
}

const progress = (l) => { const m = l.match(/\[[^\]\d]*(\d+)\/(\d+)\]/) || l.match(/Step (\d+)\/(\d+)/); return m ? Math.round((+m[1] / +m[2]) * 95) : null; };

export default function CreateBuild({ ports, savePorts, toast }) {
  const [f, setF] = useState({ url: '', branch: 'main', auth: 'ssh', token: '', folder: 'Client', dockerfile: 'client/Dockerfile', context: 'client', image: '', tag: 'latest', args: '', env: '' });
  const [edited, setEdited] = useState(false), [err, setErr] = useState({}), [conn, setConn] = useState(null), [sel, setSel] = useState('Dockerfile');
  const [files, setFiles] = useState({}), [pv, setPv] = useState(0);
  const [bs_, setBs] = useState({ status: 'Idle', p: 0, logs: [] }), [built, setBuilt] = useState(null);
  const es = useRef(); useEffect(() => () => es.current && es.current.close(), []);
  const set = (k, v) => setF((o) => ({ ...o, [k]: v }));

  useEffect(() => { api('/config').then((c) => setF((o) => ({ ...o, branch: c.defaultBranch || o.branch, tag: c.defaultTag || o.tag }))).catch(() => {}); }, []);

  const envKeys = f.env.split('\n').map((s) => s.split('=')[0].trim()).filter(Boolean);
  useEffect(() => {
    if (!f.image || !f.tag) return;
    const t = setTimeout(() => api('/preview/files', { method: 'POST', body: { image: f.image, tag: f.tag, folder: f.folder, envKeys } }).then(setFiles).catch(() => {}), 400);
    return () => clearTimeout(t);
  }, [f.image, f.tag, f.folder, f.env, ports.fe, ports.be, pv]); // eslint-disable-line

  const pick = (fo) => { setF((o) => ({ ...o, folder: fo, dockerfile: FOLDERS[fo][0], context: FOLDERS[fo][1] })); setEdited(false); };
  const suggestImage = () => { if (!f.image && f.url) { const m = f.url.match(/([^/:]+?)(\.git)?$/); if (m) set('image', m[1].toLowerCase().replace(/[^a-z0-9._-]/g, '-') + (f.folder === 'Root' ? '' : '-' + f.folder.toLowerCase())); } };

  const validate = () => {
    const e = {};
    if (!/^(git@[\w.-]+:[\w./-]+|https:\/\/[\w.-]+\/[\w./-]+)$/.test(f.url)) e.url = 'Enter a valid SSH (git@host:org/repo.git) or HTTPS Git URL.';
    if (!/^[\w][\w./-]{0,100}$/.test(f.branch)) e.branch = 'Enter a valid branch name.';
    if (f.auth === 'token' && !f.token) e.token = 'Token is required for this method.';
    if (f.auth === 'ssh' && f.url.startsWith('https://')) e.url = 'SSH key auth needs a git@ URL. Choose HTTPS auth for https:// URLs.';
    if (!f.dockerfile.trim()) e.dockerfile = 'Dockerfile path is required.';
    if (!/^[a-z0-9]+([._-][a-z0-9]+)*(\/[a-z0-9]+([._-][a-z0-9]+)*)*$/.test(f.image)) e.image = 'Use lowercase letters, numbers, . _ - only.';
    if (!/^[\w][\w.-]{0,127}$/.test(f.tag)) e.tag = 'Enter a valid tag.';
    if (f.args.split('\n').map((s) => s.trim()).filter(Boolean).some((a) => !/^[A-Za-z_]\w*=/.test(a))) e.args = 'Use KEY=value, one per line.';
    if (envKeys.some((k) => !KEY.test(k))) e.env = 'Environment keys may use letters, numbers and _ only.';
    setErr(e); return !Object.keys(e).length;
  };

  const testConn = async () => {
    setConn({ s: 'testing' });
    try { const r = await api('/git/test', { method: 'POST', body: { url: f.url, branch: f.branch, token: f.auth === 'token' ? f.token : undefined } }); setConn({ s: r.ok ? 'ok' : 'bad', m: r.message }); }
    catch (e) { setConn({ s: 'bad', m: e.message }); }
  };

  const build = async () => {
    if (!validate()) { toast('Fix the highlighted fields before building.'); return; }
    setBs({ status: 'Running', p: 3, logs: [] }); setBuilt(null);
    try {
      const r = await api('/builds', { method: 'POST', body: { url: f.url, branch: f.branch, folder: f.folder, dockerfile: f.dockerfile, context: f.context, image: f.image, tag: f.tag, buildArgs: f.args.split('\n').map((s) => s.trim()).filter(Boolean), envKeys, token: f.auth === 'token' ? f.token : undefined } });
      const target = { image: f.image, tag: f.tag, id: r.id };
      es.current = stream(`/builds/${r.id}/logs`,
        (l) => setBs((s) => { const p = progress(l); return { ...s, p: p == null ? s.p : Math.max(s.p, p), logs: [...s.logs, l] }; }),
        (st) => { setBs((s) => ({ ...s, status: st, p: st === 'Success' ? 100 : s.p })); if (st === 'Success') setBuilt(target); });
    } catch (e) { setBs({ status: 'Failed', p: 0, logs: ['ERROR: ' + e.message] }); toast(e.message); }
  };

  const tree = [['app-src/', 'folder'], ['Dockerfile', 'file'], ['.env.example', 'file'], ['docker-compose.yaml', 'file']];
  const preview = sel === 'app-src/' ? `Cloned source is placed in a temporary workspace\nduring the build (${f.context}) and removed afterwards.` : (files[sel] ?? 'Enter an image name and tag to generate the preview.');

  return <div className="space-y-4">
    <div className="grid xl:grid-cols-5 gap-4 items-start">
      <div className="xl:col-span-3 space-y-4">
        <Section title="Git repository" desc="Where the source code lives">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2"><Field label="Git repository URL" err={err.url}><input className={inp} placeholder="git@github.com:agnoshin-it/AgnoCon-Admin.git" value={f.url} onChange={(e) => set('url', e.target.value)} onBlur={suggestImage} /></Field></div>
            <Field label="Branch" err={err.branch}><input className={inp} value={f.branch} onChange={(e) => set('branch', e.target.value)} /></Field>
            <Field label="Authentication method"><select className={inp} value={f.auth} onChange={(e) => set('auth', e.target.value)}>{Object.entries(AUTH).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            {f.auth === 'token' && <div className="sm:col-span-2"><Field label="Access token" err={err.token} hint="Kept in memory for this build only. Never saved."><input type="password" autoComplete="off" className={inp} value={f.token} onChange={(e) => set('token', e.target.value)} /></Field></div>}
          </div>
          <div className="flex items-center gap-3 mt-4 flex-wrap">
            <button className={bs} disabled={!f.url || conn?.s === 'testing'} onClick={testConn}><I n="plug" />Test connection</button>
            {conn?.s === 'testing' && <span className="text-xs text-slate-500">Testing…</span>}
            {conn?.s === 'ok' && <span className="text-xs text-emerald-600">{conn.m}</span>}
            {conn?.s === 'bad' && <span className="text-xs text-red-600 break-all">{conn.m || 'Could not reach repository'}</span>}
          </div>
        </Section>

        <Section title="Source configuration" desc="Pick the folder to build. The Dockerfile path is suggested for you.">
          <div className="flex flex-wrap gap-2 mb-4">{Object.keys(FOLDERS).map((o) => <button key={o} onClick={() => pick(o)} className={'h-9 px-4 rounded-md text-sm border ' + (f.folder === o ? 'bg-[#1b3a6b] dark:bg-blue-700 text-white border-transparent' : 'border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800')}>{o}</button>)}</div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Dockerfile path" err={err.dockerfile} hint={edited ? 'Edited manually' : 'Suggested from folder'}><input className={inp} value={f.dockerfile} placeholder="path/to/Dockerfile" onChange={(e) => { set('dockerfile', e.target.value); setEdited(true); }} /></Field>
            <Field label="Build context" hint="Relative to the repository root"><input className={inp} value={f.context} onChange={(e) => set('context', e.target.value)} /></Field>
          </div>
        </Section>

        <Section title="Docker image" desc="Name, tag and build-time settings">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Image name" err={err.image}><input className={inp} value={f.image} onChange={(e) => set('image', e.target.value)} /></Field>
            <Field label="Image tag" err={err.tag}><input className={inp} value={f.tag} onChange={(e) => set('tag', e.target.value)} /></Field>
            <Field label="Build arguments (KEY=value per line)" err={err.args} hint="Visible in image history. Do not put secrets here."><textarea rows="3" className={inp + ' h-auto py-2 font-mono text-xs'} value={f.args} onChange={(e) => set('args', e.target.value)} /></Field>
            <Field label="Environment keys (one per line)" err={err.env} hint="Only key names are used. Values are never stored or shown."><textarea rows="3" className={inp + ' h-auto py-2 font-mono text-xs'} placeholder={'DB_HOST\nJWT_SECRET'} value={f.env} onChange={(e) => set('env', e.target.value)} /></Field>
          </div>
        </Section>

        <Section title="Application ports" desc="One place to set both ports. Used in the compose file.">
          <PortsForm ports={ports} onSave={async (d) => { await savePorts(d); setPv((v) => v + 1); }} />
        </Section>
      </div>

      <div className="xl:col-span-2 space-y-4 xl:sticky xl:top-0">
        <Section title="Generated files" desc="Preview only. Secret values are never included.">
          <div className="grid grid-cols-5 gap-3">
            <div className="col-span-2 space-y-0.5">{tree.map(([n, t]) => <button key={n} onClick={() => setSel(n)} className={'w-full flex items-center gap-2 px-2 py-1.5 rounded text-sm text-left ' + (sel === n ? 'bg-slate-100 dark:bg-slate-800 font-medium' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60')}><I n={t} s={14} /><span className="truncate">{n}</span></button>)}</div>
            <pre className="col-span-3 bg-[#0a1526] text-slate-300 rounded-md p-3 text-xs font-mono overflow-auto h-48 whitespace-pre">{preview}</pre>
          </div>
          {sel === 'Dockerfile' && <p className="text-xs text-slate-500 mt-2">Used only if the repository has no Dockerfile at the chosen path.</p>}
        </Section>

        <Section title="Build image" desc="Required. Building never pushes." right={<Badge s={bs_.status} />}>
          <button className={bp + ' mb-3'} disabled={bs_.status === 'Running'} onClick={build}><I n="play" s={14} />Build image</button>
          <Progress v={bs_.status === 'Running' && bs_.p <= 3 ? null : bs_.p} s={bs_.status} />
          <div className="text-xs text-slate-500 my-2">{bs_.status === 'Idle' ? 'Ready' : `${bs_.p}%`}</div>
          <Term lines={bs_.logs} />
          {bs_.status === 'Success' && <p className="text-sm text-emerald-600 mt-3">Image {built?.image}:{built?.tag} built. It has not been pushed.</p>}
          {bs_.status === 'Failed' && <p className="text-sm text-red-600 mt-3">Build failed. Check the log above and try again.</p>}
        </Section>

        <Section title="Push image" desc="Optional. Runs only when you click Push.">
          <PushPanel image={built?.image || f.image} tag={built?.tag || f.tag} enabled={!!built} toast={toast} />
        </Section>
      </div>
    </div>
  </div>;
}
