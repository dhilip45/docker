import React, { useEffect, useState } from 'react';
import { api, useLoad, useApi, fmtDate, fmtDur, getToken, setToken } from './api.js';
import { I, card, inp, bp, bs, bgh, ib, TYPES, Badge, Td, Table, Section, Field, ErrBox, Modal, ConfirmDialog, LogModal, PushPanel, Select, DatePicker, Switch, SkelStat, SkelList, SkelForm, Spinner } from './ui.jsx';
import { PortsForm } from './buildForm.jsx';

// https://github.com/org/repo.git -> org/repo (full URL stays in the tooltip)
const short = (u) => String(u).replace(/^(https:\/\/|git@)[^/:]+[/:]/, '').replace(/\.git$/, '');

const usePoll = (reload, ms = 5000) => useEffect(() => { const t = setInterval(reload, ms); return () => clearInterval(t); }, []); // eslint-disable-line
const BuildRows = ({ rows, onLog, extra }) => rows.map((b) => (
  <tr key={b.id}>
    <Td c="font-mono text-xs">#{b.id}</Td><Td><span title={b.repo}>{short(b.repo)}</span></Td><Td>{b.branch}</Td>
    {extra && <><Td c="font-mono text-xs">{b.dockerfile}</Td></>}
    <Td>{b.image}</Td><Td c="font-mono text-xs">{b.tag}</Td>
    {extra && <Td>{fmtDur(b.duration_s)}</Td>}
    <Td><Badge s={b.status} /></Td><Td c="text-muted-foreground">{fmtDate(b.created_at)}</Td>
    <Td><button className={ib} title="Open logs" onClick={() => onLog(b)}><I n="term" /></button></Td>
  </tr>
));

export function Dashboard({ go }) {
  const [q, setQ] = useState(''); const [log, setLog] = useState(null);
  const d = useApi('/dashboard'); const im = useLoad(() => api('/images').catch(() => []), [], 'dash:/images');
  const bl = useApi('/builds?q=' + encodeURIComponent(q));
  usePoll(() => { d.reload(); bl.reload(); });
  const s = d.data || {}; const n = (k) => Number(s[k] || 0);
  const pct = (x) => (n('total') ? Math.round((x / n('total')) * 100) : 0);
  const stats = [['Total Builds', n('total'), null, 'all time'], ['Successful Builds', n('success'), ['up', pct(n('success')) + '%'], 'of all builds'], ['Failed Builds', n('failed'), ['down', pct(n('failed')) + '%'], 'of all builds'], ['Docker Images', im.data ? im.data.length : '–', null, 'on this host']];
  return <div className="space-y-5">
    <ErrBox err={d.err} />
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">{d.loading ? [0, 1, 2, 3].map((i) => <SkelStat key={i} />) : stats.map(([l, v, pill, note]) => <div key={l} className={card + ' p-3 min-h-[90px]'}><div className="text-sm text-muted-foreground">{l}</div><div className="flex items-center justify-between mt-1.5"><span className="text-[26px] leading-none">{v}</span><span className="flex items-center gap-1.5 text-xs text-foreground/80">{pill && <span className={'text-[11.5px] px-1.5 py-0.5 rounded-[3px] font-medium ' + (pill[0] === 'up' ? 'bg-green-50 text-green-600 dark:bg-green-950/40 dark:text-green-400' : 'bg-red-50 text-critical dark:bg-red-950/40 dark:text-red-400')}>{pill[1]}</span>}{note}</span></div></div>)}</div>
    <div className="flex items-center justify-between gap-3 flex-wrap mt-2 pb-5 border-b border-border dark:border-border">
      <div className="flex items-center gap-3"><div className="w-10 h-10 rounded-lg border border-border dark:border-input grid place-items-center text-foreground/80 shadow-sm"><I n="box" s={19} /></div><div><h2 className="text-[19px] leading-tight">Builds</h2><p className="text-[12.5px] text-foreground/80">Track and start your image builds</p></div></div>
      <div className="flex gap-3"><button className={bgh} onClick={() => go('hist')}><I n="hist" s={16} />Build history</button><button className={bp} onClick={() => go('pipelines/create')}><I n="plus" s={16} />New build</button></div>
    </div>
    <div className="grid lg:grid-cols-3 gap-4">
      <Section icon="dash" title="Build status overview">
        {d.loading ? <SkelList rows={3} /> : <><div className="flex h-3 rounded overflow-hidden mb-4 bg-muted"><div className="bg-healthy" style={{ flex: n('success') }} /><div className="bg-critical" style={{ flex: n('failed') }} /><div className="bg-primary" style={{ flex: n('running') }} /></div>
        {[['Success', n('success'), 'bg-healthy'], ['Failed', n('failed'), 'bg-critical'], ['Running', n('running'), 'bg-primary']].map(([l, v, c]) => <div key={l} className="flex items-center justify-between text-sm py-1"><span className="flex items-center gap-2"><i className={'w-2 h-2 rounded-full ' + c} />{l}</span><b>{v}</b></div>)}</>}
      </Section>
      <Section icon="branch" title="Recent repositories">{d.loading ? <SkelList rows={3} /> : (s.repos || []).length ? s.repos.map((r) => <div key={r.repo} className="flex items-center justify-between py-1.5 text-sm"><span className="truncate">{r.repo}</span><button className={ib} onClick={() => go('pipelines/create')}><I n="play" s={14} /></button></div>) : <p className="text-sm text-muted-foreground">No builds yet.</p>}</Section>
      <Section icon="hist" title="Recent build activity">{d.loading ? <SkelList rows={3} /> : (s.recent || []).length ? s.recent.slice(0, 5).map((b) => <div key={b.id} className="flex items-center justify-between py-1.5 text-sm gap-2"><span className="truncate">{b.image}:{b.tag}</span><Badge s={b.status} /></div>) : <p className="text-sm text-muted-foreground">Nothing to show yet.</p>}</Section>
    </div>
    <Section icon="box" title="Recent builds" right={<div className="relative"><span className="absolute left-2.5 top-2.5 text-muted-foreground"><I n="search" s={14} /></span><input className={inp + ' pl-8 max-w-[14rem]'} placeholder="Search builds" value={q} onChange={(e) => setQ(e.target.value)} /></div>}>
      <div className="-m-5"><Table head={['Build', 'Repository', 'Branch', 'Image Name', 'Tag', 'Build Status', 'Created Date', 'Actions']} loading={bl.loading} rows={4} empty={bl.data && !bl.data.length && 'No builds yet. Start one from Create Pipeline.'}>
        {(bl.data || []).slice(0, 10).map((b) => <tr key={b.id}><Td c="font-mono text-xs">#{b.id}</Td><Td><span title={b.repo}>{short(b.repo)}</span></Td><Td>{b.branch}</Td><Td>{b.image}</Td><Td c="font-mono text-xs">{b.tag}</Td><Td><Badge s={b.status} /></Td><Td c="text-muted-foreground">{fmtDate(b.created_at)}</Td><Td><button className={ib} onClick={() => setLog(b)}><I n="eye" /></button></Td></tr>)}
      </Table></div>
    </Section>
    {log && <LogModal id={log.id} title={`Build #${log.id} · ${log.image}:${log.tag}`} onClose={() => setLog(null)} />}
  </div>;
}

export function History() {
  const [st, setSt] = useState(''), [repo, setRepo] = useState(''), [d, setD] = useState(''), [q, setQ] = useState(''), [log, setLog] = useState(null);
  const qs = new URLSearchParams(Object.entries({ status: st, repo, date: d, q }).filter(([, v]) => v)).toString();
  const r = useApi('/builds?' + qs); usePoll(r.reload);
  return <div className="space-y-4">
    <ErrBox err={r.err} />
    <div className={card + ' p-4 flex flex-wrap gap-3'}>
      <input className={inp + ' max-w-[12rem]'} placeholder="Search ID or image" value={q} onChange={(e) => setQ(e.target.value)} />
      <Select className="min-w-[9.5rem]" label="Filter by status" value={st} onChange={setSt} options={[{ value: '', label: 'All statuses' }, 'Success', 'Failed', 'Running']} />
      <input className={inp + ' max-w-[15rem]'} placeholder="Repository (org/name)" value={repo} onChange={(e) => setRepo(e.target.value)} />
      <DatePicker className="w-44" value={d} onChange={setD} />
    </div>
    <div className={card + ' overflow-hidden'}><Table head={['Build ID', 'Repository', 'Branch', 'Dockerfile', 'Image Name', 'Tag', 'Duration', 'Status', 'Date', 'Actions']} loading={r.loading} empty={r.data && !r.data.length && 'No builds match these filters.'}><BuildRows rows={r.data || []} onLog={setLog} extra /></Table></div>
    {log && <LogModal id={log.id} title={`Build #${log.id} · ${log.image}:${log.tag}`} onClose={() => setLog(null)} />}
  </div>;
}

export function Images({ toast }) {
  const r = useApi('/images'); const [q, setQ] = useState(''), [det, setDet] = useState(null), [pushing, setPushing] = useState(null), [del, setDel] = useState(null);
  const rows = (r.data || []).filter((i) => (i.repository + i.tag).includes(q));
  const remove = async () => {
    try { await api('/images/' + del.id.replace('sha256:', ''), { method: 'DELETE' }); toast.success(`${del.repository}:${del.tag} was removed from this host.`, { title: 'Image removed' }); r.reload(); }
    catch (e) { toast.error(e.message, { title: 'Could not remove image' }); }
    setDel(null);
  };
  return <div className="space-y-4">
    <ErrBox err={r.err} />
    <input className={inp + ' max-w-[16rem]'} placeholder="Search images" value={q} onChange={(e) => setQ(e.target.value)} />
    <div className={card + ' overflow-hidden'}><Table head={['Image Name', 'Tag', 'Image ID', 'Size', 'Created', 'Actions']} loading={r.loading} empty={r.data && !rows.length && 'No local images found.'}>
      {rows.map((i) => <tr key={i.id + i.tag + i.repository}><Td>{i.repository}</Td><Td c="font-mono text-xs">{i.tag}</Td><Td c="font-mono text-xs">{i.id}</Td><Td>{i.size}</Td><Td c="text-muted-foreground">{i.created}</Td>
        <Td><button className={ib} title="View details" onClick={() => setDet(i)}><I n="eye" /></button><button className={ib} title="Push image" onClick={() => setPushing(i)}><I n="up" /></button><button className={ib} title="Remove image" onClick={() => setDel(i)}><I n="trash" /></button></Td></tr>)}
    </Table></div>
    {det && <Modal title={`${det.repository}:${det.tag}`} onClose={() => setDet(null)}><dl className="grid grid-cols-3 gap-y-2 text-sm">{[['Image ID', det.id], ['Size', det.size], ['Created', det.created]].map(([k, v]) => <React.Fragment key={k}><dt className="text-muted-foreground">{k}</dt><dd className="col-span-2 font-mono text-xs">{v}</dd></React.Fragment>)}</dl></Modal>}
    {del && <ConfirmDialog title="Remove image" danger confirmLabel="Remove" onConfirm={remove} onCancel={() => setDel(null)}>Remove <b>{del.repository}:{del.tag}</b> from this host? Containers using it will keep running, but the image must be rebuilt or pulled to use it again.</ConfirmDialog>}
    {pushing && <Modal title={`Push ${pushing.repository}:${pushing.tag}`} onClose={() => setPushing(null)}><PushPanel image={pushing.repository} tag={pushing.tag} toast={toast} /></Modal>}
  </div>;
}

export function Creds({ toast }) {
  const r = useApi('/credentials'); const [ed, setEd] = useState(null), [e, setE] = useState({}), [del, setDel] = useState(null), [saving, setSaving] = useState(false);
  const blank = { id: 0, name: '', type: TYPES[0], url: 'docker.io', username: '', secret: '' }; const s = (k, v) => setEd((o) => ({ ...o, [k]: v }));
  const save = async () => {
    const er = {}; if (!ed.name.trim()) er.name = 'Required'; if (!ed.url.trim()) er.url = 'Required'; if (!ed.username.trim()) er.username = 'Required'; if (!ed.id && !ed.secret) er.secret = 'Required';
    setE(er); if (Object.keys(er).length) return;
    setSaving(true);
    try { await api(ed.id ? '/credentials/' + ed.id : '/credentials', { method: ed.id ? 'PUT' : 'POST', body: { name: ed.name, type: ed.type, url: ed.url, username: ed.username, secret: ed.secret || undefined } }); toast.success(`"${ed.name}" is saved. The secret is encrypted on the server.`, { title: 'Credential saved' }); setEd(null); r.reload(); }
    catch (x) { setE({ form: x.message }); toast.error(x.message, { title: 'Could not save credential' }); }
    finally { setSaving(false); }
  };
  const act = (fn, msg) => async () => { try { const x = await fn(); toast.success(msg || x?.message || 'Done'); r.reload(); } catch (x) { toast.error(x.message); } };
  const test = async (c) => {
    const id = toast.loading(`Signing in to ${c.url}`, { title: `Testing ${c.name}` });
    try { const x = await api(`/credentials/${c.id}/test`, { method: 'POST' }); x.ok ? toast.update(id, `Logged in to ${c.url} as ${c.username}.`, 'success', { title: 'Login succeeded' }) : toast.update(id, x.message || 'The registry rejected these credentials.', 'error', { title: 'Login failed' }); }
    catch (x) { toast.update(id, x.message, 'error', { title: 'Test failed' }); }
  };
  return <div className="space-y-4">
    <ErrBox err={r.err} />
    <div className="flex justify-end"><button className={bp} onClick={() => { setE({}); setEd(blank); }}><I n="plus" s={14} />Add credentials</button></div>
    {ed && <Section title={ed.id ? 'Edit credential' : 'Add credential'} desc="Secrets are encrypted on the server and never shown again.">
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Credential name" err={e.name}><input className={inp} value={ed.name} onChange={(x) => s('name', x.target.value)} /></Field>
        <Field label="Registry type"><Select value={ed.type} options={TYPES} onChange={(v) => s('type', v)} /></Field>
        <Field label="Registry URL" err={e.url}><input className={inp} value={ed.url} onChange={(x) => s('url', x.target.value)} /></Field>
        <Field label="Username" err={e.username}><input className={inp} value={ed.username} onChange={(x) => s('username', x.target.value)} /></Field>
        <Field label="Access token / password" err={e.secret} hint={ed.id ? 'Leave blank to keep the existing secret.' : ''}><input type="password" autoComplete="new-password" className={inp} value={ed.secret} onChange={(x) => s('secret', x.target.value)} /></Field>
      </div>
      {e.form && <p className="text-sm text-critical mt-3">{e.form}</p>}
      <div className="flex gap-2 mt-4"><button className={bp} onClick={save} disabled={saving}>{saving && <Spinner />}Save credential</button><button className={bs} onClick={() => setEd(null)}>Cancel</button></div>
    </Section>}
    <div className={card + ' overflow-hidden'}><Table head={['Name', 'Registry type', 'Registry URL', 'Username', 'Secret', 'Default', 'Actions']} loading={r.loading} empty={r.data && !r.data.length && 'No credentials yet. Add one to enable pushing.'}>
      {(r.data || []).map((c) => <tr key={c.id}><Td>{c.name}</Td><Td>{c.type}</Td><Td c="font-mono text-xs">{c.url}</Td><Td>{c.username}</Td><Td c="font-mono">{c.secret}</Td>
        <Td>{c.isDefault ? <Badge s="Default" /> : <button className="text-xs text-primary hover:underline" onClick={act(() => api(`/credentials/${c.id}/default`, { method: 'PUT' }), 'Default updated.')}>Set default</button>}</Td>
        <Td><button className={ib} title="Test connection" onClick={() => test(c)}><I n="plug" /></button>
          <button className={ib} title="Edit" onClick={() => { setE({}); setEd({ ...c, secret: '' }); }}><I n="edit" /></button>
          <button className={ib} title="Delete" onClick={() => setDel(c)}><I n="trash" /></button></Td></tr>)}
    </Table></div>
    {del && <ConfirmDialog title="Delete credential" danger confirmLabel="Delete" onConfirm={async () => { await act(() => api('/credentials/' + del.id, { method: 'DELETE' }), `"${del.name}" was deleted.`)(); setDel(null); }} onCancel={() => setDel(null)}>Delete <b>{del.name}</b>? Pushes that use it will no longer work. This cannot be undone.</ConfirmDialog>}
  </div>;
}

export function Config({ ports, savePorts, health, toast }) {
  const c = useApi('/config'); const cr = useApi('/credentials');
  const [f, setF] = useState(null); useEffect(() => { if (c.data) setF(c.data); }, [c.data]);
  const [saving, setSaving] = useState(false);
  const save = async () => { setSaving(true); try { await api('/config', { method: 'PUT', body: { dockerPath: f.dockerPath, workspace: f.workspace, defaultBranch: f.defaultBranch, defaultTag: f.defaultTag } }); toast.success('Docker path, workspace and defaults were updated.', { title: 'Configuration saved' }); } catch (e) { toast.error(e.message, { title: 'Could not save configuration' }); } finally { setSaving(false); } };
  const ok = health?.docker === 'connected';
  return <div className="space-y-4"><ErrBox err={c.err} />{!f && !c.err && <div className="grid items-start gap-4 lg:grid-cols-2">{[0, 1, 2, 3].map((i) => <Section key={i} title="Loading…" icon="sl"><SkelForm fields={2} /></Section>)}</div>}{f && <div className="grid lg:grid-cols-2 gap-4 items-start">
    <Section icon="sl" title="Application ports"><PortsForm ports={ports} onSave={savePorts} /></Section>
    <Section icon="db" title="Storage"><StorageInfo storage={health?.storage} /></Section>
    <Section icon="plug" title="Docker connection"><div className="flex items-center gap-2 text-sm"><i className={'w-2.5 h-2.5 rounded-full ' + (ok ? 'bg-healthy' : 'bg-critical')} />{ok ? `Connected · Docker ${health.version}` : `Not connected (${health?.docker || 'unknown'})`}</div><p className="text-xs text-muted-foreground mt-2">Check the Docker path below and that the backend user can run docker.</p></Section>
    <Section icon="folder" title="Paths"><div className="space-y-4"><Field label="Docker executable path"><input className={inp} value={f.dockerPath} onChange={(e) => setF({ ...f, dockerPath: e.target.value })} /></Field><Field label="Workspace directory"><input className={inp} value={f.workspace} onChange={(e) => setF({ ...f, workspace: e.target.value })} /></Field></div></Section>
    <Section icon="gear" title="Defaults"><div className="space-y-4">
      <div className="grid grid-cols-2 gap-4"><Field label="Default branch"><input className={inp} value={f.defaultBranch} onChange={(e) => setF({ ...f, defaultBranch: e.target.value })} /></Field><Field label="Default tag"><input className={inp} value={f.defaultTag} onChange={(e) => setF({ ...f, defaultTag: e.target.value })} /></Field></div>
      <Field label="Default registry"><Select value={String((cr.data || []).find((x) => x.isDefault)?.id || '')} placeholder="No credentials saved" options={(cr.data || []).map((x) => ({ value: String(x.id), label: x.name }))}
        onChange={async (v) => { try { await api(`/credentials/${v}/default`, { method: 'PUT' }); toast.success('Default registry updated.'); cr.reload(); } catch (x) { toast.error(x.message); } }} /></Field>
      <button className={bp} onClick={save} disabled={saving}>{saving && <Spinner />}Save configuration</button></div></Section>
  </div>}</div>;
}

const StorageInfo = ({ storage }) => !storage ? <SkelList rows={2} /> : <div className="space-y-2.5 text-sm">
  <div className="flex items-center gap-2"><i className={'size-2.5 rounded-full ' + (storage.mysql ? (storage.ready ? 'bg-healthy' : 'animate-pulse bg-warning') : 'bg-warning')} />
    {storage.mysql ? (storage.ready ? 'MySQL is enabled and ready. All data is saved in the database.' : 'MySQL is enabled and starting…') : 'MySQL is disabled. Data is kept in server memory for this session.'}</div>
  {!storage.mysql && <p className="text-xs text-muted-foreground">Builds, credentials and connections are lost when the server restarts. Use this for quick trials.</p>}
  <p className="text-xs text-muted-foreground">Change it with <code className="font-mono">ENABLE_MYSQL=true|false</code> in <code className="font-mono">.env</code>, then run <code className="font-mono">bash run.sh</code>.</p>
</div>;

export function Settings({ dark, setDark, toast, health }) {
  const [t, setT] = useState(getToken());
  return <div className="grid lg:grid-cols-2 gap-4 items-start">
    <Section icon="sun" title="Appearance"><div className="flex items-center justify-between text-sm"><span>Dark theme</span><Switch checked={dark} onChange={setDark} label="Dark theme" /></div></Section>
    <Section icon="db" title="Storage" desc="Where builds, credentials and connections are saved."><StorageInfo storage={health?.storage} /></Section>
    <Section icon="key" title="API access" desc="Needed only if API_TOKEN is set in the backend .env. Stored in this browser."><div className="space-y-3"><Field label="API token"><input type="password" autoComplete="off" className={inp} value={t} onChange={(e) => setT(e.target.value)} /></Field><button className={bp} onClick={() => { setToken(t.trim()); toast.success('Reloading with the new token…', { title: 'API token saved' }); setTimeout(() => location.reload(), 700); }}>Save token</button></div></Section>
  </div>;
}
