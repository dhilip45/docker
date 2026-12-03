import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, API_BASE, fmtDate, fmtDur, getToken, stream, useApi } from './api.js';
import {
  Badge, card, ConfirmDialog, Empty, ErrBox, Field, I, ib, inp, LogModal, Modal,
  Progress, Section, Select, Spinner, Switch, ta, Table, Td, Term, bp, bs, bgh,
} from './ui.jsx';
import {
  DockerImageSection, GeneratedFilesSection, GitRepoSection, PreCommandSection,
  SourceConfigSection, useBuildForm, validateBuildFields,
} from './CreateBuild.jsx';

const BUILD_TYPES = ['Frontend', 'Backend', 'Full Stack'];
const short = (u) => String(u || '').replace(/^(https:\/\/|git@)[^/:]+[/:]/, '').replace(/\.git$/, '');

const STAGE_ICON = {
  Pending: <span className="inline-block size-2.5 rounded-full bg-muted-foreground/40" aria-hidden="true" />,
  Running: <Spinner s={16} />,
  Success: <I n="ok" s={17} c="text-healthy" />,
  Failed: <I n="fail" s={17} c="text-critical" />,
  Skipped: <I n="skip" s={15} c="text-muted-foreground" />,
};

const fmtMs = (ms) => {
  if (ms == null) return '—';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
};

function PipelineForm({ initial, ports, toast, onSaved, onCancel }) {
  const isEdit = Boolean(initial?.id);
  const [name, setName] = useState(initial?.name || '');
  const [description, setDescription] = useState(initial?.description || '');
  const [buildType, setBuildType] = useState(initial?.buildType || 'Full Stack');
  const [testsEnabled, setTestsEnabled] = useState(Boolean(initial?.testsEnabled));
  const [testCommand, setTestCommand] = useState(initial?.testCommand || '');
  const [testTimeout, setTestTimeout] = useState(initial?.testTimeout ? String(initial.testTimeout) : '');
  const [testConfig, setTestConfig] = useState(initial?.testConfig || '');
  const [saving, setSaving] = useState(false);

  const { f, set, edited, setEdited, err, setErr, repo, sel, setSel, files, imgAuto, pick, inspect, addPre, envKeys, preCommands } = useBuildForm({ initial, ports });

  const validate = () => {
    const { e } = validateBuildFields(f, { requireToken: !isEdit || !initial?.hasToken });
    if (!name.trim()) e.name = 'Pipeline name is required.';
    else if (name.trim().length > 120) e.name = 'Pipeline name must be 120 characters or fewer.';
    if (testTimeout.trim()) {
      const n = Number(testTimeout);
      if (!Number.isInteger(n) || n < 5 || n > 3600) e.testTimeout = 'Test timeout must be 5–3600 seconds.';
    }
    if (testCommand.includes('\n')) e.testCommand = 'Test command must be a single line.';
    setErr(e);
    return !Object.keys(e).length;
  };

  const save = async (ev) => {
    ev?.preventDefault();
    if (!validate()) {
      toast.warning('Fix the highlighted fields before saving the pipeline.', { title: 'Check the form' });
      return;
    }
    setSaving(true);
    try {
      const body = {
        name: name.trim(),
        description: description.trim(),
        buildType,
        url: f.url,
        branch: f.branch,
        authType: f.auth,
        token: f.auth === 'token' && f.token ? f.token : undefined,
        folder: f.folder,
        dockerfile: f.dockerfile,
        context: f.context,
        image: f.image,
        tag: f.tag,
        buildArgs: f.args.split('\n').map((s) => s.trim()).filter(Boolean),
        envKeys,
        preCommands,
        testsEnabled,
        testCommand: testCommand.trim(),
        testTimeout: testTimeout.trim() ? Number(testTimeout) : null,
        testConfig: testConfig.trim(),
      };
      const saved = await api(isEdit ? `/pipelines/${initial.id}` : '/pipelines', {
        method: isEdit ? 'PUT' : 'POST',
        body,
      });
      toast.success(`Pipeline "${saved.name}" saved. Click Create Pipeline in the table when ready to run.`, {
        title: isEdit ? 'Pipeline updated' : 'Pipeline saved',
      });
      onSaved(saved);
    } catch (e) {
      toast.error(e.message, { title: 'Could not save pipeline' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" className={bs} onClick={onCancel}>
          <I n="back" s={15} /> Back to Pipelines
        </button>
        <div className="flex items-center gap-2">
          <button type="button" className={bs} onClick={onCancel} disabled={saving}>Cancel</button>
          <button type="submit" className={bp} disabled={saving}>
            {saving ? <Spinner s={15} /> : <I n="check" s={15} />}
            {isEdit ? 'Update Pipeline' : 'Save Pipeline'}
          </button>
        </div>
      </div>

      <div className="grid xl:grid-cols-5 gap-4 items-start">
        <div className="xl:col-span-3 space-y-4">
          <Section icon="pipeline" title="Pipeline information" desc="Identify your pipeline and choose what type of application it builds.">
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Pipeline Name" err={err.name}>
                <input className={inp} placeholder="e.g. Web Frontend CI" value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <Field label="Build Type">
                <Select value={buildType} options={BUILD_TYPES} onChange={setBuildType} label="Build Type" />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Description (optional)">
                  <textarea rows="2" className={ta} placeholder="Optional notes about what this pipeline builds and tests" value={description} onChange={(e) => setDescription(e.target.value)} />
                </Field>
              </div>
            </div>
          </Section>

          <GitRepoSection
            f={f} set={set} err={err} repo={repo} imgAuto={imgAuto} inspect={inspect}
            tokenHint={isEdit && initial?.hasToken ? 'Token already saved (leave blank to keep, or enter a new one to replace).' : 'Optional for private HTTPS repos; encrypted at rest on the server.'}
          />

          <SourceConfigSection
            f={f} set={set} edited={edited} setEdited={setEdited} err={err} repo={repo} pick={pick}
            showFolderPresets
          />

          <DockerImageSection f={f} set={set} err={err} imgAuto={imgAuto} />

          <PreCommandSection f={f} set={set} err={err} repo={repo} addPre={addPre} />

          <Section
            icon="test"
            title="Optional test configuration"
            desc="Test cases are optional. You can save and run a pipeline without configuring tests."
            right={
              <div className="flex items-center gap-2.5 text-xs font-medium">
                <span className="text-muted-foreground">{testsEnabled ? 'Enabled' : 'Disabled'}</span>
                <Switch checked={testsEnabled} onChange={setTestsEnabled} label="Enable Test Cases" />
              </div>
            }
          >
            {!testsEnabled ? (
              <p className="text-sm text-muted-foreground">
                Test Execution will be marked as <span className="font-medium text-foreground">Skipped</span> during pipeline runs. Toggle <span className="font-medium text-foreground">Enable Test Cases</span> above if you want to run a test suite.
              </p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-4 animate-fade-in">
                <Field label="Test command (optional)" err={err.testCommand} hint="Runs inside the cloned repository after the image is built.">
                  <input className={inp + ' font-mono text-xs'} placeholder="npm test" value={testCommand} onChange={(e) => setTestCommand(e.target.value)} />
                </Field>
                <Field label="Test timeout in seconds (optional)" err={err.testTimeout} hint="Defaults to 300s if left blank.">
                  <input className={inp} inputMode="numeric" placeholder="300" value={testTimeout} onChange={(e) => setTestTimeout(e.target.value)} />
                </Field>
                <div className="sm:col-span-2">
                  <Field label="Test configuration (optional)" hint='Optional working directory or notes, e.g. cwd: client or {"cwd":"server"}'>
                    <textarea rows="2" className={ta + ' font-mono text-xs'} placeholder='cwd: .' value={testConfig} onChange={(e) => setTestConfig(e.target.value)} />
                  </Field>
                </div>
              </div>
            )}
          </Section>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button type="button" className={bs} onClick={onCancel} disabled={saving}>Cancel</button>
            <button type="submit" className={bp} disabled={saving}>
              {saving ? <Spinner s={15} /> : <I n="check" s={15} />}
              {isEdit ? 'Update Pipeline' : 'Save Pipeline'}
            </button>
          </div>
        </div>

        <div className="xl:col-span-2 space-y-4 xl:sticky xl:top-0">
          <GeneratedFilesSection f={f} sel={sel} setSel={setSel} files={files} />

          <Section icon="info" title="Pipeline summary" desc="Saving stores the configuration without starting execution.">
            <dl className="grid grid-cols-3 gap-y-2.5 text-sm">
              <dt className="text-muted-foreground">Name</dt>
              <dd className="col-span-2 font-medium truncate">{name.trim() || '—'}</dd>
              <dt className="text-muted-foreground">Build Type</dt>
              <dd className="col-span-2">{buildType}</dd>
              <dt className="text-muted-foreground">Repository</dt>
              <dd className="col-span-2 font-mono text-xs truncate" title={f.url}>{f.url ? short(f.url) : '—'}</dd>
              <dt className="text-muted-foreground">Branch</dt>
              <dd className="col-span-2 font-mono text-xs">{f.branch || '—'}</dd>
              <dt className="text-muted-foreground">Folder</dt>
              <dd className="col-span-2">{f.folder} <span className="font-mono text-xs text-muted-foreground">({f.context || '.'})</span></dd>
              <dt className="text-muted-foreground">Image</dt>
              <dd className="col-span-2 font-mono text-xs truncate">{f.image ? `${f.image}:${f.tag || 'latest'}` : '—'}</dd>
              <dt className="text-muted-foreground">Test Cases</dt>
              <dd className="col-span-2">
                <Badge s={testsEnabled ? 'Ready' : 'Skipped'} />
                {testsEnabled && testCommand.trim() && <span className="ml-2 font-mono text-xs text-muted-foreground">{testCommand.trim()}</span>}
              </dd>
            </dl>
            <div className="mt-5 flex gap-2">
              <button type="submit" className={bp + ' flex-1'} disabled={saving}>
                {saving ? <Spinner s={15} /> : <I n="check" s={15} />}
                {isEdit ? 'Update Pipeline' : 'Save Pipeline'}
              </button>
              <button type="button" className={bs} onClick={onCancel} disabled={saving}>Cancel</button>
            </div>
          </Section>
        </div>
      </div>
    </form>
  );
}

function PipelineExecutionScreen({ executionId, onBack, onHistory, toast }) {
  const [detail, setDetail] = useState(null);
  const [err, setErr] = useState('');
  const [logs, setLogs] = useState([]);
  const [cancelling, setCancelling] = useState(false);
  const [tick, setTick] = useState(0);
  const esRef = useRef(null);

  const loadDetail = useCallback(async () => {
    try {
      const d = await api(`/executions/${executionId}`, { quiet: true });
      setDetail(d);
      setErr('');
      return d;
    } catch (e) {
      setErr(e.message);
      return null;
    }
  }, [executionId]);

  useEffect(() => {
    let active = true;
    setLogs([]);
    loadDetail();

    const t = getToken();
    const es = new EventSource(`${API_BASE}/executions/${executionId}/logs${t ? `?token=${encodeURIComponent(t)}` : ''}`);
    esRef.current = es;
    es.onmessage = (e) => {
      try {
        const { line } = JSON.parse(e.data);
        if (active && line !== undefined) setLogs((prev) => [...prev, line]);
      } catch { /* ignore malformed chunk */ }
    };
    es.addEventListener('stage', () => {
      if (active) loadDetail();
    });
    es.addEventListener('end', () => {
      es.close();
      if (active) loadDetail();
    });
    es.onerror = () => {
      es.close();
    };

    const poll = setInterval(async () => {
      const d = await loadDetail();
      if (d?.execution?.status && d.execution.status !== 'Running') clearInterval(poll);
    }, 2000);

    return () => {
      active = false;
      es.close();
      clearInterval(poll);
    };
  }, [executionId, loadDetail]);

  const exec = detail?.execution;
  const stages = detail?.stages || [];
  const testResult = detail?.testResult;
  const isRunning = exec?.status === 'Running';

  useEffect(() => {
    if (!isRunning) return undefined;
    const t = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [isRunning]);

  const elapsedSec = useMemo(() => {
    if (!exec) return null;
    if (exec.duration_s != null && !isRunning) return exec.duration_s;
    if (!exec.started_at) return null;
    return Math.max(0, Math.round((Date.now() - new Date(exec.started_at).getTime()) / 1000));
  }, [exec, isRunning, tick]); // eslint-disable-line

  const cancel = async () => {
    setCancelling(true);
    try {
      await api(`/executions/${executionId}/cancel`, { method: 'POST' });
      toast.info('Cancellation requested…', { title: `Execution #${executionId}` });
      loadDetail();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setCancelling(false);
    }
  };

  const pct = exec?.status === 'Success' ? 100 : (exec?.progress ?? 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={bs} onClick={onBack}><I n="back" s={15} /> Back to Pipelines</button>
          <button type="button" className={bgh} onClick={onHistory}><I n="hist" s={15} /> Execution History</button>
        </div>
        {isRunning && (
          <button type="button" className="inline-flex h-9 items-center gap-2 rounded-lg border border-critical/30 bg-critical/10 px-3.5 text-sm font-medium text-critical hover:bg-critical/15 disabled:opacity-50" onClick={cancel} disabled={cancelling}>
            {cancelling ? <Spinner s={14} /> : <I n="stop" s={14} />} Cancel Execution
          </button>
        )}
      </div>

      <ErrBox err={err} />

      {/* Pipeline Header */}
      <Section
        icon="pipeline"
        title={exec ? `${exec.pipeline_name} · Execution #${exec.id}` : `Execution #${executionId}`}
        desc={exec ? `${exec.image}:${exec.tag}` : 'Loading pipeline execution details…'}
        right={exec && <Badge s={exec.status} />}
      >
        {!exec ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner s={16} /> Loading execution status…</div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-sm">
              <div>
                <div className="text-xs text-muted-foreground">Repository</div>
                <div className="mt-0.5 font-mono text-xs truncate" title={exec.url}>{short(exec.repo || exec.url)}</div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Branch</div>
                <div className="mt-0.5 font-mono text-xs">{exec.branch}</div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Build Type</div>
                <div className="mt-0.5 font-medium">{exec.build_type}</div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Execution ID</div>
                <div className="mt-0.5 font-mono text-xs">#{exec.id}</div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Started At</div>
                <div className="mt-0.5 text-xs">{fmtDate(exec.started_at)}</div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Duration</div>
                <div className="mt-0.5 font-mono text-xs">{fmtDur(elapsedSec)}</div>
              </div>
            </div>

            {/* Animated Progress Bar */}
            <div className="rounded-lg border bg-surface/60 p-3.5">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 font-medium">
                  {isRunning && <Spinner s={14} />}
                  {isRunning
                    ? `Running stage: ${stages.find((s) => s.status === 'Running')?.stage_name || 'Initializing…'}`
                    : exec.status === 'Success'
                      ? 'All pipeline stages completed successfully'
                      : exec.status === 'Cancelled'
                        ? 'Pipeline execution was cancelled'
                        : exec.error_message || 'Pipeline execution failed'}
                </span>
                <span className="font-mono font-semibold">{pct}%</span>
              </div>
              <div className="relative h-2.5 overflow-hidden rounded-full bg-muted">
                <div
                  className={
                    'h-full rounded-full transition-all duration-500 ease-out ' +
                    (exec.status === 'Failed' ? 'bg-critical' : exec.status === 'Success' ? 'bg-healthy' : exec.status === 'Cancelled' ? 'bg-warning' : 'bg-primary')
                  }
                  style={{ width: `${Math.max(isRunning ? Math.max(pct, 6) : pct, 0)}%` }}
                />
                {isRunning && (
                  <div className="pointer-events-none absolute inset-y-0 left-0 w-1/3 animate-indeterminate bg-gradient-to-r from-transparent via-white/30 to-transparent" />
                )}
              </div>
            </div>
          </div>
        )}
      </Section>

      <div className="grid xl:grid-cols-5 gap-4 items-start">
        {/* Stage-by-stage checklist */}
        <div className="xl:col-span-2 space-y-4">
          <Section icon="activity" title="Pipeline stages" desc="Real-time status as each stage executes.">
            <ol className="divide-y">
              {stages.map((st) => (
                <li key={st.stage_key} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                  <span className="mt-0.5 grid size-6 shrink-0 place-items-center">
                    {STAGE_ICON[st.status] || STAGE_ICON.Pending}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={'text-sm font-medium ' + (st.status === 'Pending' || st.status === 'Skipped' ? 'text-muted-foreground' : '')}>
                        {st.stage_order}. {st.stage_name}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        {st.duration_ms != null && <span className="font-mono text-[11px] text-muted-foreground">{fmtMs(st.duration_ms)}</span>}
                        <Badge s={st.status} />
                      </div>
                    </div>
                    {st.message && (
                      <p className={'mt-1 text-xs break-words ' + (st.status === 'Failed' ? 'text-critical' : 'text-muted-foreground')}>
                        {st.message}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </Section>

          {/* Optional Test Execution Results */}
          <Section icon="test" title="Test execution summary" right={testResult && <Badge s={testResult.status} />}>
            {!testResult || !testResult.enabled ? (
              <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
                <I n="skip" s={16} />
                <span>Test cases are not enabled for this pipeline. The Test Execution stage was skipped.</span>
              </div>
            ) : (
              <div className="space-y-3">
                {testResult.test_command && (
                  <div className="rounded-md bg-muted px-2.5 py-1.5 font-mono text-xs break-all">$ {testResult.test_command}</div>
                )}
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg border bg-surface/60 p-2.5">
                    <div className="text-[11px] text-muted-foreground">Total Tests</div>
                    <div className="mt-0.5 text-lg font-semibold font-mono">{testResult.total_tests ?? '—'}</div>
                  </div>
                  <div className="rounded-lg border bg-surface/60 p-2.5">
                    <div className="text-[11px] text-muted-foreground">Total Runs</div>
                    <div className="mt-0.5 text-lg font-semibold font-mono">{testResult.total_runs ?? '—'}</div>
                  </div>
                  <div className="rounded-lg border bg-surface/60 p-2.5">
                    <div className="text-[11px] text-muted-foreground">Duration</div>
                    <div className="mt-0.5 text-lg font-semibold font-mono">{fmtMs(testResult.duration_ms)}</div>
                  </div>
                  <div className="rounded-lg border border-healthy/25 bg-healthy/5 p-2.5">
                    <div className="text-[11px] text-healthy">Passed</div>
                    <div className="mt-0.5 text-lg font-semibold font-mono text-healthy">{testResult.passed_tests ?? '—'}</div>
                  </div>
                  <div className="rounded-lg border border-critical/25 bg-critical/5 p-2.5">
                    <div className="text-[11px] text-critical">Failed</div>
                    <div className="mt-0.5 text-lg font-semibold font-mono text-critical">{testResult.failed_tests ?? '—'}</div>
                  </div>
                  <div className="rounded-lg border bg-surface/60 p-2.5">
                    <div className="text-[11px] text-muted-foreground">Skipped</div>
                    <div className="mt-0.5 text-lg font-semibold font-mono">{testResult.skipped_tests ?? '—'}</div>
                  </div>
                </div>
                {testResult.failed_details && (
                  <div className="rounded-lg border border-critical/30 bg-critical/5 p-3">
                    <div className="mb-1 text-xs font-semibold text-critical">Failed stage details</div>
                    <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all font-mono text-[11px] text-critical">{testResult.failed_details}</pre>
                  </div>
                )}
              </div>
            )}
          </Section>
        </div>

        {/* Live Logs */}
        <div className="xl:col-span-3">
          <Section icon="term" title="Execution logs" desc="Live output streamed from Git, Docker build, and optional test execution.">
            <Term lines={logs} h="h-[34rem]" />
          </Section>
        </div>
      </div>
    </div>
  );
}

function ExecutionHistoryView({ initialPipelineId, onViewExecution, onClearFilter }) {
  const [filterPid, setFilterPid] = useState(initialPipelineId ? String(initialPipelineId) : '');
  const [logExec, setLogExec] = useState(null);
  const pipelines = useApi('/pipelines');
  const qs = filterPid ? `?pipelineId=${encodeURIComponent(filterPid)}` : '';
  const hist = useApi(`/executions${qs}`);

  useEffect(() => {
    setFilterPid(initialPipelineId ? String(initialPipelineId) : '');
  }, [initialPipelineId]);

  const reloadRef = useRef(hist.reload);
  reloadRef.current = hist.reload;
  useEffect(() => {
    const t = setInterval(() => reloadRef.current(), 5000);
    return () => clearInterval(t);
  }, []);

  const rows = hist.data || [];
  const pipeOpts = [{ value: '', label: 'All pipelines' }, ...(pipelines.data || []).map((p) => ({ value: String(p.id), label: p.name }))];

  return (
    <div className="space-y-4">
      <ErrBox err={hist.err} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Select
            className="min-w-[14rem]"
            label="Filter by pipeline"
            value={filterPid}
            options={pipeOpts}
            onChange={(v) => { setFilterPid(v); if (!v && onClearFilter) onClearFilter(); }}
          />
        </div>
        <button type="button" className={bs} onClick={hist.reload}>
          <I n="refresh" s={14} /> Refresh
        </button>
      </div>

      <div className={card + ' overflow-hidden'}>
        <Table
          head={['Execution ID', 'Pipeline Name', 'Repository', 'Started At', 'Duration', 'Total Tests', 'Passed', 'Failed', 'Status', 'Actions']}
          loading={hist.loading}
          stickyLast
          empty={!hist.loading && !rows.length && (
            <Empty icon="hist" title="No pipeline executions yet">
              Click Create Pipeline on a saved pipeline to run it and record execution history.
            </Empty>
          )}
        >
          {rows.map((e) => (
            <tr key={e.id}>
              <Td c="font-mono text-xs">#{e.id}</Td>
              <Td c="font-medium">{e.pipeline_name}</Td>
              <Td><span title={e.url}>{short(e.repo || e.url)}</span></Td>
              <Td c="text-muted-foreground">{fmtDate(e.started_at)}</Td>
              <Td c="font-mono text-xs">{fmtDur(e.duration_s)}</Td>
              <Td c="font-mono text-xs">{e.tests_enabled ? (e.total_tests ?? '—') : <span className="text-muted-foreground">Skipped</span>}</Td>
              <Td c="font-mono text-xs text-healthy">{e.tests_enabled ? (e.passed_tests ?? '—') : '—'}</Td>
              <Td c="font-mono text-xs text-critical">{e.tests_enabled ? (e.failed_tests ?? '—') : '—'}</Td>
              <Td><Badge s={e.status} /></Td>
              <Td>
                <div className="flex items-center gap-1">
                  <button type="button" className={ib} title="View Details" onClick={() => onViewExecution(e.id)}><I n="eye" /></button>
                  <button type="button" className={ib} title="View Logs" onClick={() => setLogExec(e)}><I n="term" /></button>
                </div>
              </Td>
            </tr>
          ))}
        </Table>
      </div>

      {logExec && (
        <LogModal
          id={logExec.id}
          streamPath={`/executions/${logExec.id}/logs`}
          title={`Execution #${logExec.id} · ${logExec.pipeline_name}`}
          onClose={() => setLogExec(null)}
        />
      )}
    </div>
  );
}

export default function Pipelines({ ports, toast }) {
  const [tab, setTab] = useState('pipelines'); // 'pipelines' | 'history'
  const [view, setView] = useState('list'); // 'list' | 'form' | 'execution'
  const [editing, setEditing] = useState(null);
  const [viewingPipe, setViewingPipe] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [execId, setExecId] = useState(null);
  const [historyFilterPid, setHistoryFilterPid] = useState(null);
  const [startingId, setStartingId] = useState(null);

  const list = useApi('/pipelines');
  const listReloadRef = useRef(list.reload);
  listReloadRef.current = list.reload;

  useEffect(() => {
    const t = setInterval(() => listReloadRef.current(), 5000);
    return () => clearInterval(t);
  }, []);

  const rows = list.data || [];

  const runPipeline = async (p) => {
    if (p.status === 'Running' || startingId === p.id) return;
    setStartingId(p.id);
    try {
      const r = await api(`/pipelines/${p.id}/run`, { method: 'POST', body: {} });
      toast.success(`Execution #${r.executionId} started for "${p.name}".`, { title: 'Pipeline started' });
      list.reload();
      setExecId(r.executionId);
      setView('execution');
    } catch (e) {
      toast.error(e.message, { title: 'Could not start pipeline' });
      list.reload();
    } finally {
      setStartingId(null);
    }
  };

  const removePipeline = async () => {
    try {
      await api(`/pipelines/${deleting.id}`, { method: 'DELETE' });
      toast.success(`Pipeline "${deleting.name}" was deleted.`, { title: 'Pipeline deleted' });
      setDeleting(null);
      list.reload();
    } catch (e) {
      toast.error(e.message, { title: 'Could not delete pipeline' });
    }
  };

  if (view === 'form') {
    return (
      <PipelineForm
        initial={editing}
        ports={ports}
        toast={toast}
        onSaved={() => { setEditing(null); setView('list'); setTab('pipelines'); list.reload(); }}
        onCancel={() => { setEditing(null); setView('list'); }}
      />
    );
  }

  if (view === 'execution' && execId) {
    return (
      <PipelineExecutionScreen
        executionId={execId}
        toast={toast}
        onBack={() => { setView('list'); setTab('pipelines'); list.reload(); }}
        onHistory={() => { setView('list'); setTab('history'); }}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border bg-card p-1 shadow-card" role="tablist" aria-label="CI Pipeline Views">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'pipelines'}
            onClick={() => setTab('pipelines')}
            className={'inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors ' + (tab === 'pipelines' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}
          >
            <I n="pipeline" s={15} /> Pipelines
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'history'}
            onClick={() => { setHistoryFilterPid(null); setTab('history'); }}
            className={'inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors ' + (tab === 'history' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}
          >
            <I n="hist" s={15} /> Execution History
          </button>
        </div>

        <button type="button" className={bp} aria-label="+ Add Pipeline" onClick={() => { setEditing(null); setView('form'); }}>
          <I n="plus" s={16} /> Add Pipeline
        </button>
      </div>

      {tab === 'history' ? (
        <ExecutionHistoryView
          initialPipelineId={historyFilterPid}
          onClearFilter={() => setHistoryFilterPid(null)}
          onViewExecution={(id) => { setExecId(id); setView('execution'); }}
        />
      ) : (
        <>
          <ErrBox err={list.err} />
          <div className={card + ' overflow-hidden'}>
            <Table
              head={['Pipeline Name', 'Repository', 'Branch', 'Build Type', 'Created Date', 'Last Execution', 'Status', 'Actions']}
              loading={list.loading}
              stickyLast
              empty={!list.loading && !rows.length && (
                <Empty icon="pipeline" title="No CI pipelines saved yet">
                  Create your first CI pipeline to automate Git clone, branch checkout, Docker image build, and optional tests.
                </Empty>
              )}
            >
              {rows.map((p) => {
                const isRunning = p.status === 'Running' || startingId === p.id;
                return (
                  <tr key={p.id}>
                    <Td>
                      <div className="font-medium text-foreground">{p.name}</div>
                      {p.description && <div className="max-w-[16rem] truncate text-xs text-muted-foreground">{p.description}</div>}
                    </Td>
                    <Td><span title={p.url}>{short(p.repo || p.url)}</span></Td>
                    <Td c="font-mono text-xs">{p.branch}</Td>
                    <Td>{p.buildType}</Td>
                    <Td c="text-muted-foreground">{fmtDate(p.createdAt)}</Td>
                    <Td c="text-muted-foreground">
                      {p.lastExecutionId ? (
                        <button
                          type="button"
                          className="text-left text-xs text-primary hover:underline"
                          onClick={() => { setExecId(p.lastExecutionId); setView('execution'); }}
                        >
                          #{p.lastExecutionId} · {fmtDate(p.lastExecutedAt)}
                        </button>
                      ) : 'Never'}
                    </Td>
                    <Td><Badge s={p.status} /></Td>
                    <Td>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-primary/25 bg-primary/10 px-2.5 text-xs font-medium text-primary transition-colors hover:bg-primary/15 disabled:pointer-events-none disabled:opacity-50 dark:text-accent-foreground"
                          disabled={isRunning}
                          title={isRunning ? 'Pipeline is currently running' : 'Run this pipeline'}
                          onClick={() => runPipeline(p)}
                        >
                          {isRunning ? <Spinner s={13} /> : <I n="play" s={13} />}
                          {isRunning ? 'Running…' : 'Create Pipeline'}
                        </button>
                        <button type="button" className={ib} title="View" onClick={() => setViewingPipe(p)}><I n="eye" /></button>
                        <button type="button" className={ib} title="Edit" disabled={isRunning} onClick={() => { setEditing(p); setView('form'); }}><I n="edit" /></button>
                        <button type="button" className={ib} title="Delete" disabled={isRunning} onClick={() => setDeleting(p)}><I n="trash" /></button>
                      </div>
                    </Td>
                  </tr>
                );
              })}
            </Table>
          </div>
        </>
      )}

      {viewingPipe && (
        <Modal title={`Pipeline · ${viewingPipe.name}`} onClose={() => setViewingPipe(null)}>
          <div className="space-y-4 text-sm">
            {viewingPipe.description && <p className="text-muted-foreground">{viewingPipe.description}</p>}
            <dl className="grid grid-cols-3 gap-y-2.5">
              <dt className="text-muted-foreground">Build Type</dt><dd className="col-span-2">{viewingPipe.buildType}</dd>
              <dt className="text-muted-foreground">Status</dt><dd className="col-span-2"><Badge s={viewingPipe.status} /></dd>
              <dt className="text-muted-foreground">Repository</dt><dd className="col-span-2 font-mono text-xs break-all">{viewingPipe.url}</dd>
              <dt className="text-muted-foreground">Branch</dt><dd className="col-span-2 font-mono text-xs">{viewingPipe.branch}</dd>
              <dt className="text-muted-foreground">Folder</dt><dd className="col-span-2">{viewingPipe.folder} (<code className="font-mono text-xs">{viewingPipe.context}</code>)</dd>
              <dt className="text-muted-foreground">Dockerfile</dt><dd className="col-span-2 font-mono text-xs">{viewingPipe.dockerfile}</dd>
              <dt className="text-muted-foreground">Docker Image</dt><dd className="col-span-2 font-mono text-xs">{viewingPipe.image}:{viewingPipe.tag}</dd>
              <dt className="text-muted-foreground">Test Cases</dt>
              <dd className="col-span-2">
                {viewingPipe.testsEnabled ? (
                  <span className="font-mono text-xs">{viewingPipe.testCommand || 'Enabled (no command set)'}</span>
                ) : (
                  <span className="text-muted-foreground">Disabled (Skipped)</span>
                )}
              </dd>
            </dl>
            <div className="flex flex-wrap justify-end gap-2 border-t pt-3">
              {viewingPipe.lastExecutionId && (
                <button type="button" className={bs} onClick={() => { const id = viewingPipe.lastExecutionId; setViewingPipe(null); setExecId(id); setView('execution'); }}>
                  <I n="activity" s={14} /> View Last Execution
                </button>
              )}
              <button type="button" className={bs} onClick={() => { const pid = viewingPipe.id; setViewingPipe(null); setHistoryFilterPid(pid); setTab('history'); }}>
                <I n="hist" s={14} /> Execution History
              </button>
              <button
                type="button"
                className={bp}
                disabled={viewingPipe.status === 'Running'}
                onClick={() => { const p = viewingPipe; setViewingPipe(null); runPipeline(p); }}
              >
                <I n="play" s={14} /> Create Pipeline
              </button>
            </div>
          </div>
        </Modal>
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete pipeline"
          danger
          confirmLabel="Delete"
          onConfirm={removePipeline}
          onCancel={() => setDeleting(null)}
        >
          Delete pipeline <b>{deleting.name}</b>? Saved execution history will remain available.
        </ConfirmDialog>
      )}
    </div>
  );
}
