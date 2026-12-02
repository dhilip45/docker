import React, { useRef, useState } from 'react';
import { I, inp, bp, bs, ib, Badge, Td, Table, Section, Field } from './ui.jsx';

const AUTH = { ssh: 'SSH Key', password: 'Username / Password' };
const blank = { name: '', user: '', secret: '', pass: '', file: null };
const MAX_KEY = 64 * 1024;

export default function Connections({ toast, conns, setConns }) {
  const [type, setType] = useState('ssh');
  const [f, setF] = useState(blank);
  const [err, setErr] = useState({});
  const [test, setTest] = useState(null);
  const fileRef = useRef();
  const set = (k, v) => { setF((o) => ({ ...o, [k]: v })); setTest(null); };

  const changeType = (t) => { setType(t); setF(blank); setErr({}); setTest(null); if (fileRef.current) fileRef.current.value = ''; };

  // The key is read in the browser only to check its format. Its content is not displayed or stored here.
  const pickFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setTest(null);
    if (file.size > MAX_KEY) { setErr((o) => ({ ...o, file: 'File is too large for a private key (max 64 KB).' })); set('file', null); return; }
    const text = await file.text();
    if (/BEGIN (PUBLIC KEY|CERTIFICATE)|^ssh-(rsa|ed25519)|^ecdsa-/m.test(text)) { setErr((o) => ({ ...o, file: 'This looks like a public key. Upload the private key.' })); set('file', null); return; }
    if (!/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(text)) { setErr((o) => ({ ...o, file: 'Not a recognised private key (expected a -----BEGIN … PRIVATE KEY----- file).' })); set('file', null); return; }
    setErr((o) => ({ ...o, file: undefined }));
    set('file', { name: file.name, size: file.size, encrypted: /ENCRYPTED/.test(text) });
  };

  const validate = () => {
    const e = {};
    if (!f.name.trim()) e.name = 'Connection name is required.';
    else if (conns.some((c) => c.name.toLowerCase() === f.name.trim().toLowerCase())) e.name = 'A connection with this name already exists.';
    if (!f.user.trim()) e.user = 'Username is required.';
    else if (!/^[\w.@-]+$/.test(f.user.trim())) e.user = 'Use letters, numbers and . _ @ - only.';
    if (type === 'ssh') {
      if (!f.file) e.file = err.file || 'Upload a private key file.';
      else if (f.file.encrypted && !f.pass) e.pass = 'This key is encrypted. Enter its passphrase.';
    } else if (!f.secret) e.secret = 'Password or access token is required.';
    setErr(e); return !Object.keys(e).length;
  };

  const runTest = () => {
    if (!validate()) return;
    setTest({ s: 'testing' });
    setTimeout(() => setTest({ s: 'ok' }), 800);
  };
  const save = () => {
    if (!validate()) return;
    setConns((l) => [...l, { id: Date.now(), name: f.name.trim(), type, user: f.user.trim(), detail: type === 'ssh' ? f.file.name : 'Password / token', status: test?.s === 'ok' ? 'Tested' : 'Saved' }]);
    setF(blank); setTest(null); if (fileRef.current) fileRef.current.value = '';
    toast('Connection saved (simulated, not stored on a server).');
  };

  return <div className="space-y-5">
    <div className="rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs px-3 py-2">
      Interface preview: Test and Save are simulated for now. No host is contacted, and nothing (including key files and passwords) is sent to or stored on the server.
    </div>

    <Section title="New connection" desc="Credentials used by Continuous Deployment" icon="server">
      <div className="grid sm:grid-cols-2 gap-4 max-w-3xl">
        <div className="sm:col-span-2"><Field label="Authentication Type">
          <select className={inp} value={type} onChange={(e) => changeType(e.target.value)}>
            {Object.entries(AUTH).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></Field></div>

        <Field label="Connection Name" err={err.name}><input className={inp} placeholder="e.g. production-server" value={f.name} onChange={(e) => set('name', e.target.value)} /></Field>
        <Field label="Username" err={err.user}><input className={inp} placeholder="e.g. deploy" autoComplete="off" value={f.user} onChange={(e) => set('user', e.target.value)} /></Field>

        {type === 'ssh' && <>
          <div className="sm:col-span-2"><Field label="SSH Private Key" err={err.file} hint="Accepts .pem or any private key file. It is checked in your browser and not displayed.">
            <div className="flex items-center gap-3 flex-wrap">
              <input ref={fileRef} type="file" accept=".pem,.key,.ppk,*" className="hidden" id="keyfile" onChange={pickFile} />
              <button type="button" className={bs} onClick={() => fileRef.current.click()}><I n="up" s={16} />Choose key file</button>
              {f.file ? <span className="inline-flex items-center gap-2 text-sm text-foreground/80"><I n="lock" s={15} />{f.file.name} <span className="text-xs text-muted-foreground">({(f.file.size / 1024).toFixed(1)} KB{f.file.encrypted ? ', encrypted' : ''})</span>
                <button type="button" className={ib} title="Remove file" onClick={() => { set('file', null); fileRef.current.value = ''; }}><I n="x" s={14} /></button></span> : <span className="text-sm text-muted-foreground">No file selected</span>}
            </div></Field></div>
          <div className="sm:col-span-2"><Field label="Passphrase (optional)" err={err.pass} hint="Only needed if the private key is protected."><input type="password" autoComplete="new-password" className={inp} value={f.pass} onChange={(e) => set('pass', e.target.value)} /></Field></div>
        </>}

        {type === 'password' && <div className="sm:col-span-2"><Field label="Password / Access Token" err={err.secret}><input type="password" autoComplete="new-password" className={inp} value={f.secret} onChange={(e) => set('secret', e.target.value)} /></Field></div>}
      </div>

      <div className="flex items-center gap-3 mt-6 flex-wrap">
        <button className={bs} onClick={runTest} disabled={test?.s === 'testing'}><I n="plug" s={16} />Test Connection</button>
        <button className={bp} onClick={save}>Save Connection</button>
        {test?.s === 'testing' && <span className="text-xs text-muted-foreground">Testing…</span>}
        {test?.s === 'ok' && <span className="text-xs text-healthy">Fields look valid (simulated test, no host contacted)</span>}
      </div>
    </Section>

    <Section title="Saved connections" icon="key">
      <div className="-m-5"><Table head={['Name', 'Authentication', 'Username', 'Credential', 'Status', 'Actions']} empty={!conns.length && 'No connections yet. Add one above.'}>
        {conns.map((c) => <tr key={c.id}><Td>{c.name}</Td><Td>{AUTH[c.type]}</Td><Td>{c.user}</Td><Td c="font-mono text-xs">{c.detail}</Td><Td><Badge s={c.status === 'Tested' ? 'Success' : 'Default'} /></Td>
          <Td><button className={ib} title="Delete" onClick={() => window.confirm(`Delete ${c.name}?`) && setConns((l) => l.filter((x) => x.id !== c.id))}><I n="trash" /></button></Td></tr>)}
      </Table></div>
    </Section>
  </div>;
}
