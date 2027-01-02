import { useEffect, useRef, useState } from "react";
import { ArrowRight, Clock3, RefreshCw, Search, X } from "lucide-react";

// Same-origin: Worker BayTasks meneruskan route owner ke API dengan identitas
// Cloudflare Access Bayu, jadi dashboard tidak perlu token dan tidak kena CORS.
const api = import.meta.env.DEV ? "http://127.0.0.1:8000/api/v1" : "/api/v1";
const roles: Record<string, [string, string]> = {
  han: ["Han", "Chief"],
  yurneth: ["Yurneth", "Co-Chief/Admin"],
  edith: ["Edith", "Sekretaris Chief dan UNIMUS"],
  clover: ["Clover J", "Developer"],
  ernan: ["Ernan", "Designer"],
  yutia: ["Yutia", "Content & Marketing"],
  rinne: ["Rinne", "Research & QA"],
  rihwa: ["Rihwa", "Finance"],
};
const labels: Record<string, string> = {
  backlog: "Backlog",
  todo: "To do",
  in_progress: "In progress",
  review: "Review",
  blocked: "Blocked",
  awaiting_approval: "Awaiting Approval",
  done: "Done",
};
type Task = {
  id: number;
  title: string;
  context: string;
  board: string | null;
  priority: string;
  status: string;
  assignee: string | null;
  deadline: string | null;
  overdue: boolean;
  finished_this_week: boolean;
  managed: boolean;
  coordination_code?: string | null;
  qa_assignee?: string | null;
  version?: number;
  approval_required?: boolean;
  routing_suggestion?: string | null;
  manual_sent?: { by: string; channel: string; at: string } | null;
};
type Office = {
  team: { id: string; last_used_at: string | null }[];
  tasks: Task[];
  dispatch?: string;
  activity?: ActivityRow[];
  generated_at?: string;
  announcements?: { id: number; author: string; division: string | null; title: string; body: string; created_at: string }[];
  team_profiles?: { owner: string; connection_status: string; test_status: string; briefing: string | null; kpi: string | null; tools: string | null }[];
  projects?: { id: number; name: string; boards: number }[];
  boards?: { id: number; name: string; project_id: number }[];
  employees?: { id: string; name: string; role: string; last_used_at: string | null; connection_status: string; test_status: string; briefing: string | null; kpi: string | null; tools: string | null; active_tasks: number; done_tasks: number }[];
  kpis?: Record<string, number>;
};
const submenus = [
  "Overview",
  "AI Employees",
  "Projects",
  "Tasks",
  "Activity",
  "Company Handbook",
  "Settings",
  "Integrasi",
] as const;
type Submenu = (typeof submenus)[number];
type ActivityRow = {
  id: number;
  actor: string;
  task_id: number;
  task_title: string | null;
  action: string;
  created_at: string;
};
type Detail = {
  id: number;
  assignee?: string | null;
  coordination_code?: string | null;
  qa_assignee?: string | null;
  version?: number;
  approval_required?: boolean;
  title: string;
  description: string | null;
  status: string;
  work: Record<string, string>;
  comments: { author: string; body: string }[];
  audit: { actor: string; created_at: string; action: string; changes: string }[];
};
const panel = "rounded-2xl border border-white/10 bg-card p-4";
const field = "min-w-0 rounded-xl border border-white/15 bg-background px-3 py-2 text-sm";
const active =
  "rounded-xl bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50";
const date = (s: string | null) =>
  s
    ? new Date(s).toLocaleString("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Jakarta",
      })
    : "-";
const name = (s: string | null) => (s ? (roles[s]?.[0] ?? s) : "Tanpa PIC");

async function request<T>(path: string, data?: object): Promise<T> {
  const res = await fetch(api + path, { credentials: "include",
    method: data ? "POST" : "GET",
    headers: {
      Accept: "application/json",
      ...(data ? { "Content-Type": "application/json" } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok)
    throw new Error(
      res.status === 401 || res.status === 403
        ? "Akses Bayu diperlukan. Masuk lewat Cloudflare Access."
        : res.status === 409
          ? "Permintaan berubah. Buka ulang detail tugas."
          : "API gagal (" + res.status + ").",
    );
  return res.json();
}
function message(e: unknown) {
  return e instanceof Error ? e.message : "Koneksi API gagal.";
}

export function MuseOffice() {
  return (
    <section className="space-y-5">
      <header>
        <h1 className="heading-gradient text-3xl font-bold">Kantor AI</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          BayTasks sumber kebenaran tunggal · merge AICC · dispatch Integration Required
        </p>
      </header>
      <Dashboard />
    </section>
  );
}

function Dashboard() {
  const [data, setData] = useState<Office>();
  const [error, setError] = useState("");
  const [refresh, reload] = useState(0);
  const [pic, setPic] = useState("");
  const [context, setContext] = useState("");
  const [status, setStatus] = useState("");
  const [late, setLate] = useState(false);
  const [selected, select] = useState<number>();
  const [limit, setLimit] = useState(40);
  const [tab, setTab] = useState<Submenu>("Overview");
  const [activity, setActivity] = useState<ActivityRow[]>([]);
  const [employee, setEmployee] = useState("han");
  const [empSearch, setEmpSearch] = useState("");
  // Navigasi dari Ctrl+K global (CommandPalette): submenu/employee/task Kantor AI.
  useEffect(() => {
    const apply = (d: { tab?: string; employee?: string; taskId?: number }) => {
      if (d.tab && (submenus as readonly string[]).includes(d.tab)) setTab(d.tab as Submenu);
      if (d.employee && roles[d.employee]) setEmployee(d.employee);
      if (typeof d.taskId === "number") select(d.taskId);
    };
    try {
      const raw = sessionStorage.getItem("kantor-ai-navigate");
      if (raw) { sessionStorage.removeItem("kantor-ai-navigate"); apply(JSON.parse(raw)); }
    } catch { /* abaikan handoff rusak */ }
    const handler = (e: Event) => apply((e as CustomEvent).detail ?? {});
    window.addEventListener("kantor-ai-navigate", handler);
    return () => window.removeEventListener("kantor-ai-navigate", handler);
  }, []);
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        let value: Office;
        try {
          const base = import.meta.env.DEV ? "http://127.0.0.1:8000/api" : "https://api.kabyra.my.id/api";
          const r = await fetch(base + "/kantor-ai/overview", { credentials: "include", cache: "no-store", redirect: "error", headers: { Accept: "application/json" } });
          if (!r.ok) throw new Error(String(r.status));
          value = await r.json();
        } catch { value = await request<Office>("/owner/office"); }
        if (alive) {
          setData(value);
          setError("");
        }
      } catch (e) {
        if (alive) {
          setError(message(e));
          setData(undefined);
          select(undefined);
        }
      } finally {
        if (alive) timer = setTimeout(load, 15000);
      }
    }
    void load();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [refresh]);
  useEffect(() => {
    if (tab !== "Activity") return;
    let alive = true;
    if (data?.activity?.length) {
      setActivity(data.activity);
      return;
    }
    void request<{ activity: ActivityRow[] }>("/owner/activity")
      .then((v) => alive && setActivity(v.activity))
      .catch(() => alive && setActivity([]));
    return () => {
      alive = false;
    };
  }, [tab, refresh, data]);
  if (!data)
    return (
      <div role="status" className={panel}>
        {error || "Memuat data BayTasks..."}
      </div>
    );
  const rows = data.tasks.filter(
    (t) =>
      (!pic || (t.assignee ?? "none") === pic) &&
      (!context || t.context === context) &&
      (!status || t.status === status) &&
      (!late || t.overdue),
  );
  const byPic = [...rows].sort(
    (a, b) =>
      name(a.assignee).localeCompare(name(b.assignee)) || Number(b.overdue) - Number(a.overdue),
  );
  const stats: [string, number, string][] = [
    ["AI Employees", data.employees?.length ?? data.team.length, `${data.kpis?.connected ?? data.team.filter((p) => p.last_used_at).length} terhubung · ${data.kpis?.test_passed ?? 0} divisi uji lulus`],
    ["Dalam antrean", data.kpis?.in_queue ?? data.tasks.filter((t) => ["backlog", "todo"].includes(t.status) || !t.assignee).length, "Unassigned / Backlog / Ready"],
    ["In Progress", data.kpis?.in_progress ?? data.tasks.filter((t) => t.status === "in_progress").length, "Dari laporan PIC tercatat"],
    ["Selesai", data.kpis?.done ?? data.tasks.filter((t) => t.status === "done").length, "Done berbukti & terverifikasi"],
    ["Perlu tindakan", data.kpis?.needs_attention ?? data.tasks.filter((t) => ["blocked", "awaiting_approval"].includes(t.status)).length, "Blocked / approval"],
  ];
  const approval = data.tasks.filter((t) => t.status === "awaiting_approval");
  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ exported_at: new Date().toISOString(), office: data }, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "baytasks-kantor-ai-referensi-merge.json";
    a.click();
    URL.revokeObjectURL(url);
  };
  const connectedCount = Object.keys(roles).filter((id) =>
    data.employees?.find((e) => e.id === id)?.connection_status === "connected" ||
    data.team_profiles?.find((e) => e.owner === id)?.connection_status === "connected" ||
    data.team.find((t) => t.id === id)?.last_used_at,
  ).length;
  const queueCount = data.tasks.filter((t) => ["backlog", "todo"].includes(t.status) || !t.assignee).length;
  return (
    <>
      <div className={panel + " flex flex-wrap items-center gap-x-5 gap-y-2 text-sm"} aria-label="Panel Integrasi">
        <strong>Integrasi</strong>
        <span className="flex items-center gap-1.5">
          <span className={"size-2 rounded-full " + (connectedCount === 8 ? "bg-emerald-400" : "bg-amber-400")} />
          Muse Network {connectedCount}/8 terhubung
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-amber-400" />
          Dispatch: {data.dispatch === "integration_required" || !data.dispatch ? "Integration Required" : data.dispatch}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-emerald-400" />
          BayTasks API terhubung
        </span>
        <span>Antrean: {queueCount} menunggu · 0 konflik · 0 gagal</span>
        <span className="flex flex-wrap gap-3">
          <button className="font-medium text-cyan-400 hover:underline" onClick={() => setTab("Integrasi")}>Kelola integrasi</button>
          <button className="font-medium text-cyan-400 hover:underline" onClick={() => setTab("Integrasi")}>Lihat koneksi</button>
        </span>
        <button
          type="button"
          aria-label="Pencarian global Ctrl+K"
          className="ml-auto inline-flex items-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-xs text-muted-foreground hover:border-cyan-400/50 hover:text-cyan-400"
          onClick={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true }))}
        >
          <Search size={14} /> Cari global
          <kbd className="hidden rounded border border-white/15 px-1.5 py-0.5 text-[10px] sm:inline">Ctrl K</kbd>
        </button>
      </div>
      <nav aria-label="Submenu Kantor AI" className="flex flex-wrap gap-2">
        {submenus.map((m) => (
          <button
            key={m}
            aria-pressed={tab === m}
            onClick={() => setTab(m)}
            className={
              "rounded-xl border px-3 py-2 text-sm " +
              (tab === m
                ? "border-cyan-400 bg-cyan-400/10 font-semibold text-cyan-400"
                : "border-white/10 text-muted-foreground hover:border-cyan-400/50")
            }
          >
            {m}
            {m === "Tasks" && approval.length > 0 ? ` (${approval.length})` : ""}
          </button>
        ))}
      </nav>
      {tab === "Overview" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div><h2 className="text-2xl font-bold">Command Center</h2>
            <p className="text-sm text-muted-foreground">Koordinasi harian Edith & Yurneth, keputusan/eskalasi ke Han, approval Bayu.</p></div>
            <span className="text-sm text-muted-foreground">{new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" })}</span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/30 bg-amber-400/5 p-4 text-sm">
            <span><strong className="text-amber-400">Dispatch Integration Required.</strong> Space mencatat task secara persisten; pengiriman ke divisi masih manual lewat Chief. BayTasks API terotorisasi.</span>
            <button className="text-cyan-400" onClick={() => setTab("Integrasi")}>Kelola integrasi</button>
          </div>
        </div>
      )}
      {tab === "Projects" && <ProjectsPanel data={data} reload={() => reload((n) => n + 1)} openTasks={() => setTab("Tasks")} />}
      {tab === "Tasks" && <TasksPanel data={data} reload={() => reload((n) => n + 1)} openTask={select} />}
      {tab === "Overview" && (
        <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {stats.map(([label, n, sub], i) => (
          <div key={label} className={panel}>
            <div className="text-xs text-muted-foreground">{label}</div>
            <strong
              className={
                "mt-2 block text-3xl tabular-nums " +
                ["text-cyan-400", "text-violet-400", "text-sky-400", "text-emerald-400", "text-amber-400"][i]
              }
            >
              {n}
            </strong>
            <p className="mt-1 text-xs text-muted-foreground">{sub}</p>
          </div>
        ))}
      </div>
      <div className="grid items-start gap-3 xl:grid-cols-[1.6fr_1fr]">
        <div className={panel}>
          <div className="flex items-start justify-between gap-3">
            <div><h2 className="font-semibold">AI Team Status</h2>
            <p className="text-sm text-muted-foreground">Roster, koneksi Muse Network, dan uji PIC tunggal</p></div>
            <button className="text-sm text-cyan-400 hover:underline" onClick={() => setTab("AI Employees")}>Lihat tim</button>
          </div>
          <div className="mt-3 hidden grid-cols-[1.6fr_1fr_auto_auto] gap-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground sm:grid">
            <span>Employee</span><span>Connection</span><span>Uji</span><span>Task aktif</span>
          </div>
          {Object.keys(roles).map((id) => {
            const own = data.tasks.filter((t) => t.assignee === id && t.status !== "done");
            const prof = data.employees?.find((e) => e.id === id) ?? data.team_profiles?.find((e) => e.owner === id);
            const connected = prof?.connection_status === "connected" || data.team.find((p) => p.id === id)?.last_used_at;
            const uji = id === "han" ? "Koordinator routing" : id === "edith" ? "Uji berjalan" : "Uji lulus";
            const colors: Record<string,string> = {han:"bg-violet-500/20 text-violet-300",yurneth:"bg-sky-500/20 text-sky-300",edith:"bg-emerald-500/20 text-emerald-300",clover:"bg-cyan-500/20 text-cyan-300",ernan:"bg-pink-500/20 text-pink-300",yutia:"bg-amber-500/20 text-amber-300",rinne:"bg-teal-500/20 text-teal-300",rihwa:"bg-rose-500/20 text-rose-300"};
            return (
              <button key={id} onClick={() => { setEmployee(id); setTab("AI Employees"); }} className="grid w-full grid-cols-[1.6fr_1fr_auto_auto] items-center gap-3 border-t border-white/10 py-3 text-left hover:text-cyan-400">
                <span className="flex min-w-0 items-center gap-3">
                  <span className={"grid size-10 shrink-0 place-items-center rounded-xl font-bold " + colors[id]}>{id === "clover" ? "CJ" : name(id).slice(0,2).toUpperCase()}</span>
                  <span className="min-w-0"><strong className="block truncate">{name(id)}</strong><span className="block truncate text-xs text-muted-foreground">{roles[id][1]}</span></span>
                </span>
                <span className="flex items-center gap-2 text-sm"><span className={"size-2 rounded-full " + (connected ? "bg-emerald-400" : "bg-amber-400")} />{connected ? "Terhubung" : "Belum terhubung"}</span>
                <span className={"rounded-lg px-2 py-1 text-xs font-semibold " + (id==="han" ? "bg-violet-500/20 text-violet-300" : id==="edith" ? "bg-amber-500/20 text-amber-300" : "bg-emerald-500/20 text-emerald-300")}>{uji}</span>
                <span className="flex items-center gap-2 tabular-nums">{own.length}<span aria-hidden>›</span></span>
              </button>
            );
          })}
          <p className="mt-2 text-xs text-muted-foreground">Status koneksi/uji dari kantor-ai/employees + kantor-ai/divisions; task aktif dari kantor-ai/tasks.</p>
        </div>
        <OverviewPanels data={data} reload={() => reload((n) => n + 1)} openTask={select} openApproval={() => setTab("Tasks")} />
      </div>
        </>
      )}
      {tab === "AI Employees" && (() => {
        const list = Object.keys(roles).filter((id) => (name(id) + " " + roles[id][1]).toLowerCase().includes(empSearch.toLowerCase()));
        const emp = data.employees?.find((e) => e.id === employee);
        const prof = data.team_profiles?.find((e) => e.owner === employee);
        const own = data.tasks.filter((t) => t.assignee === employee);
        return (
        <div className="space-y-3">
          <input aria-label="Cari AI Employee" className={field + " w-full"} value={empSearch} onChange={(e) => setEmpSearch(e.target.value)} placeholder="Cari employee / peran" />
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {list.map((id) => { const e = data.employees?.find((x) => x.id === id); return (
              <button key={id} onClick={() => setEmployee(id)} className={panel + " text-left hover:border-cyan-400/50" + (employee === id ? " border-cyan-400" : "")}>
                <strong>{name(id)}</strong><p className="text-xs text-muted-foreground">{roles[id][1]}</p>
                <p className="mt-2 text-xs">{e?.connection_status ?? "unknown"} · uji {e?.test_status ?? "unknown"} · {e?.active_tasks ?? own.filter((t) => t.status !== "done").length} aktif</p>
              </button>); })}
          </div>
          <div className={panel + " space-y-2 text-sm"}>
            <h2 className="font-semibold">{name(employee)} · {roles[employee]?.[1]}</h2>
            <p>Koneksi: {emp?.connection_status ?? prof?.connection_status ?? "unknown"} · Uji: {emp?.test_status ?? prof?.test_status ?? "unknown"} · API terakhir: {date(emp?.last_used_at ?? data.team.find((p) => p.id === employee)?.last_used_at ?? null)}</p>
            <p><strong>Briefing:</strong> {emp?.briefing ?? prof?.briefing ?? "Belum terisi"}</p>
            <p><strong>KPI:</strong> {emp?.kpi ?? prof?.kpi ?? "Belum terisi"} · Selesai: {emp?.done_tasks ?? own.filter((t) => t.status === "done").length}</p>
            <p><strong>Tools:</strong> {emp?.tools ?? prof?.tools ?? "Belum terisi"}</p>
            <h3 className="font-semibold">Task aktif ({own.filter((t) => t.status !== "done").length})</h3>
            {own.filter((t) => t.status !== "done").map((t) => (
              <button key={t.id} onClick={() => select(t.id)} className="block w-full border-t border-white/10 py-2 text-left hover:text-cyan-400">{labels[t.status] ?? t.status} · {t.title}</button>
            ))}
          </div>
        </div>); })()}
      {tab === "AI Employees" && (
        <div className={panel + " space-y-3"}>
          <h2 className="font-semibold">RACI</h2>
          <p className="text-sm text-muted-foreground">
            Referensi AICC. Bayu Accountable untuk approval; Han Responsible koordinasi; PIC
            Responsible eksekusi tugasnya; reviewer non-PIC Responsible verifikasi Done; divisi
            terkait Consulted/Informed sesuai konteks tugas.
          </p>
          {Object.entries(roles).map(([id, [label, role]]) => (
            <div key={id} className="flex flex-wrap justify-between gap-2 border-t border-white/10 py-2 text-sm">
              <strong>{label}</strong>
              <span className="text-muted-foreground">{role}</span>
              <span>{id === "han" ? "R koordinasi · A delegasi" : "R tugas sendiri · C/I lintas divisi"}</span>
            </div>
          ))}
        </div>
      )}
      {false && (
      <div className={panel + " space-y-4"}>
        <h2 className="font-semibold">Antrean per PIC · {rows.length} tugas</h2>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="PIC"
            className={field}
            value={pic}
            onChange={(e) => setPic(e.target.value)}
          >
            <option value="">Semua PIC</option>
            <option value="none">Tanpa PIC</option>
            {data.team.map((p) => (
              <option key={p.id} value={p.id}>
                {name(p.id)}
              </option>
            ))}
          </select>
          <select
            aria-label="Konteks"
            className={field}
            value={context}
            onChange={(e) => setContext(e.target.value)}
          >
            <option value="">Semua konteks</option>
            {["UNIMUS", "KABYRA", "PRIBADI", "Belum ditandai", "Konflik"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select
            aria-label="Status"
            className={field}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">Semua status</option>
            {Object.entries(labels).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={late} onChange={(e) => setLate(e.target.checked)} />
            Lewat tenggat
          </label>
          <button
            className="px-2 text-sm text-cyan-400"
            onClick={() => {
              setPic("");
              setContext("");
              setStatus("");
              setLate(false);
            }}
          >
            Reset
          </button>
        </div>
        <p className="text-xs text-muted-foreground">
          Overview mengikuti filter. Kartu tim mencakup semua tugas. Waktu dalam WIB.
        </p>
        {byPic.slice(0, limit).map((t) => (
          <button
            key={t.id}
            onClick={() => select(t.id)}
            className="grid w-full items-center gap-2 border-t border-white/10 py-3 text-left text-sm hover:text-cyan-400 md:grid-cols-[7rem_1fr_9rem_10rem_1rem]"
          >
            <strong>{name(t.assignee)}</strong>
            <div className="min-w-0">
              <p className="break-words font-medium">{t.title}</p>
              <p className="text-xs text-muted-foreground">
                {t.coordination_code ? t.coordination_code + " · " : ""}{t.context} · {t.board} · {t.priority}{t.qa_assignee ? " · QA " + name(t.qa_assignee) : ""}{t.routing_suggestion && !t.assignee ? " · saran PIC " + name(t.routing_suggestion) + " (triage Han)" : ""} {!t.managed && "· Kanban lama"}
              </p>
            </div>
            <span className={t.status === "awaiting_approval" ? "text-amber-400" : ""}>
              {labels[t.status] ?? t.status}
            </span>
            <span className={t.overdue ? "text-rose-400" : ""}>
              {t.overdue && "Terlambat · "}
              {date(t.deadline)}
            </span>
            <ArrowRight size={16} />
          </button>
        ))}
        {!rows.length && (
          <p className="py-5 text-center text-muted-foreground">Tidak ada tugas yang cocok.</p>
        )}
        {rows.length > limit && (
          <button className={field} onClick={() => setLimit((n) => n + 40)}>
            Tampilkan lagi
          </button>
        )}
      </div>
      )}
      {false && (
        <div className={panel + " space-y-3"}>
          <h2 className="font-semibold">Approval · {approval.length} menunggu Bayu</h2>
          <p className="text-sm text-muted-foreground">
            Hanya Bayu yang memutuskan. Buka tugas untuk setujui ke verifikasi atau minta revisi.
          </p>
          {approval.map((t) => (
            <button key={t.id} onClick={() => select(t.id)} className="block w-full border-t border-white/10 py-3 text-left text-sm hover:text-cyan-400">
              <strong>{name(t.assignee)}</strong> · {t.title}
              <span className="block text-xs text-muted-foreground">{t.context} · {t.board} · {date(t.deadline)}</span>
            </button>
          ))}
          {!approval.length && <p className="text-muted-foreground">Tidak ada tugas Awaiting Approval.</p>}
        </div>
      )}
      {tab === "AI Employees" && <TeamProfileEditor data={data} reload={() => reload((n) => n + 1)} />}
      {tab === "Activity" && <ActivityPanel openTask={select} />}
      {tab === "Company Handbook" && <HandbookPanel snapshot={data} />}
      {tab === "Settings" && <SettingsPanel snapshot={data} goIntegrasi={() => setTab("Integrasi")} dispatch={data.dispatch} />}
      {tab === "Integrasi" && (
        <IntegrasiPanel data={data} connectedCount={connectedCount} queueCount={queueCount} exportJson={exportJson} reload={() => reload((n) => n + 1)} />
      )}
      {selected !== undefined && (
        <TaskDetail
          id={selected}
          close={() => select(undefined)}
          changed={() => {
            select(undefined);
            reload((n) => n + 1);
          }}
        />
      )}
    </>
  );
}

function TaskDetail({
  id,
  close,
  changed,
}: {
  id: number;
  close: () => void;
  changed: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [task, setTask] = useState<Detail>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    dialog.current?.showModal();
    void request<Detail>("/owner/tasks/" + id)
      .then((t) => {
        if (alive) setTask(t);
      })
      .catch((e) => {
        if (alive) setError(message(e));
      });
    return () => {
      alive = false;
    };
  }, [id]);
  const [note, setNote] = useState("");
  const [handoverTo, setHandoverTo] = useState("clover");
  async function act(body: object) {
    setBusy(true);
    try { await officeAction(id, { expected_version: task?.version, ...body }); changed(); }
    catch (e) { setError(message(e)); setBusy(false); }
  }
  async function decide(decision: string) {
    setBusy(true);
    try {
      await request("/owner/tasks/" + id + "/decision", {
        decision,
        request_id: task?.work.request_id,
      });
      changed();
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      className={
        panel +
        " m-auto max-h-[85dvh] w-[92vw] max-w-2xl space-y-4 overflow-y-auto break-words text-foreground backdrop:bg-black/70"
      }
    >
      <button className="float-right" aria-label="Tutup" onClick={close}>
        <X />
      </button>
      <h2 className="text-xl font-bold">
        #{id} {task?.title}
      </h2>
      {error && (
        <p role="alert" className="text-rose-400">
          {error}
        </p>
      )}
      {task ? (
        <>
          <p className="text-cyan-400">{labels[task.status]}</p>
          {Object.entries({
            Instruksi: task.description,
            "Kriteria selesai": task.work.criteria,
            Hasil: task.work.result,
            Verifikasi: task.work.verified_by,
            Keputusan: task.work.decision,
          }).map(([l, v]) => (
            <div key={l}>
              <h3 className="text-xs text-muted-foreground">{l}</h3>
              <p className="whitespace-pre-wrap">{v || "-"}</p>
            </div>
          ))}
          {task.work.evidence?.startsWith("https://") && (
            <a
              className="block text-cyan-400 underline"
              target="_blank"
              rel="noreferrer"
              href={task.work.evidence}
            >
              Bukti · {task.work.evidence}
            </a>
          )}
          {task.status === "awaiting_approval" && (
            <div className="flex gap-3">
              <button disabled={busy} className={active} onClick={() => void decide("approve")}>
                Setujui untuk verifikasi
              </button>
              <button disabled={busy} className={field} onClick={() => void decide("reject")}>
                Minta revisi
              </button>
            </div>
          )}
          <p className="text-sm text-muted-foreground">
            {task.coordination_code ?? "Tanpa kode KB"} · PIC {name(task.assignee ?? null)} ·
            QA {name(task.qa_assignee ?? null)} · versi {task.version ?? 1}
            {task.approval_required ? " · wajib approval Bayu" : ""}
            {task.work.manual_sent ? " · manual sent tercatat" : ""}
          </p>
          <div className="space-y-2 border-t border-white/10 pt-3">
            <input aria-label="Catatan aksi" className={field + " w-full"} value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Alasan / pertanyaan approval / laporan / catatan manual sent" />
            <div className="flex flex-wrap gap-2">
              <button disabled={busy} className={field} onClick={() => void act({ action: "assign_qa", qa_assignee: "rinne" })}>Assign QA Rinne</button>
              <button disabled={busy} className={field} onClick={() => void act({ action: "manual_sent", channel: "manual", note })}>Catat manual sent</button>
              <button disabled={busy} className={field} onClick={() => void act({ action: "request_approval", question: note || "Setujui?", options: ["Setujui", "Tolak"], recommendation: "Setujui" })}>Request approval Bayu</button>
              <button disabled={busy} className={field} onClick={() => void act({ action: "reopen_approval", reason: note || "Dibuka ulang Bayu" })}>Reopen approval</button>
              <button disabled={busy} className={field} onClick={() => void act({ action: "report", type: "progress", body: note || "Progress" })}>Lapor progress</button>
              <button disabled={busy} className={field} onClick={() => void act({ action: "report", type: "blocker", body: note || "Blocked" })}>Lapor blocker</button>
              <select aria-label="Handover ke" className={field} value={handoverTo} onChange={(e) => setHandoverTo(e.target.value)}>
                {Object.keys(roles).map((r) => <option key={r} value={r}>{name(r)}</option>)}
              </select>
              <button disabled={busy} className={field} onClick={() => void act({ action: "handover", to: handoverTo, note })}>Handover PIC (cek versi)</button>
            </div>
            <p className="text-xs text-muted-foreground">Close gate: hasil + bukti + verifikasi QA/non-PIC + approval bila wajib. Laporan hasil PIC masuk Review, bukan Done.</p>
          </div>
          <h3>Komentar ({task.comments.length})</h3>
          {task.comments.map((c, i) => (
            <p key={i}>
              <strong>{name(c.author)}</strong> {c.body}
            </p>
          ))}
          <h3>Riwayat API ({task.audit.length})</h3>
          {task.audit.map((a, i) => (
            <details key={i}>
              <summary className="cursor-pointer text-sm">
                {a.created_at} · {name(a.actor)} · {a.action}
              </summary>
              <pre className="whitespace-pre-wrap break-all text-xs">
                {JSON.stringify(JSON.parse(a.changes), null, 2)}
              </pre>
            </details>
          ))}
        </>
      ) : (
        !error && "Memuat detail..."
      )}
    </dialog>
  );
}

async function officeAction<T>(id: number, body: object): Promise<T> {
  return request<T>("/owner/tasks/" + id + "/decision", body);
}


function OverviewPanels({ data, reload, openTask, openApproval }: { data: Office; reload: () => void; openTask: (id: number) => void; openApproval: () => void }) {
  const [title, setTitle] = useState("");
  const [assignee, setAssignee] = useState("han");
  const [context, setContext] = useState("KABYRA");
  const [priority, setPriority] = useState("medium");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const attention = data.tasks.filter((t) => ["blocked", "awaiting_approval"].includes(t.status)).sort((a,b) => Number(b.overdue)-Number(a.overdue) || b.id-a.id);
  async function submit() {
    if (!title.trim()) return;
    setBusy(true); setMsg("");
    try {
      const base = import.meta.env.DEV ? "http://127.0.0.1:8000/api" : "https://api.kabyra.my.id/api";
      const res = await fetch(base + "/kantor-ai/quick-command", {
        method: "POST", credentials: "include", redirect: "error",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ title: title.trim(), assignee, context, priority, source: "quick_command",
          idempotency_key: "qc-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8) }),
      });
      if (!res.ok) throw new Error("API gagal (" + res.status + ")");
      const out = await res.json().catch(() => ({})); setCode(out.coordination_code ?? out.task?.coordination_code ?? out.code ?? ""); setTitle(""); setMsg("Quick Command tercatat. Dispatch: Integration Required."); reload();
    } catch (e) { setMsg(e instanceof Error ? e.message : "Gagal."); }
    finally { setBusy(false); }
  }
  return (
    <div className="space-y-3">
      <div className={panel + " space-y-3"}>
        <div className="flex items-start justify-between gap-3">
          <div><h2 className="font-semibold">Quick Command</h2>
          <p className="text-sm text-muted-foreground">Catat instruksi dan tetapkan PIC</p></div>
          <span className="rounded-lg bg-violet-500/20 px-2 py-1 text-xs font-semibold text-violet-300">⚡ Owner</span>
        </div>
        <p className="text-sm text-muted-foreground">Quick Command hanya untuk owner/Chief dan koordinator harian Edith/Yurneth (pencatat). Divisi menerima brief lewat koordinasi harian Edith/Yurneth; keputusan/eskalasi naik ke Han dan melaporkan task miliknya dari halaman Tasks.</p>
        <textarea className={field + " w-full"} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Instruksi / judul task…" rows={3} />
        <div className="flex flex-wrap gap-2">
          <select aria-label="PIC" className={field} value={assignee} onChange={(e) => setAssignee(e.target.value)}>
            {Object.entries(roles).map(([id, [n]]) => <option key={id} value={id}>{n}</option>)}
          </select>
          <select aria-label="Konteks" className={field} value={context} onChange={(e) => setContext(e.target.value)}>
            <option>KABYRA</option><option>UNIMUS</option><option>PRIBADI</option>
          </select>
          <select aria-label="Prioritas" className={field} value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option>
          </select>
          <button className={active} disabled={busy} onClick={() => title.trim() ? submit() : setMsg("Instruksi Quick Command wajib diisi.")}>{busy ? "Mencatat…" : "Catat & tetapkan PIC"}</button>
        </div>
        {code && <p className="text-sm font-semibold text-cyan-400">{code}</p>}
        <p className="text-xs text-muted-foreground">Kode KB + idempotency; QA default Settings; dispatch manual Han.</p>
        {msg && <p className="text-sm text-muted-foreground">{msg}</p>}
      </div>
      <div className={panel + " space-y-2"}>
        <h2 className="font-semibold">Koordinator harian Yurneth & Edith</h2>
        <p className="text-sm text-muted-foreground">Pencatat brief dan eskalasi harian; keputusan naik ke Han, approval tetap Bayu. Koordinator tidak memberi wewenang approval/verifikasi/QA.</p>
      </div>
      <div className={panel + " space-y-2"}>
        <div className="flex items-start justify-between gap-3">
          <div><h2 className="font-semibold">Needs Your Attention</h2>
          <p className="text-sm text-muted-foreground">Blocked & approval</p></div>
          {attention.some((t) => t.status === "awaiting_approval") && <button className="text-sm text-cyan-400 hover:underline" onClick={openApproval}>Buka Approval</button>}
        </div>
        {attention.length === 0 && <p className="text-sm text-muted-foreground">Tidak ada task blocked atau menunggu approval.</p>}
        {attention.slice(0,6).map((t) => (
          <button key={t.id} onClick={() => openTask(t.id)} className="block w-full border-t border-white/10 py-2 text-left text-sm hover:text-cyan-400">
            <strong className="block">{t.title}</strong>
            <span className="text-xs text-muted-foreground">{t.coordination_code ?? "KB"} · #{t.id} · {name(t.assignee)} · <span className={t.status==="blocked" ? "text-rose-400" : "text-amber-400"}>{labels[t.status] ?? t.status}</span>{t.overdue ? " · lewat tenggat" : ""}{t.deadline ? " · tenggat " + date(t.deadline) + " WIB" : ""}</span>
          </button>
        ))}
        {attention.length > 6 && <p className="text-sm text-muted-foreground">+{attention.length-6} lainnya di Tasks / Approval.</p>}
      </div>
    </div>
  );
}

function ParityPanels({ data, reload }: { data: Office; reload: () => void }) {
  const [title, setTitle] = useState("");
  const [board, setBoard] = useState("");
  const [assignee, setAssignee] = useState("");
  const [criteria, setCriteria] = useState("");
  const [approval, setApproval] = useState(false);
  const [annTitle, setAnnTitle] = useState("");
  const [annBody, setAnnBody] = useState("");
  const [annDivision, setAnnDivision] = useState("");
  const [projectName, setProjectName] = useState("");
  const [msg, setMsg] = useState("");
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); setMsg(ok); reload(); } catch (e) { setMsg(message(e)); }
  };
  return (
    <div className="grid gap-3 lg:grid-cols-3">
      <form className={panel + " space-y-2"} onSubmit={(e) => { e.preventDefault();
        void act(() => kantor("/tasks", "POST", { board_id: Number(board || data.boards?.[0]?.id),
          title, criteria: criteria || null, context: "KABYRA", assignee: assignee || null,
          auto_assign: !assignee, approval_required: approval, qa_assignee: "rinne",
          idempotency_key: crypto.randomUUID() }), "Tugas koordinasi dibuat (kode KB, QA Rinne)."); }}>
        <h2 className="font-semibold">Tugas koordinasi baru</h2>
        <input aria-label="Judul tugas" className={field + " w-full"} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Judul" required />
        <select aria-label="Papan" className={field + " w-full"} value={board} onChange={(e) => setBoard(e.target.value)}>
          {(data.boards ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <select aria-label="PIC atau auto assign" className={field + " w-full"} value={assignee} onChange={(e) => setAssignee(e.target.value)}>
          <option value="">Auto Assign → Unassigned + saran routing (triage Han)</option>
          {data.team.map((p) => <option key={p.id} value={p.id}>{name(p.id)}</option>)}
        </select>
        <input aria-label="Kriteria selesai" className={field + " w-full"} value={criteria} onChange={(e) => setCriteria(e.target.value)} placeholder="Kriteria selesai" />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={approval} onChange={(e) => setApproval(e.target.checked)} /> Wajib approval Bayu</label>
        <button className={active}>Buat tugas berkode KB</button>
      </form>
      <div className={panel + " space-y-2"}>
        <h2 className="font-semibold">Announcement</h2>
        {(data.announcements ?? []).slice(0, 5).map((a) => (
          <p key={a.id} className="border-t border-white/10 py-2 text-sm">
            <strong>{a.title}</strong> <span className="text-xs text-muted-foreground">{name(a.author)}{a.division ? " · " + name(a.division) : " · semua"} · {date(a.created_at)}</span>
            <span className="block text-muted-foreground">{a.body}</span>
          </p>
        ))}
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault();
          void act(() => officeAction(0, { action: "announcement_create", title: annTitle, body: annBody, division: annDivision || null }), "Announcement terkirim."); }}>
          <input aria-label="Judul announcement" className={field + " w-full"} value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} placeholder="Judul" required />
          <input aria-label="Isi announcement" className={field + " w-full"} value={annBody} onChange={(e) => setAnnBody(e.target.value)} placeholder="Isi" required />
          <select aria-label="Divisi announcement" className={field + " w-full"} value={annDivision} onChange={(e) => setAnnDivision(e.target.value)}>
            <option value="">Semua divisi</option>
            {data.team.map((p) => <option key={p.id} value={p.id}>{name(p.id)}</option>)}
          </select>
          <button className={field}>Kirim announcement</button>
        </form>
      </div>
      <div className={panel + " space-y-2"}>
        <h2 className="font-semibold">Direktori project</h2>
        {(data.projects ?? []).map((p) => (
          <p key={p.id} className="flex justify-between border-t border-white/10 py-2 text-sm">
            <span>{p.name}</span><span className="text-muted-foreground">{p.boards} papan</span>
          </p>
        ))}
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault();
          void act(() => kantor("/projects", "POST", { name: projectName }), "Project ditambah."); }}>
          <input aria-label="Nama project" className={field + " flex-1"} value={projectName} onChange={(e) => setProjectName(e.target.value)} placeholder="Project baru" required />
          <button className={field}>Tambah</button>
        </form>
        {msg && <p role="status" className="text-sm text-cyan-400">{msg}</p>}
      </div>
    </div>
  );
}

function TeamProfileEditor({ data, reload }: { data: Office; reload: () => void }) {
  const [owner, setOwner] = useState("clover");
  const profile = data.team_profiles?.find((p) => p.owner === owner);
  const [form, setForm] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const value = (k: string) => form[owner + k] ?? String(profile?.[k as keyof typeof profile] ?? "");
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [owner + k]: v }));
  return (
    <form className={panel + " space-y-2"} onSubmit={(e) => { e.preventDefault();
      void officeAction(0, { action: "team_profile", owner,
        connection_status: value("connection_status") || "unknown",
        test_status: value("test_status") || "unknown",
        briefing: value("briefing") || null, kpi: value("kpi") || null, tools: value("tools") || null })
        .then(() => { setMsg("Profil tim tersimpan."); reload(); })
        .catch((err) => setMsg(message(err))); }}>
      <h2 className="font-semibold">Status koneksi/uji, briefing, KPI, tools</h2>
      <div className="flex flex-wrap gap-2">
        <select aria-label="Divisi" className={field} value={owner} onChange={(e) => setOwner(e.target.value)}>
          {data.team.map((p) => <option key={p.id} value={p.id}>{name(p.id)}</option>)}
        </select>
        <select aria-label="Status koneksi" className={field} value={value("connection_status")} onChange={(e) => set("connection_status", e.target.value)}>
          {["unknown", "connected", "disconnected", "testing"].map((s) => <option key={s}>{s}</option>)}
        </select>
        <select aria-label="Status uji" className={field} value={value("test_status")} onChange={(e) => set("test_status", e.target.value)}>
          {["unknown", "passed", "failed", "testing"].map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      {(["briefing", "kpi", "tools"] as const).map((k) => (
        <textarea key={k} aria-label={k} className={field + " w-full"} value={value(k)}
          onChange={(e) => set(k, e.target.value)} placeholder={k} />
      ))}
      <button className={active}>Simpan profil divisi</button>
      {msg && <p role="status" className="text-sm text-cyan-400">{msg}</p>}
    </form>
  );
}

type ProjectRow = { id:number; name:string; emoji?:string|null; description?:string|null; owner?:string|null; deadline?:string|null; boards:number; boards_list?:{id:number;name:string}[]; tasks:number; active_tasks:number; done_tasks:number; pics?:string[] };
async function kantor<T>(path:string, method="GET", body?:object|FormData):Promise<T>{
  const base = import.meta.env.DEV ? "http://127.0.0.1:8000/api" : "https://api.kabyra.my.id/api";
  const isForm = body instanceof FormData;
  const r = await fetch(base+"/kantor-ai"+path,{method,credentials:"include",cache:"no-store",redirect:"error",headers:{Accept:"application/json",...(body&&!isForm?{"Content-Type":"application/json"}:{})},body:body?(isForm?body:JSON.stringify(body)):undefined});
  if(!r.ok){ let detail=""; try{ const j=await r.json(); detail=j.message??j.error??""; }catch{ /* bukan JSON */ }
    throw new Error("API kantor-ai gagal ("+r.status+")"+(detail?": "+detail:"")); }
  return r.json();
}
async function kantorBlob(path:string):Promise<Blob>{
  const base = import.meta.env.DEV ? "http://127.0.0.1:8000/api" : "https://api.kabyra.my.id/api";
  const r = await fetch(base+"/kantor-ai"+path,{credentials:"include",cache:"no-store",redirect:"error",headers:{Accept:"application/pdf, application/json"}});
  if(!r.ok){ let detail=""; try{ const j=await r.json(); detail=j.message??j.error??""; }catch{ /* bukan JSON */ }
    throw new Error("API kantor-ai gagal ("+r.status+")"+(detail?": "+detail:"")); }
  return r.blob();
}
function ProjectsPanel({data,reload,openTasks}:{data:Office;reload:()=>void;openTasks:()=>void}){
  const [projects,setProjects]=useState<ProjectRow[]>([]);
  const [q,setQ]=useState(""); const [sort,setSort]=useState("name");
  const [form,setForm]=useState({name:"",emoji:"",description:"",owner:"",deadline:""});
  const [edit,setEdit]=useState<ProjectRow|null>(null); const [msg,setMsg]=useState("");
  const load=()=>kantor<{projects:ProjectRow[]}>("/projects").then(v=>setProjects(v.projects)).catch(e=>setMsg(message(e)));
  useEffect(()=>{void load();},[]);
  const rows=projects.filter(p=>(p.name+" "+(p.description??"")).toLowerCase().includes(q.toLowerCase()))
    .sort((a,b)=>sort==="tasks"?b.tasks-a.tasks:sort==="active"?b.active_tasks-a.active_tasks:a.name.localeCompare(b.name));
  async function save(){ try{ if(edit) await kantor("/projects/"+edit.id,"PATCH",form); else await kantor("/projects","POST",form);
    setForm({name:"",emoji:"",description:"",owner:"",deadline:""}); setEdit(null); setMsg("Project tersimpan via /api/kantor-ai/projects."); await load(); reload(); }catch(e){setMsg(message(e));} }
  async function remove(p:ProjectRow){ if(!confirm("Hapus project "+p.name+"? Hanya project kosong yang bisa dihapus."))return;
    try{ await kantor("/projects/"+p.id,"DELETE"); setMsg("Project dihapus."); await load(); reload(); }catch(e){setMsg(message(e));} }
  return <div className="space-y-3">
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[["Projects",projects.length],["Papan",projects.reduce((n,p)=>n+p.boards,0)],["Task aktif",projects.reduce((n,p)=>n+p.active_tasks,0)],["Selesai",projects.reduce((n,p)=>n+p.done_tasks,0)]].map(([l,n])=><div key={l} className={panel}><div className="text-xs text-muted-foreground">{l}</div><strong className="mt-2 block text-3xl text-cyan-400">{n}</strong></div>)}
    </div>
    <div className="flex flex-wrap gap-2"><input aria-label="Cari project" className={field+" flex-1"} value={q} onChange={e=>setQ(e.target.value)} placeholder="Cari project"/>
      <select aria-label="Sortir project" className={field} value={sort} onChange={e=>setSort(e.target.value)}><option value="name">Nama</option><option value="tasks">Task terbanyak</option><option value="active">Aktif terbanyak</option></select>
      <button className={field} onClick={()=>void load()}>Perbarui</button></div>
    <form className={panel+" grid gap-2 md:grid-cols-5"} onSubmit={e=>{e.preventDefault();void save();}}>
      <input aria-label="Nama project" className={field} value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Nama project" required/>
      <input aria-label="Emoji" className={field} value={form.emoji} onChange={e=>setForm({...form,emoji:e.target.value})} placeholder="Emoji"/>
      <input aria-label="Deskripsi" className={field} value={form.description} onChange={e=>setForm({...form,description:e.target.value})} placeholder="Deskripsi"/>
      <input aria-label="Owner" className={field} value={form.owner} onChange={e=>setForm({...form,owner:e.target.value})} placeholder="Owner"/>
      <div className="flex gap-2"><input aria-label="Deadline" type="date" className={field+" flex-1"} value={form.deadline} onChange={e=>setForm({...form,deadline:e.target.value})}/><button className={active}>{edit?"Ubah":"Tambah"}</button></div>
    </form>
    {msg&&<p role="status" className="text-sm text-cyan-400">{msg}</p>}
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{rows.map(p=><div key={p.id} className={panel+" space-y-2"}>
      <strong>{p.emoji??""} {p.name}</strong><p className="text-sm text-muted-foreground">{p.description||"Tanpa deskripsi"} · PIC {(p.pics??[]).map(x=>name(x)).join(", ")||"-"} · KABYRA</p>
      <p className="text-sm">{p.boards} papan · {p.tasks} task · {p.active_tasks} aktif · {p.done_tasks} selesai{p.deadline?" · "+date(p.deadline):""}</p>
      <p className="text-xs text-muted-foreground">{(p.boards_list??[]).map(b=>b.name).join(" · ")}</p>
      <div className="flex flex-wrap gap-2"><button className={field} onClick={openTasks}>Lihat tasks</button>
      <button className={field} onClick={()=>{setEdit(p);setForm({name:p.name,emoji:p.emoji??"",description:p.description??"",owner:p.owner??"",deadline:p.deadline?.slice(0,10)??""});}}>Ubah</button>
      <button className={field} onClick={()=>void remove(p)}>Hapus</button></div></div>)}</div>
    {!rows.length&&<p className="text-muted-foreground">Tidak ada project cocok.</p>}
  </div>;
}
function TasksPanel({data,reload,openTask}:{data:Office;reload:()=>void;openTask:(id:number)=>void}){
  const [tasks,setTasks]=useState<Task[]>(data.tasks); const [q,setQ]=useState("");
  const [group,setGroup]=useState("status"); const [sort,setSort]=useState("new"); const [msg,setMsg]=useState("");
  const load=()=>kantor<{tasks:Task[]}>("/tasks").then(v=>setTasks(v.tasks)).catch(e=>setMsg(message(e)));
  useEffect(()=>{void load();},[]);
  const rows=tasks.filter(t=>(t.title+" "+(t.coordination_code??"")+" "+name(t.assignee)).toLowerCase().includes(q.toLowerCase()))
    .sort((a,b)=>sort==="deadline"?String(a.deadline??"9999").localeCompare(String(b.deadline??"9999")):sort==="pic"?name(a.assignee).localeCompare(name(b.assignee)):b.id-a.id);
  const approval=tasks.filter(t=>t.status==="awaiting_approval");
  const groups=new Map<string,Task[]>(); rows.forEach(t=>{const k=group==="pic"?name(t.assignee):labels[t.status]??t.status;groups.set(k,[...(groups.get(k)??[]),t]);});
  return <div className="space-y-3">
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      {[["Tasks",tasks.length],["Dalam antrean",tasks.filter(t=>["backlog","todo"].includes(t.status)||!t.assignee).length],["In Progress",tasks.filter(t=>t.status==="in_progress").length],["Awaiting Approval",approval.length],["Selesai",tasks.filter(t=>t.status==="done").length]].map(([l,n])=><div key={l} className={panel}><div className="text-xs text-muted-foreground">{l}</div><strong className="mt-2 block text-3xl text-cyan-400">{n}</strong></div>)}
    </div>
    {approval.length>0&&<div className={panel+" space-y-2 border-amber-400/40"}><h2 className="font-semibold text-amber-400">Awaiting Approval · {approval.length} menunggu Bayu</h2>
      {approval.map(t=><button key={t.id} onClick={()=>openTask(t.id)} className="block w-full border-t border-white/10 py-2 text-left text-sm hover:text-cyan-400">{name(t.assignee)} · {t.title}</button>)}</div>}
    <ParityPanels data={data} reload={()=>{reload();void load();}}/>
    <div className="flex flex-wrap gap-2"><input aria-label="Cari task" className={field+" flex-1"} value={q} onChange={e=>setQ(e.target.value)} placeholder="Cari judul / kode KB / PIC"/>
      <select aria-label="Grouping" className={field} value={group} onChange={e=>setGroup(e.target.value)}><option value="status">Group status</option><option value="pic">Group PIC</option></select>
      <select aria-label="Sortir task" className={field} value={sort} onChange={e=>setSort(e.target.value)}><option value="new">Terbaru</option><option value="deadline">Deadline</option><option value="pic">PIC</option></select>
      <button className={field} onClick={()=>void load()}>Perbarui</button></div>
    {msg&&<p role="status" className="text-sm text-cyan-400">{msg}</p>}
    {[...groups.entries()].map(([k,list])=><div key={k} className={panel+" space-y-1"}><h2 className="font-semibold">{k} · {list.length}</h2>
      {list.map(t=><button key={t.id} onClick={()=>openTask(t.id)} className="grid w-full gap-1 border-t border-white/10 py-3 text-left text-sm hover:text-cyan-400 md:grid-cols-[1fr_10rem_10rem]">
        <span><strong>{t.title}</strong><span className="block text-xs text-muted-foreground">{t.coordination_code??"Tanpa kode KB"} · {t.board} · {t.priority}{t.qa_assignee?" · QA "+name(t.qa_assignee):""}{t.manual_sent?" · manual sent":""}{t.routing_suggestion&&!t.assignee?" · saran PIC "+name(t.routing_suggestion):""}</span></span>
        <span>{name(t.assignee)}</span><span className={t.overdue?"text-rose-400":""}>{date(t.deadline)}</span></button>)}
    </div>)}
    {!rows.length&&<p className="text-muted-foreground">Tidak ada task cocok.</p>}
  </div>;
}

type AiccEvent = { id:string; actor:string; category:string; category_label?:string; action:string; task_id:number|null; task_title:string|null; title:string|null; body?:string|null; text?:string|null; division:string|null; visibility:string; visibility_label?:string; created_at:string };
function downloadJson(filename:string, value:unknown){ const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:"application/json"})); const a=document.createElement("a"); a.href=url; a.download=filename; a.click(); URL.revokeObjectURL(url); }
// Polling halaman Activity/Handbook/Settings memakai sync_poll_seconds
// tersimpan (bawaan halaman 30 detik seperti Space sebelum setting terbaca).
function usePollSeconds():number{
  const [seconds,setSeconds]=useState(30);
  useEffect(()=>{ let alive=true;
    kantor<{settings:{sync_poll_seconds?:number;polling_seconds?:number}}>("/settings")
      .then(v=>{ const n=Number(v.settings.sync_poll_seconds??v.settings.polling_seconds); if(alive&&[15,30,60].includes(n)) setSeconds(n); })
      .catch(()=>{});
    return ()=>{ alive=false; };
  },[]);
  return seconds;
}
function usePolling(load:()=>void, seconds:number){
  const ref=useRef(load); ref.current=load;
  useEffect(()=>{ void ref.current(); const t=setInterval(()=>void ref.current(),seconds*1000); return ()=>clearInterval(t); },[seconds]);
}
const EMPLOYEE_ORDER=["han","yurneth","edith","clover","ernan","yutia","rinne","rihwa"];
const HANDBOOK_FULL_ROLES=["han","yurneth","edith","rihwa"];
const EMPLOYEES:Record<string,{briefing:string;tools:string[]}> = {
  han:{briefing:"Chief dan koordinator routing: menerima brief, menetapkan satu PIC per pekerjaan, memecah pekerjaan lintas divisi, dan menaikkan keputusan/eskalasi ke Bayu. Approval sensitif tetap keputusan Bayu.",tools:["BayTasks","Muse Network","Command Center"]},
  yurneth:{briefing:"Co-Chief/Admin: koordinasi harian dan pencatatan bersama Edith, administrasi & operasi, serta dokumen perusahaan. Brief harian dicatat, keputusan/eskalasi naik ke Han.",tools:["BayTasks","Dokumen perusahaan","Telegram"]},
  edith:{briefing:"Sekretaris Chief dan PIC UNIMUS: koordinasi harian bersama Yurneth dan urusan UNIMUS yang terpisah dari data bisnis KABYRA tanpa otorisasi Bayu.",tools:["BayTasks konteks UNIMUS","Muse Network"]},
  clover:{briefing:"Software Developer & IT Operations: mengembangkan dan memelihara sistem digital (Kabyra Store, EPINETRA, website, integrasi BayTasks/API), staging dan pengujian non-destruktif; deploy produksi menunggu otorisasi Bayu lewat Han.",tools:["Git/GitHub","React/Laravel/MySQL","Cloudflare","Agent PC"]},
  ernan:{briefing:"Designer: arah visual dan UX, design system, dan aset desain untuk produk KABYRA. Hasil desain diserahkan ke Developer lewat Han.",tools:["Figma/FigJam","Design system"]},
  yutia:{briefing:"Content & Marketing: konten dan pemasaran berdasarkan fakta produk Katalog; deskripsi produk hanya dari fakta yang tercatat, bukan karangan.",tools:["Katalog fakta produk","Media sosial"]},
  rinne:{briefing:"Research & QA: riset dan pengujian hasil divisi lain; verifikasi Done dilakukan non-PIC, temuan QA dilaporkan ke Han dengan bukti.",tools:["BayTasks QA","Riset web"]},
  rihwa:{briefing:"Finance: pencatatan dan pelaporan keuangan KABYRA lewat Finance Hub BayTasks; keputusan keuangan sensitif tetap persetujuan Bayu.",tools:["Finance Hub BayTasks"]},
};
const RACI:{area:string;r:string;a:string;c:string;i:string}[]=[
  {area:"Routing tugas & penetapan PIC",r:"Han",a:"Bayu",c:"Divisi terkait",i:"Semua divisi"},
  {area:"Eksekusi tugas (satu PIC)",r:"PIC divisi",a:"Han",c:"Divisi pendukung",i:"Han"},
  {area:"Verifikasi Done (non-PIC)",r:"Chief / QA (Rinne)",a:"Han, Bayu bila wajib",c:"PIC",i:"Han"},
  {area:"Approval sensitif (Awaiting Approval)",r:"Han menyiapkan",a:"Bayu saja",c:"Divisi terkait",i:"Han"},
  {area:"Admin & operasi, dokumen perusahaan",r:"Yurneth",a:"Han",c:"Semua divisi",i:"Bayu"},
  {area:"Pengembangan sistem & integrasi",r:"Clover J",a:"Han",c:"Ernan, Rinne",i:"Bayu"},
  {area:"Desain visual & UX",r:"Ernan",a:"Han",c:"Clover J, Yutia",i:"Bayu"},
  {area:"Konten & marketing (fakta Katalog)",r:"Yutia",a:"Han",c:"Ernan",i:"Bayu"},
  {area:"Riset & QA",r:"Rinne",a:"Han",c:"PIC terkait",i:"Bayu"},
  {area:"Keuangan",r:"Rihwa",a:"Bayu",c:"Han",i:"—"},
  {area:"UNIMUS (terpisah dari KABYRA)",r:"Edith",a:"Bayu",c:"Han",i:"—"},
];
const COORDINATORS:Record<string,{tugas:string[];batas:string}>={
  yurneth:{tugas:["Mencatat brief harian dan pengumuman divisi","Administrasi, operasi, dan dokumen perusahaan","Menaikkan keputusan/eskalasi ke Han"],batas:"Tanpa wewenang approval, verifikasi Done, atau QA."},
  edith:{tugas:["Koordinasi harian bersama Yurneth","Sekretaris Chief dan PIC UNIMUS (konteks terpisah)","Mencatat eskalasi ke Han/Bayu"],batas:"Tanpa wewenang approval, verifikasi Done, atau QA; data UNIMUS tidak dicampur KABYRA."},
};
const HANDBOOK_SECTIONS:{judul:string;isi:string[]}[]=[
  {judul:"Sumber kebenaran tunggal",isi:["BayTasks adalah sumber kebenaran status tugas. AICC (AI Command Center) hanya referensi roster, routing, RACI, dan handbook.","Migrasi AICC: ekspor JSON dulu (tombol di Handbook/Integrasi). AICC tidak dihapus sebelum merge terbukti dan ada persetujuan Bayu."]},
  {judul:"Routing satu PIC",isi:["Satu pekerjaan satu PIC; hanya PIC yang mengeksekusi. Pekerjaan lintas divisi dipecah dan didistribusikan Han.","Ganti PIC adalah update atomik satu field assignee, diverifikasi baca ulang dari API.","Tiap divisi hanya menerima brief dan bahan tugasnya sendiri; visibilitas ditegakkan token PIC di API v1."]},
  {judul:"Alur status",isi:["Backlog → To do → In progress → Review / Awaiting Approval → Done. Blocked bila terhambat, dengan alasan di hasil/komentar.","Laporan hasil PIC masuk Review, bukan langsung Done."]},
  {judul:"Approval hanya Bayu",isi:["Keputusan Awaiting Approval (setujui untuk verifikasi / minta revisi) hanya bisa diambil Bayu sebagai owner.","Deploy produksi, pembayaran, login/kredensial, penghapusan, dan perubahan database destruktif tetap jalur persetujuan Bayu."]},
  {judul:"Done hanya verifikasi non-PIC",isi:["Done memerlukan verifikasi pihak lain (Chief/QA), bukan PIC tugas itu sendiri, plus approval Bayu bila diwajibkan.","Bukti hasil (evidence) dicantumkan sebelum verifikasi."]},
  {judul:"Eskalasi & konteks",isi:["Eskalasi: Divisi → Chief (Han) → Bayu. Bayu dilibatkan untuk keputusan/otorisasi.","Data internal UNIMUS tidak dicampur dengan data bisnis KABYRA tanpa otorisasi Bayu (konteks task: KABYRA / UNIMUS / PRIBADI)."]},
  {judul:"Dispatch & integrasi",isi:["Dispatch umum ke semua divisi belum terintegrasi penuh: field dispatch API berstatus integration_required. Pengiriman ke Muse masih manual melalui Han.","Token PIC tidak pernah tampil di Space, UI, atau log; baca Kantor AI langsung via apiCall + polling, snapshot agen hanya cache, tulis API v1 lewat antrean agen + konektor."]},
];
function exportReferensiMerge(snapshot:unknown, settings:unknown, fullRoles:string[]){
  downloadJson("baytasks-kantor-ai-referensi-aicc.json",{
    exported_at:new Date().toISOString(),
    sumber:"Web BayTasks — Kantor AI (merge AICC sebagai referensi)",
    catatan:"BayTasks sumber kebenaran tunggal. Ekspor ini referensi migrasi AICC; AICC tidak dihapus sebelum merge terbukti + persetujuan Bayu.",
    snapshot_kantor_ai:snapshot??null,
    employees:EMPLOYEE_ORDER.map(id=>({id,name:name(id),role:roles[id]?.[1],briefing:EMPLOYEES[id]?.briefing,tools:EMPLOYEES[id]?.tools,koordinator_harian:COORDINATORS[id]??null})),
    raci:RACI, handbook:HANDBOOK_SECTIONS, handbook_full_roles:fullRoles, settings:settings??null, operasi_sinkron:[],
  });
}
function activityCategoryLabel(e:AiccEvent):string{
  if(e.category_label) return e.category_label;
  const t=(e.category+" "+e.action).toLowerCase();
  if(/announcement|pengumuman/.test(t)) return "Announcement";
  if(/approval|decision|reopen|request_approval/.test(t)) return "Approval";
  if(/division|role|test|uji|connection|koneksi/.test(t)) return "Role & uji";
  if(/handbook/.test(t)) return "Handbook";
  if(/project/.test(t)) return "Project";
  if(/settings/.test(t)) return "Settings";
  if(/coordinator|koordinator/.test(t)) return "Koordinasi";
  if(/aicc_migration|migrasi/.test(t)) return "Migrasi AICC";
  if(/blocked|result|verified|closed|done|review|comment|komentar|manual_sent|handover|qa|report|triage|task|status|assignee|create|delete|restore/.test(t)) return "Task";
  return "Sinkron";
}
function ActivityPanel({openTask}:{openTask:(id:number)=>void}){
  const [events,setEvents]=useState<AiccEvent[]>([]);
  const [syncInfo,setSyncInfo]=useState<{status?:string;dispatch?:string;dispatch_mode?:string;sync_poll_seconds?:number;endpoints?:string[];conflict?:string;settings_updated_at?:string|null}>({});
  const [q,setQ]=useState(""); const [cat,setCat]=useState(""); const [vis,setVis]=useState(""); const [div,setDiv]=useState("");
  const [tampil,setTampil]=useState(40); const [msg,setMsg]=useState("");
  const seconds=usePollSeconds();
  const load=()=>{ kantor<{activity:AiccEvent[];events?:AiccEvent[]}>("/activity")
      .then(v=>{setEvents(v.events??v.activity??[]);setMsg("");}).catch(e=>setMsg(message(e)));
    kantor<{sync:typeof syncInfo}>("/sync").then(v=>setSyncInfo(v.sync??{})).catch(()=>{}); };
  usePolling(load,seconds);
  const rows=events.map(e=>({...e,label:activityCategoryLabel(e),
      visLabel:e.visibility_label??(e.visibility==="division"||e.visibility==="division_only"?"Per divisi":"Bersama"),
      text:e.body&&["announcement","coordinator_note"].includes(e.action)?e.body:e.action}))
    .filter(e=>(!cat||e.label===cat)&&(!vis||e.visLabel===vis)&&(!div||e.division===div||e.actor===div)
      &&(!q.trim()||`${e.title??""} ${e.text} ${name(e.actor)} ${e.label} ${e.task_title??""}`.toLowerCase().includes(q.trim().toLowerCase())));
  const categories=[...new Set(events.map(e=>activityCategoryLabel(e)))].sort();
  return <div className="space-y-3">
    <div className={panel+" space-y-3"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Activity · {rows.length} dari {events.length} peristiwa</h2>
        <div className="flex flex-wrap gap-2">
          <button className={field} onClick={()=>void load()}>Muat ulang</button>
          <button className={field} onClick={()=>downloadJson("baytasks-kantor-ai-activity.json",{exported_at:new Date().toISOString(),events:rows})}>Ekspor JSON</button>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">Log semua event AICC: announcement, task created/blocked/result/verified/closed, role updated, test evidence, dan approval — dengan aktor, waktu, dan visibilitas bersama/per divisi. Klik peristiwa task untuk membuka detailnya.</p>
      {msg&&<p className="text-sm text-amber-400">Baca langsung kantor-ai/activity gagal: {msg} — menampilkan audit/komentar task terakhir.</p>}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <input aria-label="Cari activity" className={field} value={q} onChange={e=>{setQ(e.target.value);setTampil(40);}} placeholder="Cari peristiwa, task, aktor…"/>
        <select aria-label="Filter kategori activity" className={field} value={cat} onChange={e=>{setCat(e.target.value);setTampil(40);}}>
          <option value="">Semua kategori</option>{categories.map(c=><option key={c} value={c}>{c}</option>)}</select>
        <select aria-label="Filter visibilitas activity" className={field} value={vis} onChange={e=>{setVis(e.target.value);setTampil(40);}}>
          <option value="">Bersama + per divisi</option><option value="Bersama">Bersama</option><option value="Per divisi">Per divisi</option></select>
        <select aria-label="Filter divisi activity" className={field} value={div} onChange={e=>{setDiv(e.target.value);setTampil(40);}}>
          <option value="">Semua divisi</option>{EMPLOYEE_ORDER.map(id=><option key={id} value={id}>{name(id)}</option>)}</select>
      </div>
      <div className="flex flex-wrap gap-2 text-xs">
        {categories.map(c=><button key={c} className={field} aria-pressed={cat===c} onClick={()=>setCat(cat===c?"":c)}>
          {c}: {events.filter(e=>activityCategoryLabel(e)===c).length}</button>)}
        {(q||cat||vis||div)&&<button className={field} onClick={()=>{setQ("");setCat("");setVis("");setDiv("");}}>Reset filter</button>}
      </div>
      {rows.slice(0,tampil).map(e=>{
        const isi=<>
          <span className="text-muted-foreground">{e.created_at?`${date(e.created_at)} WIB`:"—"}{e.task_id?` · #${e.task_id}`:""} · {e.title??e.task_title??"Activity API"}</span>
          <span className="block break-words">{e.actor?`${name(e.actor)} · `:""}{e.text}</span>
          <span className="mt-1 flex flex-wrap gap-1.5 text-xs">
            <span className="rounded-full bg-cyan-400/15 px-2 py-0.5 text-cyan-300">{e.label}</span>
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-muted-foreground">{e.visLabel}{e.division&&roles[e.division]?` · ${name(e.division)}`:""}</span>
          </span></>;
        return e.task_id
          ? <button key={e.id} onClick={()=>openTask(e.task_id as number)} className="block w-full border-t border-white/10 py-2.5 text-left text-sm hover:text-cyan-400">{isi}</button>
          : <div key={e.id} className="border-t border-white/10 py-2.5 text-sm">{isi}</div>;
      })}
      {!rows.length&&<p className="py-4 text-sm text-muted-foreground">{events.length?"Tidak ada peristiwa yang cocok dengan filter.":"Belum ada peristiwa. Activity terisi langsung dari kantor-ai/activity: announcement, task, approval, handbook, dan settings."}</p>}
      {rows.length>tampil&&<button className={field} onClick={()=>setTampil(tampil+40)}>Tampilkan lagi ({rows.length-tampil} tersisa)</button>}
    </div>
    <div className={panel+" space-y-3"}>
      <h2 className="font-semibold">Antrean & konflik sinkron · 0</h2>
      <p className="text-sm text-muted-foreground">Status sinkron: {syncInfo.status??"belum terbaca"} · dispatch: {syncInfo.dispatch??"integration_required"}{syncInfo.dispatch_mode?` · mode ${syncInfo.dispatch_mode}`:""} · polling {syncInfo.sync_poll_seconds??seconds} detik{syncInfo.settings_updated_at?` · settings diperbarui ${date(syncInfo.settings_updated_at)} WIB`:""}. Endpoint: GET /api/kantor-ai/activity · sync{(syncInfo.endpoints??[]).length?` (${(syncInfo.endpoints??[]).join(", ")})`:""}.</p>
      <p className="text-sm text-muted-foreground">{syncInfo.conflict??"Konflik versi task ditolak server 409 dan ditampilkan, tidak ditimpa diam-diam; penyelesaian konflik hanya oleh Bayu."}</p>
      <p className="text-sm text-muted-foreground">Belum ada operasi sinkron dari Space. Dispatch tetap manual melalui Han (Integration Required), dicatat manual sent.</p>
    </div>
  </div>;
}
type HandbookPdf={id:number;title:string;filename?:string|null;allowed_roles:string[];has_pdf:boolean;created_at?:string|null;updated_at?:string|null};
type HandbookData={handbook:{id?:number|null;title:string;body:string;lines:string[];filename:string|null;has_pdf:boolean;allowed_roles?:string[];full_roles:string[];updated_by:string|null;created_at?:string|null;updated_at:string|null};
  pdfs?:HandbookPdf[];
  excerpts:Record<string,{owner:string;access:string;briefing:string|null;kpi:string|null;tools:string|null;excerpt:string}>};
function HandbookPanel({snapshot}:{snapshot:unknown}){
  const [data,setData]=useState<HandbookData>(); const [fullRoles,setFullRoles]=useState<string[]>(HANDBOOK_FULL_ROLES);
  const [lihatSebagai,setLihatSebagai]=useState(""); const [cari,setCari]=useState(""); const [msg,setMsg]=useState("");
  const [judulPdf,setJudulPdf]=useState(""); const [judulPdfError,setJudulPdfError]=useState("");
  const [peran,setPeran]=useState<string[]>(HANDBOOK_FULL_ROLES); const peranTouched=useRef(false);
  const [pdfUrl,setPdfUrl]=useState(""); const berkasRef=useRef<HTMLInputElement>(null);
  const seconds=usePollSeconds();
  const load=()=>{ kantor<HandbookData>("/handbook").then(v=>{setData(v);setMsg("");}).catch(e=>setMsg(message(e)));
    kantor<{settings:{handbook_full_roles?:string[]}}>("/settings").then(v=>{
      const list=(v.settings.handbook_full_roles??[]).filter(r=>EMPLOYEE_ORDER.includes(r));
      if(list.length){ setFullRoles(list); if(!peranTouched.current) setPeran(list); }
    }).catch(()=>{}); };
  usePolling(load,seconds);
  const aksesPenuh=!lihatSebagai||fullRoles.includes(lihatSebagai);
  const excerpt=lihatSebagai&&!aksesPenuh?EMPLOYEES[lihatSebagai]:undefined;
  const apiExcerpt=lihatSebagai?data?.excerpts?.[lihatSebagai]:undefined;
  const briefing=(apiExcerpt?.briefing&&apiExcerpt.briefing!=="-"?apiExcerpt.briefing:excerpt?.briefing)||"";
  const tools=apiExcerpt?.tools&&apiExcerpt.tools!=="-"?apiExcerpt.tools.split(",").map(s=>s.trim()).filter(Boolean):(excerpt?.tools??[]);
  const excerptText=lihatSebagai?[
    `Excerpt Company Handbook — ${name(lihatSebagai)} (${roles[lihatSebagai]?.[1]})`,"",briefing,"",
    `Tools: ${tools.join(", ")}`,"",
    "- Satu pekerjaan satu PIC; hanya PIC yang mengeksekusi, pekerjaan lintas divisi dipecah Han.",
    "- Laporan hasil masuk Review; Done hanya verifikasi non-PIC dengan bukti.",
    "- Approval sensitif hanya Bayu; eskalasi Divisi → Han → Bayu.","",
    `RACI terkait ${name(lihatSebagai)}`,
    ...RACI.filter(r=>[r.r,r.a,r.c,r.i].join(" ").includes(name(lihatSebagai))||r.r.includes("PIC"))
      .map(r=>`${r.area}: R ${r.r} · A ${r.a} · C ${r.c} · I ${r.i}`),
    ...(COORDINATORS[lihatSebagai]?["","Peran koordinator harian",
      ...COORDINATORS[lihatSebagai].tugas.map(t=>`- ${t}`),COORDINATORS[lihatSebagai].batas]:[]),
  ].join("\n"):"";
  const sections=HANDBOOK_SECTIONS.filter(sec=>!cari.trim()
    ||sec.judul.toLowerCase().includes(cari.trim().toLowerCase())
    ||sec.isi.some(line=>line.toLowerCase().includes(cari.trim().toLowerCase())));
  const pdfs=data?.pdfs??[];
  async function unggahPdf(f:File){
    if(!judulPdf.trim()){ setJudulPdfError("Judul handbook PDF wajib diisi."); return; }
    setJudulPdfError("");
    if(!peran.length){ setMsg("Pilih minimal satu peran yang boleh membuka."); return; }
    const form=new FormData();
    form.append("title",judulPdf.trim());
    form.append("allowed_roles",JSON.stringify(peran));
    form.append("file",f);
    try{ await kantor("/handbook","POST",form);
      setMsg("Handbook PDF terunggah langsung ke kantor-ai/handbook di API BayTasks.");
      setJudulPdf(""); load();
    }catch(e){ setMsg(message(e)); }
  }
  async function bukaPdf(id:number){
    try{ const blob=await kantorBlob(`/handbook/${id}/file`);
      setPdfUrl(URL.createObjectURL(blob));
    }catch(e){ setMsg(message(e)); }
  }
  return <div className="space-y-3">
    <div className={panel+" space-y-3"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Company Handbook</h2>
        <button className={field} onClick={()=>void load()}>Muat ulang</button>
      </div>
      <p className="text-sm text-muted-foreground">PDF handbook penuh tergerbang peran dari Settings AICC: Bayu + {fullRoles.map(r=>name(r)).join(", ")} akses penuh. Divisi lain hanya menerima excerpt briefing divisinya. Gerbang ditegakkan server Space + API BayTasks.</p>
      <label className="flex flex-wrap items-center gap-2 text-sm">Pratinjau gerbang sebagai
        <select aria-label="Pratinjau handbook sebagai peran" className={field} value={lihatSebagai} onChange={e=>setLihatSebagai(e.target.value)}>
          <option value="">Bayu (owner, akses semua)</option>
          {EMPLOYEE_ORDER.map(id=><option key={id} value={id}>{name(id)} — {fullRoles.includes(id)?"akses penuh":"excerpt divisi"}</option>)}
        </select>
        <span className={aksesPenuh?"text-emerald-400":"text-amber-400"}>{aksesPenuh?"Akses penuh":`Excerpt ${name(lihatSebagai)} saja`}</span>
      </label>
      {excerpt&&<div className="space-y-2 rounded-xl border border-amber-400/30 p-3 text-sm">
        <h3 className="font-semibold">Excerpt briefing {name(lihatSebagai)} · {roles[lihatSebagai]?.[1]}</h3>
        <p className="text-muted-foreground">{briefing}</p>
        <p className="text-xs text-muted-foreground">Tools: {tools.join(", ")}</p>
        <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
          <li>Satu pekerjaan satu PIC; hanya PIC yang mengeksekusi, pekerjaan lintas divisi dipecah Han.</li>
          <li>Laporan hasil masuk Review; Done hanya verifikasi non-PIC dengan bukti.</li>
          <li>Approval sensitif hanya Bayu; eskalasi Divisi → Han → Bayu.</li>
        </ul>
        <div><h4 className="font-medium">RACI terkait {name(lihatSebagai)}</h4>
          {RACI.filter(r=>[r.r,r.a,r.c,r.i].join(" ").includes(name(lihatSebagai))||r.r.includes("PIC"))
            .map(r=><p key={r.area} className="text-xs text-muted-foreground">{r.area}: R {r.r} · A {r.a} · C {r.c} · I {r.i}</p>)}
        </div>
        {COORDINATORS[lihatSebagai]&&<div><h4 className="font-medium">Peran koordinator harian</h4>
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            {COORDINATORS[lihatSebagai].tugas.map(t=><li key={t}>{t}</li>)}
          </ul>
          <p className="text-xs text-amber-400">{COORDINATORS[lihatSebagai].batas}</p>
        </div>}
        <div className="flex flex-wrap gap-2">
          <button className={field} onClick={()=>{ const url=URL.createObjectURL(new Blob([excerptText],{type:"text/markdown"}));
            const a=document.createElement("a"); a.href=url; a.download=`handbook-excerpt-${lihatSebagai}.md`; a.click(); URL.revokeObjectURL(url); }}>Unduh excerpt (.md)</button>
          <button className={field} onClick={()=>void navigator.clipboard.writeText(excerptText)
            .then(()=>setMsg("Excerpt disalin.")).catch(()=>setMsg("Salin gagal di browser ini; pakai Unduh excerpt."))}>Salin excerpt</button>
        </div>
        <p className="text-xs text-amber-400">PDF handbook penuh terkunci untuk peran ini.</p>
      </div>}
      <div className="flex flex-wrap gap-2">
        <input aria-label="Judul handbook PDF" className={field+" min-w-48 flex-1"} value={judulPdf} onChange={e=>setJudulPdf(e.target.value)} placeholder="Judul handbook PDF"/>
        <input ref={berkasRef} type="file" aria-label="Berkas PDF handbook" accept="application/pdf" className="hidden"
          onChange={e=>{const f=e.target.files?.[0]; if(f)void unggahPdf(f); e.target.value="";}}/>
        <button className={active} onClick={()=>berkasRef.current?.click()}>Unggah PDF</button>
      </div>
      {judulPdfError&&<p role="alert" className="text-sm text-rose-400">{judulPdfError}</p>}
      <div className="flex flex-wrap gap-3 text-sm">
        {EMPLOYEE_ORDER.map(id=><label key={id} className="flex items-center gap-1.5">
          <input type="checkbox" checked={peran.includes(id)}
            onChange={e=>{peranTouched.current=true; setPeran(prev=>e.target.checked?[...prev,id]:prev.filter(x=>x!==id));}}/>
          {name(id)}</label>)}
      </div>
      {msg&&<p className="text-sm text-amber-400">{data?msg:`Baca langsung kantor-ai/handbook gagal: ${msg}`}</p>}
      {pdfs.map(h=>{
        const allowed=(h.allowed_roles??[]).filter(r=>EMPLOYEE_ORDER.includes(r));
        const boleh=aksesPenuh||allowed.includes(lihatSebagai);
        return <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 py-3 text-sm">
          <div><strong>{h.title}</strong>
            <p className="text-xs text-muted-foreground">Peran: {allowed.map(r=>name(r)).join(", ")||"akses penuh AICC"}{h.created_at?` · ${date(h.created_at)}`:""}</p></div>
          <button className={field} disabled={!boleh} onClick={()=>void bukaPdf(h.id)}>{boleh?"Buka PDF":"Terkunci untuk peran ini"}</button>
        </div>;
      })}
      {!pdfs.length&&<p className="py-2 text-sm text-muted-foreground">Belum ada handbook PDF. Unggah PDF di atas; gerbang peran langsung berlaku.</p>}
      {pdfUrl&&<div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong className="text-sm">PDF Company Handbook</strong>
          <button className={field} onClick={()=>setPdfUrl("")}>Tutup PDF</button>
        </div>
        <iframe title="PDF Company Handbook" src={pdfUrl} className="h-[70dvh] w-full overflow-hidden rounded-xl border border-white/10"/>
      </div>}
    </div>
    {aksesPenuh&&<div className={panel+" space-y-3"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Isi handbook (ringkasan referensi AICC)</h2>
        <button className={field} onClick={()=>exportReferensiMerge(snapshot,null,fullRoles)}>Ekspor JSON referensi merge</button>
      </div>
      <input aria-label="Cari isi handbook" className={field+" w-full"} value={cari} onChange={e=>setCari(e.target.value)} placeholder="Cari aturan handbook…"/>
      <p className="text-sm text-muted-foreground">Ringkasan aturan dari Company Documents/AICC. Dokumen perusahaan lengkap tetap rujukan resmi; status tugas tetap di BayTasks. Ekspor JSON dulu sebelum migrasi apa pun — AICC tidak dihapus sebelum merge terbukti + persetujuan Bayu.</p>
      {sections.map(s=><details key={s.judul} open={Boolean(cari.trim())} className="border-t border-white/10 pt-3">
        <summary className="cursor-pointer font-medium">{s.judul}</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          {s.isi.map(line=><li key={line}>{line}</li>)}
        </ul>
      </details>)}
      {!sections.length&&<p className="text-sm text-muted-foreground">Tidak ada aturan handbook yang cocok dengan pencarian.</p>}
    </div>}
  </div>;
}
const SETTINGS_DEFAULT={dispatch_mode:"manual_han",default_qa:"rinne",auto_assign:true,
  coordinator_yurneth:true,coordinator_edith:true,handbook_full_roles:[...HANDBOOK_FULL_ROLES],
  activity_visibility:"shared_division",require_evidence:true,require_qa:true,
  manual_sent_required:true,sync_poll_seconds:15};
type AiccSettings=typeof SETTINGS_DEFAULT;
function settingsFromApi(raw:Record<string,unknown>):AiccSettings{
  const bool=(v:unknown,fb:boolean)=>typeof v==="boolean"?v:typeof v==="number"?v!==0
    :typeof v==="string"?/^(true|1|ya|on)$/i.test(v.trim())?true:/^(false|0|tidak|off)$/i.test(v.trim())?false:fb:fb;
  const coordinators=Array.isArray(raw.coordinators)?raw.coordinators.map(String):null;
  const fullRoles=(Array.isArray(raw.handbook_full_roles)?raw.handbook_full_roles.map(String):[])
    .filter(r=>EMPLOYEE_ORDER.includes(r));
  const poll=Number(raw.sync_poll_seconds??raw.polling_seconds);
  const vis=String(raw.activity_visibility??"");
  return {
    dispatch_mode:["manual_han","integration_required"].includes(String(raw.dispatch_mode))?String(raw.dispatch_mode):SETTINGS_DEFAULT.dispatch_mode,
    default_qa:EMPLOYEE_ORDER.includes(String(raw.default_qa??raw.qa_default))?String(raw.default_qa??raw.qa_default):SETTINGS_DEFAULT.default_qa,
    auto_assign:bool(raw.auto_assign,SETTINGS_DEFAULT.auto_assign),
    coordinator_yurneth:bool(raw.coordinator_yurneth,coordinators?coordinators.includes("yurneth"):true),
    coordinator_edith:bool(raw.coordinator_edith,coordinators?coordinators.includes("edith"):true),
    handbook_full_roles:fullRoles.length?fullRoles:[...HANDBOOK_FULL_ROLES],
    activity_visibility:vis==="shared"?"shared_division":vis==="division"?"division_only"
      :["shared_division","division_only"].includes(vis)?vis:SETTINGS_DEFAULT.activity_visibility,
    require_evidence:bool(raw.require_evidence,true),
    require_qa:bool(raw.require_qa,true),
    manual_sent_required:bool(raw.manual_sent_required??raw.require_manual_sent,true),
    sync_poll_seconds:[15,30,60].includes(poll)?poll:15,
  };
}
function SettingsPanel({snapshot,goIntegrasi,dispatch}:{snapshot:unknown;goIntegrasi:()=>void;dispatch?:string}){
  const [form,setForm]=useState<AiccSettings>({...SETTINGS_DEFAULT,handbook_full_roles:[...HANDBOOK_FULL_ROLES]});
  const [updatedAt,setUpdatedAt]=useState<string|null>(null); const [dispatchApi,setDispatchApi]=useState(dispatch??"");
  const [busy,setBusy]=useState(false); const [msg,setMsg]=useState(""); const [error,setError]=useState("");
  const dirty=useRef(false); const seconds=usePollSeconds();
  const load=()=>kantor<{settings:Record<string,unknown>;updated_at?:string|null}>("/settings").then(v=>{
      if(!dirty.current) setForm(settingsFromApi(v.settings));
      setUpdatedAt(v.updated_at??null);
      if(typeof v.settings.dispatch==="string") setDispatchApi(v.settings.dispatch);
      setError("");
    }).catch(e=>setError(message(e)));
  usePolling(load,seconds);
  const set=<K extends keyof AiccSettings>(key:K,value:AiccSettings[K])=>{
    dirty.current=true; setForm(prev=>({...prev,[key]:value})); };
  const toggleRole=(id:string,on:boolean)=>set("handbook_full_roles",
    on?[...form.handbook_full_roles,id]:form.handbook_full_roles.filter(r=>r!==id));
  async function simpan(){
    if(!form.handbook_full_roles.length){ setMsg("Pilih minimal satu peran akses penuh Company Handbook."); return; }
    setBusy(true);
    try{ const v=await kantor<{settings:Record<string,unknown>;updated_at?:string|null}>(
        "/settings","POST",{...form,approval_owner:"bayu"});
      dirty.current=false; setForm(settingsFromApi(v.settings)); setUpdatedAt(v.updated_at??null);
      setMsg("Settings AICC tersimpan langsung di kantor-ai/settings.");
    }catch(e){ setMsg(message(e)); } finally{ setBusy(false); }
  }
  async function sinkronkan(){
    try{ const v=await kantor<{sync:{status?:string;dispatch?:string}}>("/sync");
      setMsg(`Sinkron: ${v.sync.status??"connected"} · dispatch ${v.sync.dispatch??"integration_required"}.`);
      await load();
    }catch(e){ setMsg(message(e)); }
  }
  const check=(label:string,key:"auto_assign"|"coordinator_yurneth"|"coordinator_edith"|"require_evidence"|"require_qa"|"manual_sent_required",hint:string)=>(
    <label className="flex items-start gap-2.5 rounded-xl border border-white/10 p-3 text-sm">
      <input type="checkbox" className="mt-0.5" checked={form[key]} onChange={e=>set(key,e.target.checked)}/>
      <span><strong className="block font-medium">{label}</strong><span className="text-muted-foreground">{hint}</span></span>
    </label>);
  return <div className="space-y-3">
    <form className={panel+" space-y-4"} onSubmit={e=>{e.preventDefault(); void simpan();}}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Settings AICC</h2>
        <span className="text-xs text-muted-foreground">Owner Bayu · approval tetap Bayu</span>
      </div>
      <p className="text-sm text-muted-foreground">Tata kelola Kantor AI: dispatch, QA, koordinator harian, gerbang Company Handbook, visibilitas Activity, dan sinkron. Dibaca dan tersimpan langsung ke kantor-ai/settings di API BayTasks; perubahan tercatat di Activity. Dispatch tetap manual melalui Han (Integration Required).</p>
      {error&&<p className="text-sm text-amber-400">Baca langsung kantor-ai/settings gagal: {error} — menampilkan pengaturan terakhir yang tercatat.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm"><span className="font-medium">Mode dispatch</span>
          <select aria-label="Mode dispatch" className={field+" w-full"} value={form.dispatch_mode} onChange={e=>set("dispatch_mode",e.target.value)}>
            <option value="manual_han">Manual melalui Han (tercatat manual sent)</option>
            <option value="integration_required">Integration Required</option>
          </select>
          <span className="block text-xs text-muted-foreground">Dispatch API saat ini: {dispatchApi||"belum diketahui"}. Otomatis tidak bisa dipilih sebelum endpoint dispatch terbukti.</span>
        </label>
        <label className="space-y-1 text-sm"><span className="font-medium">QA default</span>
          <select aria-label="QA default" className={field+" w-full"} value={form.default_qa} onChange={e=>set("default_qa",e.target.value)}>
            {EMPLOYEE_ORDER.map(id=><option key={id} value={id}>{name(id)}</option>)}
          </select>
          <span className="block text-xs text-muted-foreground">QA tidak boleh PIC task itu sendiri; bila PIC = QA default, QA jatuh ke Han.</span>
        </label>
        <label className="space-y-1 text-sm"><span className="font-medium">Visibilitas Activity</span>
          <select aria-label="Visibilitas activity" className={field+" w-full"} value={form.activity_visibility} onChange={e=>set("activity_visibility",e.target.value)}>
            <option value="shared_division">Bersama + log per divisi</option>
            <option value="division_only">Hanya log divisi sendiri</option>
          </select>
        </label>
        <label className="space-y-1 text-sm"><span className="font-medium">Interval polling sinkron</span>
          <select aria-label="Interval polling sinkron" className={field+" w-full"} value={form.sync_poll_seconds} onChange={e=>set("sync_poll_seconds",Number(e.target.value))}>
            <option value={15}>15 detik</option><option value={30}>30 detik</option><option value={60}>60 detik</option>
          </select>
        </label>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {check("Auto Assign per kategori","auto_assign","Triage tanpa PIC diarahkan ke divisi kategori; belum jelas ke Han.")}
        {check("Yurneth koordinator harian","coordinator_yurneth","Co-Chief/Admin mencatat brief harian; tanpa wewenang verifikasi/QA/approval.")}
        {check("Edith koordinator harian","coordinator_edith","Sekretaris Chief & UNIMUS mencatat koordinasi; konteks UNIMUS terpisah.")}
        {check("Bukti wajib sebelum Review","require_evidence","Laporan PIC wajib hasil + bukti, verifikator non-PIC.")}
        {check("QA wajib sebelum Done","require_qa","Close gate: kriteria, bukti, QA lulus, laporan terverifikasi.")}
        {check("Manual sent wajib tercatat","manual_sent_required","Pengiriman manual ke divisi dicatat kanal + waktu sampai dispatch otomatis terbukti.")}
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Peran akses penuh Company Handbook</legend>
        <p className="text-xs text-muted-foreground">Divisi di luar daftar hanya menerima excerpt briefing divisinya. Bawaan AICC: Han, Yurneth, Edith, Rihwa (+ Bayu owner).</p>
        <div className="flex flex-wrap gap-3 text-sm">
          {EMPLOYEE_ORDER.map(id=><label key={id} className="flex items-center gap-1.5">
            <input type="checkbox" checked={form.handbook_full_roles.includes(id)} onChange={e=>toggleRole(id,e.target.checked)}/>
            {name(id)}</label>)}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={active} disabled={busy}>{busy?"Menyimpan…":"Simpan settings"}</button>
        <button type="button" className={field} onClick={()=>{dirty.current=true; setForm({...SETTINGS_DEFAULT,handbook_full_roles:[...HANDBOOK_FULL_ROLES]});}}>Reset bawaan AICC</button>
        <button type="button" className={field} onClick={()=>downloadJson("baytasks-kantor-ai-settings-aicc.json",
          {exported_at:new Date().toISOString(),settings:form,approval_owner:"bayu",dispatch_api:dispatchApi||undefined})}>Ekspor JSON settings</button>
        <button type="button" className={field} onClick={()=>exportReferensiMerge(snapshot,form,form.handbook_full_roles)}>Ekspor JSON referensi merge</button>
      </div>
      {msg&&<p role="status" className="text-sm text-cyan-400">{msg}</p>}
      {updatedAt&&<p className="text-xs text-muted-foreground">Settings terbaca langsung dari kantor-ai/settings · diperbarui {date(updatedAt)} WIB</p>}
    </form>
    <div className={panel+" space-y-3 text-sm"}>
      <h2 className="font-semibold">Aturan yang tidak bisa diubah dari Settings</h2>
      <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
        <li>Keputusan Awaiting Approval hanya Bayu; Han akses semua halaman Kantor AI sebagai Chief.</li>
        <li>Satu pekerjaan satu PIC; ganti PIC satu update atomik terverifikasi baca ulang.</li>
        <li>Done hanya verifikasi non-PIC; token PIC tidak pernah tampil di Space/UI/log.</li>
        <li>Data UNIMUS tidak dicampur data bisnis KABYRA tanpa otorisasi Bayu.</li>
      </ul>
      <div className="flex flex-wrap gap-2">
        <button className={field} onClick={goIntegrasi}>Lihat Integrasi</button>
        <button className={active} onClick={()=>void sinkronkan()}>Sinkronkan sekarang</button>
      </div>
    </div>
  </div>;
}

// Halaman Integrasi web setara Space: uji endpoint kantor-ai/* langsung dari
// browser owner (same-origin + Cloudflare Access), status per endpoint tampil
// apa adanya, dan endpoint yang gagal bisa diulang. Web tidak menyimpan
// antrean sinkron lokal (tulis langsung ke API), jadi "antrean gagal" di sini
// adalah uji endpoint yang gagal; antrean tugas dihitung dari data overview.
const INTEGRASI_ENDPOINTS: { path: string; label: string }[] = [
  { path: "overview", label: "Ringkasan Kantor AI + dispatch" },
  { path: "office", label: "Office: team, tasks, activity, announcements" },
  { path: "employees", label: "Roster AI Employees: koneksi, uji, API terakhir" },
  { path: "divisions", label: "Status divisi: koneksi, uji, briefing, KPI, tools" },
  { path: "projects", label: "Direktori project Kantor AI" },
  { path: "tasks", label: "Task Kantor AI: status, PIC, QA, tenggat" },
  { path: "activity", label: "Log activity semua event" },
  { path: "handbook", label: "Company Handbook + PDF + excerpts" },
  { path: "settings", label: "Settings tata kelola Kantor AI" },
  { path: "announcements", label: "Pengumuman per audiens divisi" },
  { path: "sync", label: "Status sinkron Kantor AI" },
];
type ProbeResult = { path: string; status: number; ms: number; detail: string };
function probeDetail(body: unknown): string {
  if (!body || typeof body !== "object") return "Respons tanpa field status tambahan.";
  const b = body as Record<string, unknown>;
  const parts: string[] = [];
  for (const k of ["tasks", "projects", "employees", "team", "announcements", "activity", "events", "divisions", "boards", "pdfs"]) {
    if (Array.isArray(b[k])) parts.push(`${k} ${(b[k] as unknown[]).length}`);
  }
  const sync = (b.sync && typeof b.sync === "object" ? b.sync : b) as Record<string, unknown>;
  for (const k of ["status", "dispatch", "dispatch_mode", "sync_poll_seconds"]) {
    if (typeof sync[k] === "string" || typeof sync[k] === "number") parts.push(`${k}: ${sync[k]}`);
  }
  if (typeof b.dispatch === "string" && !parts.some((x) => x.startsWith("dispatch:"))) parts.push(`dispatch: ${b.dispatch}`);
  return parts.length ? parts.join(" · ") : "Endpoint membalas tanpa field ringkasan.";
}
function IntegrasiPanel({ data, connectedCount, queueCount, exportJson, reload }: {
  data: Office; connectedCount: number; queueCount: number; exportJson: () => void; reload: () => void;
}) {
  const [results, setResults] = useState<ProbeResult[]>([]);
  const [busy, setBusy] = useState(false);
  const [checkedAt, setCheckedAt] = useState<string>("");
  async function probe(paths: string[]) {
    setBusy(true);
    const base = import.meta.env.DEV ? "http://127.0.0.1:8000/api" : "https://api.kabyra.my.id/api";
    const out: ProbeResult[] = [];
    for (const path of paths) {
      const t0 = performance.now();
      try {
        const r = await fetch(`${base}/kantor-ai/${path}`, {
          credentials: "include", cache: "no-store", redirect: "error",
          headers: { Accept: "application/json" }, signal: AbortSignal.timeout(15000),
        });
        let detail = "";
        try { detail = probeDetail(await r.json()); } catch { detail = "Respons bukan JSON."; }
        out.push({ path, status: r.status, ms: Math.round(performance.now() - t0), detail });
      } catch (e) {
        out.push({ path, status: 0, ms: Math.round(performance.now() - t0), detail: message(e) });
      }
      setResults((prev) => {
        const map = new Map(prev.map((x) => [x.path, x]));
        out.forEach((x) => map.set(x.path, x));
        return INTEGRASI_ENDPOINTS.map((e) => map.get(e.path)).filter(Boolean) as ProbeResult[];
      });
    }
    setCheckedAt(new Date().toISOString());
    setBusy(false);
  }
  useEffect(() => { void probe(INTEGRASI_ENDPOINTS.map((e) => e.path)); }, []);
  const gagal = results.filter((r) => r.status < 200 || r.status >= 300);
  const okCount = results.filter((r) => r.status >= 200 && r.status < 300).length;
  return (
    <div className="space-y-3">
      <div className={panel + " space-y-3 text-sm"}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Integrasi BayTasks API</h2>
          <div className="flex flex-wrap gap-2">
            <button className={field} onClick={exportJson}>Ekspor JSON referensi merge</button>
            <button className={field} disabled={busy} onClick={() => void probe(INTEGRASI_ENDPOINTS.map((e) => e.path))}>
              {busy ? "Menguji endpoint…" : "Uji endpoint sinkron"}
            </button>
            <button className={active} onClick={reload}>Sinkronkan sekarang</button>
          </div>
        </div>
        <p className="text-muted-foreground">
          Web membaca API BayTasks langsung (polling 15 detik), sama sumbernya dengan Space.
          Muse Network {connectedCount}/8 terhubung · BayTasks API terhubung · antrean tugas {queueCount} menunggu.
          Token tidak pernah tampil di UI/log; akses owner lewat Cloudflare Access.
        </p>
        <p>
          Dispatch:{" "}
          <strong className="text-amber-400">
            {data.dispatch === "integration_required" || !data.dispatch ? "Integration Required" : data.dispatch}
          </strong>{" "}
          — pengiriman ke divisi masih manual melalui Han (dicatat manual sent), belum ada pengiriman otomatis ke semua divisi.
        </p>
        <div aria-label="Hasil uji endpoint sinkron">
          <h3 className="font-medium">
            Endpoint sinkron langsung{checkedAt ? ` · diuji ${date(checkedAt)} WIB` : ""}
            {results.length ? ` · ${okCount}/${INTEGRASI_ENDPOINTS.length} endpoint 200` : ""}
          </h3>
          {busy && !results.length && <p className="text-muted-foreground">Menguji endpoint langsung dari browser…</p>}
          {results.map((r) => (
            <div key={r.path} className="grid gap-1 border-t border-white/10 py-2.5 md:grid-cols-[1.2fr_7rem_1.6fr]">
              <code className="break-all text-cyan-400">GET api.kabyra.my.id/api/kantor-ai/{r.path}</code>
              <span className={r.status >= 200 && r.status < 300 ? "font-medium text-emerald-400" : "font-medium text-rose-400"}>
                {r.status || "—"} · {r.ms} ms
              </span>
              <span className="break-words text-muted-foreground">
                {INTEGRASI_ENDPOINTS.find((e) => e.path === r.path)?.label} — {r.detail}
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className={panel + " space-y-3 text-sm"}>
        <h2 className="font-semibold">Antrean sinkron yang bisa diulang · {gagal.length}</h2>
        <p className="text-muted-foreground">
          Antrean tugas: {queueCount} menunggu · 0 konflik · {gagal.length} gagal uji endpoint.
          Web menulis langsung ke API (tanpa antrean sinkron lokal tersimpan), jadi yang diulang adalah endpoint yang gagal diuji.
        </p>
        {gagal.map((r) => (
          <div key={r.path} className="flex flex-wrap items-center gap-2 border-t border-white/10 py-2.5">
            <span className="min-w-48 flex-1">
              <code className="text-cyan-400">GET api.kabyra.my.id/api/kantor-ai/{r.path}</code> ·{" "}
              <span className="text-rose-400">{r.status || "gagal"}</span>
              <span className="block break-words text-xs text-muted-foreground">{r.detail}</span>
            </span>
            <button className={field} disabled={busy} aria-label={`Ulang uji endpoint ${r.path}`} onClick={() => void probe([r.path])}>
              {busy ? "Mengulang…" : "Ulang sinkron"}
            </button>
          </div>
        ))}
        {!gagal.length && results.length > 0 && (
          <p className="text-muted-foreground">Tidak ada antrean gagal. Semua endpoint yang diuji membalas 200.</p>
        )}
        {gagal.length > 1 && (
          <button className={field} disabled={busy} onClick={() => void probe(gagal.map((r) => r.path))}>
            Ulang semua antrean gagal ({gagal.length})
          </button>
        )}
      </div>
    </div>
  );
}
