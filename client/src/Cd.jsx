import React from 'react';
import { api, useLoad, fmtDate } from './api.js';
import { I, bp, bs, Badge, Td, Table, Section, Empty, ErrBox, Skel } from './ui.jsx';

// Deployments are not implemented yet; these pages are ready for it and show real data only
// (the `deployments` table exists, nothing writes to it yet). No fake rows.

export function Deployments({ go }) {
  const { data, err } = useLoad(() => api('/cd/summary'));
  const c = data?.connections;
  return <div className="space-y-5">
    <ErrBox err={err} />
    <Section title="Deploy an image" desc="Pick an image and a connected server, then roll it out." icon="rocket">
      <Empty icon="rocket" title="Deployments are not available yet">
        Saving and testing server connections works today. Running a deployment on a server will be added next, and it will use the connections you save here.
      </Empty>
      <div className="flex flex-wrap items-center justify-center gap-3 pb-4">
        {!data ? <Skel c="h-9 w-48" /> : <>
          <span className="text-sm text-muted-foreground">{c.connected} of {c.total} saved server{c.total === 1 ? '' : 's'} currently reachable</span>
          <button className={c.total ? bs : bp} onClick={() => go('connections')}><I n="server" />{c.total ? 'Manage connections' : 'Add a connection'}</button>
        </>}
      </div>
    </Section>
  </div>;
}

export function DeploymentHistory({ go }) {
  const { data, err } = useLoad(() => api('/cd/summary'));
  const rows = data?.recent || [];
  return <div className="space-y-5">
    <ErrBox err={err} />
    <Section title="Deployment history" icon="hist">
      <div className="-m-5">
        {!data ? <div className="space-y-3 p-5"><Skel c="h-5" /><Skel c="h-5" /><Skel c="h-5" /></div> : !rows.length
          ? <Empty icon="hist" title="No deployments yet">Deployments will appear here with their status and logs once deploying is available.</Empty>
          : <Table head={['ID', 'Image', 'Status', 'Started']}>{rows.map((d) => <tr key={d.id}><Td c="font-mono text-xs">#{d.id}</Td><Td c="font-mono text-xs">{d.image_ref}</Td><Td><Badge s={d.status} /></Td><Td c="text-muted-foreground">{fmtDate(d.created_at)}</Td></tr>)}</Table>}
      </div>
    </Section>
  </div>;
}
