import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RotateCw, Workflow, X } from "lucide-react";
import { Button, EmptyState, Notice, Panel, TextInput } from "../../lib/ui";
import { shortcut } from "../../lib/platform";
import {
  CANCELABLE,
  RETRYABLE,
  TERMINAL,
  countBy,
  filterRows,
  fmtDur,
  nextSort,
  pipelineDuration,
  pipelineEnd,
  pool,
  projectPath,
  projectUrl,
  activityFromEvents,
  inGroup,
  CONCURRENCY,
  REQUEST_BUDGET,
  BudgetError,
  GQL_PROJECTS,
  PIPELINES_GQL,
  gqlState,
  pipelineRowsFromGql,
  projectGid,
  type ApiEvent,
  refUrl,
  sinceIso,
  sortRows,
  type Cache,
  type Client,
  type GitLabSettings,
  type PipelineRow,
} from "./logic";
import { Ext, ProjectCell, StatusBadge, StatusChips, Table, fmtT, saveCache, type Column } from "./parts";

type Prefs = GitLabSettings["pipelines"];

interface ApiPipeline {
  id: number;
  project_id: number;
  status: string;
  ref: string;
  sha: string;
  web_url: string;
  created_at: string;
  updated_at?: string;
  started_at?: string | null;
  finished_at?: string | null;
  duration?: number | null;
}

export function Pipelines({
  client,
  conn,
  prefs,
  onPrefs,
  runToken,
  onBusy,
  cache,
}: {
  client: Client;
  /** Connection plus this tab's own time window. */
  conn: Pick<GitLabSettings, "user" | "group"> & { days: number };
  prefs: Prefs;
  onPrefs: (p: Partial<Prefs>) => void;
  runToken: number;
  onBusy: (busy: boolean, summary: string) => void;
  cache: Cache;
}) {
  const [rows, setRows] = useState<PipelineRow[]>(() => cache.pipelineRows?.rows ?? []);
  const [msg, setMsg] = useState(() =>
    cache.pipelineRows ? `Cached at ${new Date(cache.pipelineRows.at).toLocaleTimeString()}` : "Press Load to fetch your pipelines.",
  );
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);
  const [acting, setActing] = useState<number | null>(null);
  const [, tick] = useState(0);
  const busy = useRef(false);
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);

  // Running pipelines' durations keep counting.
  useEffect(() => {
    if (!rows.some((r) => r.status === "running")) return;
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [rows]);

  const userId = useCallback(async () => {
    if (cache.uid && cache.uid.name === conn.user) return cache.uid.id;
    const u = await client.api<{ id: number }[]>("/users", { username: conn.user });
    if (!u[0]) throw new Error(`GitLab has no user "${conn.user}". Check the username.`);
    cache.uid = { name: conn.user, id: u[0].id };
    return u[0].id;
  }, [cache, client, conn.user]);

  /**
   * Commit titles and timings aren't in the list API. Titles come from push events or the cache; timings of a
   * finished pipeline are cached for good. Only what's still missing is asked for, newest pipelines first.
   */
  const enrich = useCallback(
    async (list: PipelineRow[], base: string) => {
      let done = 0;
      const ordered = [...list].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
      await pool(ordered, CONCURRENCY, async (r) => {
        const ck = `${r.project_id}:${r.sha}`;
        const pk = `${r.project_id}:${r.id}`;
        if (cache.commits[ck] == null && !client.exhausted()) {
          try {
            cache.commits[ck] = (await client.api<{ title?: string }>(`/projects/${r.project_id}/repository/commits/${r.sha}`)).title || "";
          } catch {
            /* keep going without the title */
          }
        }
        r.commit = cache.commits[ck] || "";
        const hit = cache.pipes[pk];
        if (hit) Object.assign(r, hit);
        else if (!client.exhausted()) {
          try {
            const p = await client.api<ApiPipeline>(`/projects/${r.project_id}/pipelines/${r.id}`);
            const d = { duration: p.duration, started_at: p.started_at, finished_at: p.finished_at };
            Object.assign(r, d, { status: p.status });
            if (TERMINAL.has(p.status)) cache.pipes[pk] = d;
          } catch {
            /* keep the list values */
          }
        }
        if (++done % 10 === 0 && alive.current) setMsg(`${base} — commits and durations ${done}/${list.length}…`);
      });
      saveCache(cache);
    },
    [cache, client],
  );

  /**
   * Only the user's own work: the projects they acted in (events) within Days, then their own pipelines there.
   * No project listing, no scan of every project.
   */
  const run = useCallback(async () => {
    if (busy.current || !conn.user.trim()) return;
    busy.current = true;
    client.startRun();
    onBusy(true, "Reading your activity…");
    setError(null);
    const t0 = performance.now();
    const since = sinceIso(conn.days);
    const group = conn.group.trim();
    const user = conn.user.trim();
    try {
      setMsg("Reading your activity…");
      const uid = await userId();
      const after = new Date(Date.parse(since) - 864e5).toISOString().slice(0, 10);
      const events = await client.paged<ApiEvent>(`/users/${uid}/events`, { after }, 3);
      const { projects, titles } = activityFromEvents(events);
      for (const [k, t] of Object.entries(titles)) cache.commits[k] ??= t;
      const paths = (cache.paths ??= {});
      // A known path outside the Group is skipped without asking; unknown ones are checked after the call.
      const targets = projects.filter((id) => !paths[id] || inGroup(paths[id], group));
      const out: PipelineRow[] = [];
      let done = 0;
      let failed = 0;
      // GraphQL: GQL_PROJECTS projects per request, commit titles and timings included (no per-pipeline calls).
      let viaGql = false;
      if (gqlState.pipelines && targets.length) {
        try {
          for (let i = 0; i < targets.length; i += GQL_PROJECTS) {
            const ids = targets.slice(i, i + GQL_PROJECTS).map(projectGid);
            const data = await client.graphql<Parameters<typeof pipelineRowsFromGql>[0]>(PIPELINES_GQL, { ids, user, after: since });
            for (const r of pipelineRowsFromGql(data, client.base)) {
              paths[r.project_id] = r.project;
              if (inGroup(r.project, group)) out.push(r);
            }
          }
          viaGql = true;
        } catch (e) {
          if (e instanceof BudgetError) throw e;
          gqlState.pipelines = false;
          out.length = 0;
        }
      }
      if (!viaGql) {
        await pool(targets, CONCURRENCY, async (id) => {
          if (client.exhausted()) return;
          try {
            const list = await client.paged<ApiPipeline>(
              `/projects/${id}/pipelines`,
              { username: user, updated_after: since, order_by: "id", sort: "desc" },
              1,
            );
            for (const x of list) {
              const path = projectPath(x.web_url);
              if (path) paths[id] = path;
              if (inGroup(path, group)) out.push({ ...x, project: path });
            }
          } catch {
            failed++;
          }
          done++;
          if (alive.current) {
            const m = `Checking ${done}/${targets.length} projects you worked in… (${out.length} pipelines)`;
            setMsg(m);
            onBusy(true, m);
          }
        });
      }
      const base =
        `${out.length} of your pipelines in ${targets.length} projects you worked in ` +
        `(${since.slice(0, 10)} → today)` +
        (failed ? `, ${failed} projects failed or not allowed` : "");
      if (!alive.current) return;
      setRows([...out]);
      if (!viaGql) {
        setMsg(`${base} — fetching commits and durations…`);
        await enrich(out, base);
      }
      cache.pipelineRows = { at: Date.now(), rows: out };
      saveCache(cache);
      if (!alive.current) return;
      setRows([...out]);
      const stopped = client.exhausted() ? ` Stopped at ${REQUEST_BUDGET} requests: some rows may be missing details.` : "";
      setMsg(
        `${base}. Updated ${new Date().toLocaleTimeString()} (${((performance.now() - t0) / 1000).toFixed(1)}s, ${client.used()} requests${viaGql ? ", GraphQL" : ", REST"}).${stopped}`,
      );
    } catch (e) {
      if (alive.current) {
        setError((e as Error).message);
        setMsg("");
      }
    } finally {
      busy.current = false;
      onBusy(false, "");
    }
  }, [cache, client, conn.days, conn.group, conn.user, enrich, onBusy, userId]);

  useEffect(() => {
    if (runToken > 0) void run();
    // Runs only when the parent asks (Load / Reload).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runToken]);

  /** Retry or cancel, then update the row from GitLab's answer. */
  const act = async (r: PipelineRow, action: "retry" | "cancel") => {
    setConfirming(null);
    setActing(r.id);
    try {
      const x = await client.api<ApiPipeline>(`/projects/${r.project_id}/pipelines/${r.id}/${action}`, {}, "POST");
      Object.assign(r, { status: x.status, duration: x.duration, started_at: x.started_at, finished_at: x.finished_at, updated_at: x.updated_at });
      delete cache.pipes[`${r.project_id}:${r.id}`];
      if (cache.pipelineRows) cache.pipelineRows.rows = rows;
      saveCache(cache);
      setRows((prev) => [...prev]);
      setMsg(`${action === "retry" ? "Retried" : "Cancelled"} pipeline #${r.id} → ${x.status}`);
    } catch (e) {
      setError(`Couldn't ${action} #${r.id}: ${(e as Error).message} The token needs the api scope and Developer access.`);
    } finally {
      setActing(null);
    }
  };

  const counts = useMemo(() => countBy(rows, (r) => r.status), [rows]);
  const visible = sortRows(
    filterRows(rows, { status: prefs.status, statusOf: (r) => r.status, q: prefs.q, haystack: (r) => `${r.project} ${r.ref} ${r.commit ?? ""}` }),
    (r) => (prefs.sortKey === "_dur" ? pipelineDuration(r) : prefs.sortKey === "_end" ? pipelineEnd(r) : (r as unknown as Record<string, unknown>)[prefs.sortKey]),
    prefs.sortKey,
    prefs.sortDir,
  );

  const columns: Column<PipelineRow>[] = [
    { key: "created_at", label: "Created", className: "text-fg-muted tabular-nums", render: (r) => fmtT(r.created_at) },
    { key: "project", label: "Project", className: "max-w-[18rem]", render: (r) => <ProjectCell path={r.project} href={projectUrl(r.web_url)} /> },
    {
      key: "status",
      label: "Status",
      render: (r) => (
        <span className="inline-flex items-center gap-1">
          <Ext href={r.web_url} title={`Pipeline #${r.id}`}>
            <StatusBadge status={r.status} />
          </Ext>
          {confirming === r.id ? (
            <span className="inline-flex items-center gap-1 ml-1 text-sm">
              Cancel #{r.id}?
              <Button size="sm" variant="primary" onClick={() => void act(r, "cancel")}>
                Cancel pipeline
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirming(null)}>
                Keep
              </Button>
            </span>
          ) : (
            <>
              {RETRYABLE.has(r.status) && (
                <Button size="sm" variant="ghost" icon={RotateCw} label={`Retry pipeline #${r.id}`} disabled={acting === r.id} onClick={() => void act(r, "retry")} />
              )}
              {CANCELABLE.has(r.status) && (
                <Button size="sm" variant="ghost" icon={X} label={`Cancel pipeline #${r.id}`} disabled={acting === r.id} onClick={() => setConfirming(r.id)} />
              )}
            </>
          )}
        </span>
      ),
    },
    {
      key: "ref",
      label: "Ref",
      className: "max-w-[16rem] font-mono text-[12px]",
      render: (r) => (
        <Ext href={refUrl(projectUrl(r.web_url), r.ref)} title={r.ref} className="block truncate">
          {r.ref}
        </Ext>
      ),
    },
    {
      key: "commit",
      label: "Commit",
      className: "max-w-[26rem]",
      render: (r) => (
        <Ext href={`${projectUrl(r.web_url)}/-/commit/${r.sha}`} title={r.commit} className="block truncate">
          <code className="font-mono text-[11px] text-fg-muted bg-surface-3/70 rounded-xs px-1.5 py-px mr-2">{(r.sha || "").slice(0, 8)}</code>
          {r.commit}
        </Ext>
      ),
    },
    {
      key: "_end",
      label: "Finished · duration",
      className: "text-fg-muted tabular-nums",
      render: (r) => {
        const end = pipelineEnd(r);
        const dur = pipelineDuration(r);
        return (
          <span title={end ?? ""}>
            {end ? fmtT(end) : r.status === "running" ? <span className="text-info">running</span> : ""}
            {dur != null && <span className="ml-2 pl-2 border-l border-line">{fmtDur(dur)}</span>}
          </span>
        );
      },
    },
  ];

  return (
    <>
      <div className="flex items-center gap-2 flex-wrap shrink-0">
        <TextInput
          aria-label="Filter pipelines"
          placeholder="Filter by project, ref or commit…"
          value={prefs.q}
          onChange={(e) => onPrefs({ q: e.target.value })}
          className="w-72"
        />
        <StatusChips counts={counts} active={prefs.status} onPick={(status) => onPrefs({ status })} />
      </div>
      {msg && <p className="text-sm text-fg-faint shrink-0 truncate" role="status">{msg}</p>}
      {error && <Notice>{error}</Notice>}
      <Panel className="flex-1" bodyClassName="overflow-auto">
        {rows.length ? (
          <Table
            columns={columns}
            rows={visible}
            rowKey={(r) => `${r.project_id}:${r.id}`}
            sortKey={prefs.sortKey}
            sortDir={prefs.sortDir}
            onSort={(k) => onPrefs(nextSort(prefs, k))}
          />
        ) : (
          <EmptyState icon={Workflow} title="No pipelines yet">
            Press Load ({shortcut("⌘R")}). Only your own pipelines, in the projects you worked in during the last Days.
          </EmptyState>
        )}
      </Panel>
    </>
  );
}
