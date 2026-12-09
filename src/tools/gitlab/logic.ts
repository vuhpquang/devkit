/* Pure logic for the GitLab tool: request URLs, paging, formatting, grouping, filtering, sorting. */

/* ------------------------------------------------------------- Settings */

export type Tab = "pipelines" | "mrs";
export type ScanMode = "fast" | "full";
export type Role = "all" | "author" | "assignee" | "reviewer";
export type MrStateFilter = "all" | "opened" | "merged" | "closed" | "conflict";
export type SortDir = 1 | -1;

export interface GitLabSettings {
  base: string;
  token: string;
  user: string;
  group: string;
  tab: Tab;
  collapsed: boolean;
  pipelines: TabWindow & { mode: ScanMode; q: string; status: string | null; sortKey: string; sortDir: SortDir };
  mrs: TabWindow & { role: Role; mstate: MrStateFilter; q: string; state: string | null; sortKey: string; sortDir: SortDir };
}

/** Each tab has its own time window and refresh rate (pipelines are usually days, MRs weeks). */
export interface TabWindow {
  /** How far back to look, 1–365. */
  days: number;
  /** Auto refresh in seconds; 0 = off. */
  auto: number;
}

export const DEFAULT_SETTINGS: GitLabSettings = {
  base: "",
  token: "",
  user: "",
  group: "",
  tab: "pipelines",
  collapsed: false,
  pipelines: { days: 30, auto: 0, mode: "fast", q: "", status: null, sortKey: "created_at", sortDir: -1 },
  mrs: { days: 30, auto: 0, role: "all", mstate: "all", q: "", state: null, sortKey: "updated_at", sortDir: -1 },
};

export const AUTO_REFRESH = [0, 60, 180, 300] as const;

/** Reads stored settings; anything missing or of the wrong type falls back to the default. */
export function parseSettings(raw: string | null): GitLabSettings {
  let v: Record<string, unknown> = {};
  try {
    const p: unknown = JSON.parse(raw ?? "{}");
    if (p && typeof p === "object" && !Array.isArray(p)) v = p as Record<string, unknown>;
  } catch {
    /* corrupt → defaults */
  }
  const d = DEFAULT_SETTINGS;
  const str = (x: unknown, def: string) => (typeof x === "string" ? x : def);
  const oneOf = <T extends string>(x: unknown, list: readonly T[], def: T): T =>
    typeof x === "string" && (list as readonly string[]).includes(x) ? (x as T) : def;
  const obj = (x: unknown): Record<string, unknown> => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
  const dir = (x: unknown, def: SortDir): SortDir => (x === 1 || x === -1 ? x : def);
  const nullableStr = (x: unknown) => (typeof x === "string" ? x : null);
  const validDays = (x: unknown) => (typeof x === "number" && x >= 1 && x <= 365 ? Math.floor(x) : undefined);
  const validAuto = (x: unknown) => (typeof x === "number" && (AUTO_REFRESH as readonly number[]).includes(x) ? x : undefined);
  // Before 0.6 Days and Auto refresh were shared by both tabs (top-level `days` / `auto`): they seed each tab.
  const days = (x: unknown, def: number) => validDays(x) ?? validDays(v.days) ?? def;
  const auto = (x: unknown, def: number) => validAuto(x) ?? validAuto(v.auto) ?? def;
  const p = obj(v.pipelines);
  const m = obj(v.mrs);
  return {
    base: str(v.base, d.base),
    token: str(v.token, d.token),
    user: str(v.user, d.user),
    group: str(v.group, d.group),
    tab: oneOf(v.tab, ["pipelines", "mrs"], d.tab),
    collapsed: typeof v.collapsed === "boolean" ? v.collapsed : d.collapsed,
    pipelines: {
      days: days(p.days, d.pipelines.days),
      auto: auto(p.auto, d.pipelines.auto),
      mode: oneOf(p.mode, ["fast", "full"], d.pipelines.mode),
      q: str(p.q, ""),
      status: nullableStr(p.status),
      sortKey: str(p.sortKey, d.pipelines.sortKey),
      sortDir: dir(p.sortDir, d.pipelines.sortDir),
    },
    mrs: {
      days: days(m.days, d.mrs.days),
      auto: auto(m.auto, d.mrs.auto),
      role: oneOf(m.role, ["all", "author", "assignee", "reviewer"], d.mrs.role),
      mstate: oneOf(m.mstate, ["all", "opened", "merged", "closed", "conflict"], d.mrs.mstate),
      q: str(m.q, ""),
      state: nullableStr(m.state),
      sortKey: str(m.sortKey, d.mrs.sortKey),
      sortDir: dir(m.sortDir, d.mrs.sortDir),
    },
  };
}

/** Enough to talk to GitLab: a valid http(s) URL, a token and a username. */
export function isConfigured(s: Pick<GitLabSettings, "base" | "token" | "user">): boolean {
  return !!(s.token.trim() && s.user.trim() && normalizeBase(s.base));
}

/**
 * "https://gitlab.example.com///" → "https://gitlab.example.com". null when it isn't https — plain http only
 * for this machine (localhost), so the token never crosses a network in clear text.
 */
export function normalizeBase(base: string): string | null {
  const b = base.trim().replace(/\/+$/, "");
  if (!b) return null;
  try {
    const u = new URL(b);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
    if (u.protocol !== "https:" && !(u.protocol === "http:" && loopback)) return null;
    return b;
  } catch {
    return null;
  }
}

/* --------------------------------------------------------------- Requests */

/**
 * Builds a GitLab REST URL. The token is NOT part of it: it goes in the `PRIVATE-TOKEN` header, so it never
 * lands in GitLab's or a proxy's access log. One-segment paths get their trailing slash up front, because
 * some reverse proxies redirect `/projects` → `/projects/`.
 */
export function apiUrl(base: string, path: string, params: Record<string, string | number | boolean> = {}): string {
  const b = normalizeBase(base);
  if (!b) throw new Error("Enter your GitLab URL, e.g. https://gitlab.example.com (https only)");
  const p = /^\/[^/]+$/.test(path) ? path + "/" : path;
  const url = new URL(b + "/api/v4" + p);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  return url.toString();
}

export type Fetcher = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string },
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

export class GitLabError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

/** Human message for a failed call, saying what to check. */
export function describeError(status: number | undefined, path: string): string {
  if (status === undefined) return "Couldn't reach GitLab. Check the GitLab URL, your network or VPN.";
  if (status === 401) return "GitLab rejected the token (401). Check the token and that it hasn't expired.";
  if (status === 403) return `No permission for ${path} (403). The token needs read_api (api to retry or cancel).`;
  if (status === 404) return `Not found: ${path} (404). Check the GitLab URL, username and group.`;
  if (status === 429) return "GitLab is rate-limiting requests (429). Try again in a minute.";
  return `GitLab answered ${status} for ${path}. Check the GitLab URL and token.`;
}

/** Most requests one Load may send: past it the load stops and shows what it has (never floods the server). */
export const REQUEST_BUDGET = 150;
/** Requests in flight at once. */
export const CONCURRENCY = 4;

export class BudgetError extends GitLabError {
  constructor(max: number) {
    super(`Stopped at ${max} requests to spare the GitLab server. Shorten Days or set a Group, then Load again.`);
  }
}

export interface Client {
  /** The GitLab URL as typed (GraphQL answers carry paths, not full URLs). */
  base: string;
  api: <T = unknown>(path: string, params?: Record<string, string | number | boolean>, method?: "GET" | "POST") => Promise<T>;
  paged: <T = unknown>(path: string, params?: Record<string, string | number | boolean>, maxPages?: number) => Promise<T[]>;
  /** One GraphQL query (POST /api/graphql). Throws when GitLab answers with errors and no data. */
  graphql: <T = unknown>(query: string, variables?: Record<string, unknown>) => Promise<T>;
  /** Starts counting a Load: from here on at most `max` requests, then every call throws BudgetError. */
  startRun: (max?: number) => void;
  /** Requests sent since startRun. */
  used: () => number;
  /** True once the budget stopped a call. */
  exhausted: () => boolean;
}

export function createClient(cfg: { base: string; token: string }, fetcher: Fetcher): Client {
  let n = 0;
  let max = Infinity;
  let hit = false;
  const api = async <T,>(path: string, params: Record<string, string | number | boolean> = {}, method: "GET" | "POST" = "GET"): Promise<T> => {
    const url = apiUrl(cfg.base, path, params);
    if (method === "GET") {
      if (n >= max) {
        hit = true;
        throw new BudgetError(max);
      }
      n++;
    }
    let res;
    try {
      res = await fetcher(url, { method, headers: { "PRIVATE-TOKEN": cfg.token.trim() } });
    } catch {
      throw new GitLabError(describeError(undefined, path));
    }
    if (!res.ok) throw new GitLabError(describeError(res.status, path), res.status);
    return (await res.json()) as T;
  };
  const graphql = async <T,>(query: string, variables: Record<string, unknown> = {}): Promise<T> => {
    const b = normalizeBase(cfg.base);
    if (!b) throw new Error("Enter your GitLab URL, e.g. https://gitlab.example.com (https only)");
    if (n >= max) {
      hit = true;
      throw new BudgetError(max);
    }
    n++;
    let res;
    try {
      res = await fetcher(b + "/api/graphql", {
        method: "POST",
        headers: { Authorization: `Bearer ${cfg.token.trim()}`, "Content-Type": "application/json" },
        body: JSON.stringify({ query, variables }),
      });
    } catch {
      throw new GitLabError(describeError(undefined, "/api/graphql"));
    }
    if (!res.ok) throw new GitLabError(describeError(res.status, "/api/graphql"), res.status);
    const out = (await res.json()) as { data?: T | null; errors?: { message?: string }[] };
    if (!out.data) throw new GitLabError(`GraphQL: ${out.errors?.map((e) => e.message).join("; ") || "no data"}`);
    return out.data;
  };
  const paged = async <T,>(path: string, params: Record<string, string | number | boolean> = {}, maxPages = 20): Promise<T[]> => {
    const out: T[] = [];
    for (let page = 1; page <= maxPages; page++) {
      const data = await api<T[]>(path, { ...params, per_page: 100, page });
      out.push(...data);
      if (data.length < 100) break;
    }
    return out;
  };
  return {
    base: cfg.base,
    api,
    paged,
    graphql,
    startRun: (m = REQUEST_BUDGET) => {
      n = 0;
      max = m;
      hit = false;
    },
    used: () => n,
    exhausted: () => hit,
  };
}

/** Runs `fn` over `items` with at most `n` calls in flight. */
export async function pool<T>(items: T[], n: number, fn: (item: T) => Promise<void>): Promise<void> {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const it = items[i++];
        await fn(it);
      }
    }),
  );
}

/** ISO timestamp `days` days ago. */
export function sinceIso(days: number, now = Date.now()): string {
  return new Date(now - (days || 30) * 864e5).toISOString();
}

/* ------------------------------------------------------------- Formatting */

/** 42 → "42s", 125 → "2m 5s", 3 700 → "1h 1m", 90 000 → "1d 1h". Empty for null. */
export function fmtDur(s: number | null | undefined): string {
  if (s == null || !Number.isFinite(s)) return "";
  const t = Math.max(0, Math.round(s));
  const d = Math.floor(t / 86400);
  const h = Math.floor((t % 86400) / 3600);
  const m = Math.floor((t % 3600) / 60);
  const x = t % 60;
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : m ? `${m}m ${x}s` : `${x}s`;
}

/** "group/sub/project" → ["group/sub/", "project"]. */
export function splitProject(path: string): [string, string] {
  const i = path.lastIndexOf("/");
  return [path.slice(0, i + 1), path.slice(i + 1)];
}

/** Project web URL from any URL inside it: ".../group/proj/-/pipelines/1" → ".../group/proj". */
export function projectUrl(webUrl: string): string {
  return webUrl.split("/-/")[0];
}

/** MR pipelines (refs/merge-requests/123/head) link to the MR; other refs to their tree. */
export function refUrl(project: string, ref: string | null | undefined): string {
  const mr = /^refs\/merge-requests\/(\d+)\//.exec(ref || "");
  return mr
    ? `${project}/-/merge_requests/${mr[1]}`
    : `${project}/-/tree/${(ref || "").split("/").map(encodeURIComponent).join("/")}`;
}

export type Tone = "neutral" | "accent" | "info" | "success" | "danger";

/** Badge colour for a pipeline or MR status. */
export function statusTone(status: string | null | undefined): Tone {
  switch (status) {
    case "success":
    case "merged":
      return "success";
    case "failed":
    case "closed":
      return "danger";
    case "running":
    case "opened":
      return "info";
    case "pending":
    case "created":
    case "waiting_for_resource":
    case "preparing":
    case "scheduled":
      return "accent";
    default:
      return "neutral";
  }
}

/* ------------------------------------------------------------- Pipelines */

export const TERMINAL = new Set(["success", "failed", "canceled", "skipped"]);
export const RETRYABLE = new Set(["failed", "canceled"]);
export const CANCELABLE = new Set(["running", "pending", "created", "waiting_for_resource", "preparing", "scheduled"]);

export interface PipelineRow {
  id: number;
  project_id: number;
  project: string;
  status: string;
  ref: string;
  sha: string;
  web_url: string;
  created_at: string;
  updated_at?: string;
  started_at?: string | null;
  finished_at?: string | null;
  duration?: number | null;
  commit?: string;
}

/** Seconds the pipeline took; a running one counts up from its start. */
export function pipelineDuration(r: PipelineRow, now = Date.now()): number | null {
  if (r.duration != null) return r.duration;
  if (r.status === "running" && r.started_at) return (now - Date.parse(r.started_at)) / 1000;
  return null;
}

/** When it finished; a finished pipeline without finished_at (e.g. cancelled before it ran) uses updated_at. */
export function pipelineEnd(r: PipelineRow): string | null {
  return r.finished_at || (TERMINAL.has(r.status) ? r.updated_at : null) || null;
}

/** What one user event tells about a project: its id, and for a push the head commit and its title. */
export interface ApiEvent {
  project_id?: number;
  push_data?: { commit_to?: string | null; commit_title?: string | null } | null;
}

/** Projects the user acted in (pushes, MRs, comments…), newest first, and commit titles learned from pushes. */
export function activityFromEvents(events: ApiEvent[]): { projects: number[]; titles: Record<string, string> } {
  const projects: number[] = [];
  const titles: Record<string, string> = {};
  for (const e of events) {
    if (typeof e.project_id !== "number") continue;
    if (!projects.includes(e.project_id)) projects.push(e.project_id);
    const sha = e.push_data?.commit_to;
    const title = e.push_data?.commit_title;
    if (sha && title) titles[`${e.project_id}:${sha}`] = title;
  }
  return { projects, titles };
}

/** "https://host/group/sub/proj/-/pipelines/9" → "group/sub/proj". */
export function projectPath(webUrl: string): string {
  try {
    return new URL(projectUrl(webUrl)).pathname.replace(/^\/+/, "");
  } catch {
    return "";
  }
}

/** In the group (or a subgroup of it)? An empty group matches everything. */
export function inGroup(path: string, group: string): boolean {
  const g = group.trim().replace(/^\/+|\/+$/g, "");
  return !g || path === g || path.startsWith(g + "/");
}

/* ------------------------------------------------------- Merge requests */

export interface MrRow {
  id: number;
  iid: number;
  project_id: number;
  title: string;
  state: string;
  draft: boolean;
  web_url: string;
  project: string;
  source_branch: string;
  target_branch: string;
  created_at: string;
  updated_at: string;
  merged_at: string | null;
  closed_at: string | null;
  author: string;
  reviewers: string[];
  merge_status: string;
  user_notes_count: number;
  has_conflicts: boolean;
  /** Head commit: the head pipeline of a finished run is cached by it. */
  sha?: string;
  pipeline?: { status: string; web_url: string } | null;
}

interface ApiMr {
  id: number;
  iid: number;
  project_id: number;
  title: string;
  state: string;
  draft?: boolean;
  work_in_progress?: boolean;
  web_url: string;
  references?: { full?: string };
  source_branch: string;
  target_branch: string;
  created_at: string;
  updated_at: string;
  merged_at?: string | null;
  closed_at?: string | null;
  author?: { username?: string };
  reviewers?: { username: string }[];
  detailed_merge_status?: string;
  merge_status?: string;
  user_notes_count?: number;
  has_conflicts?: boolean;
  sha?: string;
}

export function toMrRow(m: ApiMr): MrRow {
  return {
    id: m.id,
    iid: m.iid,
    project_id: m.project_id,
    title: m.title,
    state: m.state,
    draft: !!(m.draft || m.work_in_progress),
    web_url: m.web_url,
    project: (m.references?.full || "").replace(/!\d+$/, ""),
    source_branch: m.source_branch,
    target_branch: m.target_branch,
    created_at: m.created_at,
    updated_at: m.updated_at,
    merged_at: m.merged_at ?? null,
    closed_at: m.closed_at ?? null,
    author: m.author?.username ?? "",
    reviewers: (m.reviewers || []).map((u) => u.username),
    merge_status: m.detailed_merge_status || m.merge_status || "",
    user_notes_count: m.user_notes_count ?? 0,
    has_conflicts: !!m.has_conflicts,
    sha: m.sha,
  };
}

/**
 * The API has no OR between roles, so "All roles" asks three times; this merges the lists by id, keeps
 * only conflicting MRs for the Conflict filter (the API can't filter on it), newest update first.
 */
export function mergeMrLists(lists: ApiMr[][], mstate: MrStateFilter): MrRow[] {
  const byId = new Map<number, ApiMr>();
  for (const m of lists.flat()) byId.set(m.id, m);
  return [...byId.values()]
    .filter((m) => mstate !== "conflict" || m.has_conflicts)
    .sort((a, b) => (a.updated_at < b.updated_at ? 1 : a.updated_at > b.updated_at ? -1 : 0))
    .map(toMrRow);
}

/** Query for the MR list: state (Conflict = opened + client filter) and one role's username. */
export function mrQuery(mstate: MrStateFilter, since: string): Record<string, string> {
  const q: Record<string, string> = { scope: "all", updated_after: since, order_by: "updated_at", sort: "desc" };
  if (mstate !== "all") q.state = mstate === "conflict" ? "opened" : mstate;
  return q;
}

export function rolesFor(role: Role): Exclude<Role, "all">[] {
  return role === "all" ? ["author", "assignee", "reviewer"] : [role];
}

/** merged: created → merged · closed: created → closed · open: age so far. */
export function mrDuration(r: MrRow, now = Date.now()): number | null {
  const end = r.merged_at || r.closed_at || (r.state === "opened" ? now : null);
  return end ? ((typeof end === "number" ? end : Date.parse(end)) - Date.parse(r.created_at)) / 1000 : null;
}

/** Who to show: for your own MRs the reviewers, for other people's the author. */
export function mrWho(r: MrRow, role: Role, user: string): string {
  return role === "author" || (role === "all" && r.author === user) ? r.reviewers.join(", ") : r.author;
}

export function mrWhoLabel(role: Role): string {
  return role === "author" ? "Reviewers" : role === "all" ? "People" : "Author";
}

export interface MrSummary {
  projects: number;
  avgToMerge: number | null;
  drafts: number;
  conflicts: number;
}

export function mrSummary(rows: MrRow[]): MrSummary {
  const merged = rows.filter((r) => r.state === "merged");
  const durations = merged.map((r) => mrDuration(r)).filter((d): d is number => d != null);
  return {
    projects: new Set(rows.map((r) => r.project)).size,
    avgToMerge: durations.length ? durations.reduce((s, d) => s + d, 0) / durations.length : null,
    drafts: rows.filter((r) => r.state === "opened" && r.draft).length,
    conflicts: rows.filter((r) => r.state === "opened" && r.has_conflicts).length,
  };
}

/* ------------------------------------------------- Counting, filter, sort */

/** [status, count] pairs, most frequent first. */
export function countBy<T>(rows: T[], key: (r: T) => string): [string, number][] {
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(key(r), (counts.get(key(r)) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

/** Rows matching the status chip (if any) and every character of the search text in `haystack`. */
export function filterRows<T>(rows: T[], opts: { status: string | null; statusOf: (r: T) => string; q: string; haystack: (r: T) => string }): T[] {
  const q = opts.q.trim().toLowerCase();
  return rows.filter((r) => (!opts.status || opts.statusOf(r) === opts.status) && (!q || opts.haystack(r).toLowerCase().includes(q)));
}

/**
 * Sorts by a column value. Missing values sort as "" — except durations ("_dur"), which sort as -1 so a
 * pipeline without a duration lands below every timed one in a descending sort, like the original.
 */
export function sortRows<T>(rows: T[], value: (r: T) => unknown, key: string, dir: SortDir): T[] {
  const val = (r: T) => {
    const v = value(r);
    return v ?? (key === "_dur" ? -1 : "");
  };
  return [...rows].sort((a, b) => {
    const x = val(a) as string | number;
    const y = val(b) as string | number;
    return (x > y ? 1 : x < y ? -1 : 0) * dir;
  });
}

/** Clicking a column: same column flips the direction, a new column starts descending. */
export function nextSort(current: { sortKey: string; sortDir: SortDir }, key: string): { sortKey: string; sortDir: SortDir } {
  return { sortKey: key, sortDir: current.sortKey === key ? (-current.sortDir as SortDir) : -1 };
}

/* ------------------------------------------------------------------ Cache */

export interface Cache {
  /** "projectId:sha" → commit title */
  commits: Record<string, string>;
  /** "projectId:pipelineId" → timing of a finished pipeline (it can't change any more) */
  pipes: Record<string, { duration?: number | null; started_at?: string | null; finished_at?: string | null }>;
  /** Projects where the user has had pipelines (kept for old caches; no longer scanned). */
  known: number[];
  /** project id → "group/sub/project", learned from pipeline URLs (filters by Group without asking GitLab). */
  paths?: Record<string, string>;
  /** "projectId:iid:sha" → a finished head pipeline of an MR (can't change for that commit). */
  mrPipes?: Record<string, { status: string; web_url: string }>;
  uid?: { name: string; id: number };
  pipelineRows?: { at: number; rows: PipelineRow[] };
  mrRows?: { at: number; rows: MrRow[] };
}

export const EMPTY_CACHE: Cache = { commits: {}, pipes: {}, known: [] };
export const CACHE_MAX = 3000;

export function parseCache(raw: string | null): Cache {
  try {
    const v = JSON.parse(raw ?? "null") as Partial<Cache> | null;
    if (!v || typeof v !== "object") return { ...EMPTY_CACHE, commits: {}, pipes: {}, known: [] };
    return {
      commits: v.commits && typeof v.commits === "object" ? v.commits : {},
      pipes: v.pipes && typeof v.pipes === "object" ? v.pipes : {},
      known: Array.isArray(v.known) ? v.known.filter((x) => typeof x === "number") : [],
      uid: v.uid,
      paths: v.paths && typeof v.paths === "object" ? v.paths : {},
      mrPipes: v.mrPipes && typeof v.mrPipes === "object" ? v.mrPipes : {},
      pipelineRows: v.pipelineRows,
      mrRows: v.mrRows,
    };
  } catch {
    return { commits: {}, pipes: {}, known: [] };
  }
}

/** Keeps only the newest `max` entries of a map (insertion order = age). */
export function trimMap<V>(m: Record<string, V>, max = CACHE_MAX): Record<string, V> {
  const keys = Object.keys(m);
  if (keys.length <= max) return m;
  const out: Record<string, V> = {};
  for (const k of keys.slice(keys.length - max)) out[k] = m[k];
  return out;
}

/* ---------------------------------------------------------------- GraphQL */
/*
 * GraphQL gets the user's own MRs (all roles, with head pipelines) in one request, and the pipelines of up to
 * GQL_PROJECTS projects with commit titles and timings in one more. Any failure falls back to REST.
 */

export const GQL_PROJECTS = 20;

/** Set false (for this run of the app) once GitLab refuses a GraphQL query, so REST is used without trying again. */
export const gqlState = { mrs: true, pipelines: true };

/** "gid://gitlab/Ci::Pipeline/123" → 123 (NaN when it isn't a gid). */
export function gidNumber(gid: string | null | undefined): number {
  const m = /\/(\d+)$/.exec(gid || "");
  return m ? Number(m[1]) : NaN;
}

const lower = (x: string | null | undefined) => (x || "").toLowerCase();

const GQL_ROLE_FIELD: Record<Exclude<Role, "all">, string> = {
  author: "authoredMergeRequests",
  assignee: "assignedMergeRequests",
  reviewer: "reviewRequestedMergeRequests",
};

/** One query for every asked role; each role is its own aliased connection. */
export function mrGqlQuery(role: Role): string {
  const fields = rolesFor(role)
    .map((r) => `${r}: ${GQL_ROLE_FIELD[r]}(updatedAfter: $after, state: $state, sort: UPDATED_DESC, first: 100) { nodes { ...mr } }`)
    .join("\n    ");
  return `query($after: Time, $state: MergeRequestState) {
  currentUser {
    ${fields}
  }
}
fragment mr on MergeRequest {
  id iid title state draft webUrl sourceBranch targetBranch createdAt updatedAt mergedAt closedAt
  author { username } reviewers { nodes { username } }
  detailedMergeStatus userNotesCount conflicts diffHeadSha
  project { id fullPath }
  headPipeline { status path }
}`;
}

/** Variables for mrGqlQuery: Conflict = opened + client filter, All = no state. */
export function mrGqlVars(mstate: MrStateFilter, since: string): Record<string, unknown> {
  return { after: since, state: mstate === "all" ? null : mstate === "conflict" ? "opened" : mstate };
}

export interface GqlMr {
  id: string;
  iid: string;
  title: string;
  state: string;
  draft?: boolean;
  webUrl: string;
  sourceBranch: string;
  targetBranch: string;
  createdAt: string;
  updatedAt: string;
  mergedAt?: string | null;
  closedAt?: string | null;
  author?: { username?: string } | null;
  reviewers?: { nodes?: { username: string }[] } | null;
  detailedMergeStatus?: string | null;
  userNotesCount?: number | null;
  conflicts?: boolean | null;
  diffHeadSha?: string | null;
  project?: { id: string; fullPath: string } | null;
  headPipeline?: { status: string; path?: string | null } | null;
}

/** Rows from the GraphQL answer: merged by id across roles, Conflict filtered, newest first, pipeline included. */
export function mrRowsFromGql(
  data: { currentUser?: Record<string, { nodes?: GqlMr[] } | null> | null },
  mstate: MrStateFilter,
  base: string,
): MrRow[] {
  const byId = new Map<string, GqlMr>();
  for (const conn of Object.values(data.currentUser ?? {})) for (const m of conn?.nodes ?? []) byId.set(m.id, m);
  const origin = normalizeBase(base) ?? "";
  return [...byId.values()]
    .filter((m) => mstate !== "conflict" || m.conflicts)
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0))
    .map((m) => ({
      id: gidNumber(m.id),
      iid: Number(m.iid),
      project_id: gidNumber(m.project?.id),
      title: m.title,
      state: m.state,
      draft: !!m.draft,
      web_url: m.webUrl,
      project: m.project?.fullPath ?? "",
      source_branch: m.sourceBranch,
      target_branch: m.targetBranch,
      created_at: m.createdAt,
      updated_at: m.updatedAt,
      merged_at: m.mergedAt ?? null,
      closed_at: m.closedAt ?? null,
      author: m.author?.username ?? "",
      reviewers: (m.reviewers?.nodes ?? []).map((u) => u.username),
      merge_status: lower(m.detailedMergeStatus),
      user_notes_count: m.userNotesCount ?? 0,
      has_conflicts: !!m.conflicts,
      sha: m.diffHeadSha ?? undefined,
      pipeline: m.headPipeline ? { status: lower(m.headPipeline.status), web_url: origin + (m.headPipeline.path ?? "") } : null,
    }));
}

/** The user's pipelines in a batch of projects (by numeric id), with commit titles and timings. */
export const PIPELINES_GQL = `query($ids: [ID!], $user: String, $after: Time) {
  projects(ids: $ids, first: ${GQL_PROJECTS}) {
    nodes {
      id fullPath
      pipelines(username: $user, updatedAfter: $after, first: 50) {
        nodes { id status ref sha path createdAt updatedAt startedAt finishedAt duration commit { title } }
      }
    }
  }
}`;

export const projectGid = (id: number) => `gid://gitlab/Project/${id}`;

export interface GqlPipeline {
  id: string;
  status: string;
  ref?: string | null;
  sha?: string | null;
  path?: string | null;
  createdAt: string;
  updatedAt?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  duration?: number | null;
  commit?: { title?: string | null } | null;
}

export function pipelineRowsFromGql(
  data: { projects?: { nodes?: { id: string; fullPath: string; pipelines?: { nodes?: GqlPipeline[] } | null }[] } | null },
  base: string,
): PipelineRow[] {
  const origin = normalizeBase(base) ?? "";
  const out: PipelineRow[] = [];
  for (const p of data.projects?.nodes ?? []) {
    for (const x of p.pipelines?.nodes ?? []) {
      out.push({
        id: gidNumber(x.id),
        project_id: gidNumber(p.id),
        project: p.fullPath,
        status: lower(x.status),
        ref: x.ref ?? "",
        sha: x.sha ?? "",
        web_url: origin + (x.path ?? ""),
        created_at: x.createdAt,
        updated_at: x.updatedAt ?? undefined,
        started_at: x.startedAt ?? null,
        finished_at: x.finishedAt ?? null,
        duration: x.duration ?? null,
        commit: x.commit?.title ?? "",
      });
    }
  }
  return out;
}
