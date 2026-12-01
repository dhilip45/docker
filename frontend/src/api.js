import { useEffect, useState } from 'react';

const BASE = import.meta.env.VITE_API_URL || '';
export const getToken = () => localStorage.getItem('dbm_token') || '';
export const setToken = (t) => (t ? localStorage.setItem('dbm_token', t) : localStorage.removeItem('dbm_token'));

export async function api(path, { method = 'GET', body } = {}) {
  const t = getToken();
  let res;
  try {
    res = await fetch(`${BASE}/api${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('Cannot reach the backend');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

// Live logs via Server-Sent Events. Returns the EventSource so callers can close it.
export function stream(path, onLine, onEnd) {
  const t = getToken();
  const es = new EventSource(`${BASE}/api${path}${t ? `?token=${encodeURIComponent(t)}` : ''}`);
  let ended = false;
  es.onmessage = (e) => onLine(JSON.parse(e.data).line);
  es.addEventListener('end', (e) => { ended = true; es.close(); onEnd(JSON.parse(e.data).status); });
  es.onerror = () => { es.close(); if (!ended) onEnd('Failed'); };
  return es;
}

export function useLoad(fn, deps = []) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    fn().then((x) => live && (setData(x), setErr(''))).catch((x) => live && setErr(x.message));
    return () => { live = false; };
  }, [...deps, n]); // eslint-disable-line
  return { data, err, reload: () => setN((x) => x + 1) };
}

export const fmtDate = (s) => (s ? new Date(s).toLocaleString() : '—');
export const fmtDur = (s) => (s == null ? '—' : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`);
