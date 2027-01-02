import { useEffect, useRef, useState } from "react";
import { ArrowRight, Clock3, RefreshCw, X } from "lucide-react";

// Same-origin: Worker BayTasks meneruskan route owner ke API dengan identitas
// Cloudflare Access Bayu, jadi dashboard tidak perlu token dan tidak kena CORS.
const api = import.meta.env.DEV ? "http://127.0.0.1:8000/api/v1" : "/api/v1";
const roles: Record<string, [string, string]> = {
  han: ["Han", "Chief of Staff"],
  yurneth: ["Yurneth", "Admin & Operations"],
  clover: ["Clover J", "Developer"],
  ernan: ["Ernan", "Designer"],
  yutia: ["Yutia", "Content & Marketing"],
  rinne: ["Rinne", "Research & QA"],
  rihwa: ["Rihwa", "Finance"],
  edith: ["Edith", "Khusus UNIMUS"],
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
};
const submenus = [
  "Ringkasan",
  "Antrean per PIC",
  "Approval",
  "Tim & RACI",
  "Handbook",
  "Aktivitas",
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
  const [tab, setTab] = useState<Submenu>("Ringkasan");
  const [activity, setActivity] = useState<ActivityRow[]>([]);
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const value = await request<Office>("/owner/office");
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
        if (alive) timer = setTimeout(load, 60000);
      }
    }
    void load();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [refresh]);
  useEffect(() => {
    if (tab !== "Aktivitas") return;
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
  const stats = [
    ["Aktif", rows.filter((t) => t.status !== "done").length],
    ["Lewat tenggat", rows.filter((t) => t.overdue).length],
    ["Selesai minggu ini", rows.filter((t) => t.finished_this_week).length],
    ["Keputusan Bayu", rows.filter((t) => t.status === "awaiting_approval").length],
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
  return (
    <>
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
            {m === "Approval" && approval.length > 0 ? ` (${approval.length})` : ""}
          </button>
        ))}
      </nav>
      {tab === "Ringkasan" && <ParityPanels data={data} reload={() => reload((n) => n + 1)} />}
      {(tab === "Ringkasan" || tab === "Tim & RACI") && (
        <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(([label, n], i) => (
          <div key={label} className={panel}>
            <div className="text-xs text-muted-foreground">{label}</div>
            <strong
              className={
                "mt-2 block text-3xl tabular-nums " +
                ["text-cyan-400", "text-rose-400", "text-emerald-400", "text-amber-400"][i]
              }
            >
              {n}
            </strong>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Tim Muse · {data.team.length} orang</h2>
        <button className="flex items-center gap-2 text-xs" onClick={() => reload((n) => n + 1)}>
          <RefreshCw size={14} /> Perbarui
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {data.team.map((p) => {
          const own = data.tasks.filter((t) => t.assignee === p.id && t.status !== "done");
          return (
            <button
              key={p.id}
              aria-pressed={pic === p.id}
              onClick={() => setPic(pic === p.id ? "" : p.id)}
              className={
                panel +
                " text-left transition hover:border-cyan-400/50 aria-pressed:border-cyan-400 aria-pressed:bg-cyan-400/5"
              }
            >
              <div className="flex items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-cyan-400/10 font-bold text-cyan-400">
                  {p.id.slice(0, 2).toUpperCase()}
                </span>
                <div>
                  <strong>{name(p.id)}</strong>
                  <p className="text-xs text-muted-foreground">{roles[p.id]?.[1]}</p>
                </div>
              </div>
              <div className="my-3 flex justify-between text-sm">
                <span>{own.length} aktif</span>
                <span className={own.some((t) => t.overdue) ? "text-rose-400" : ""}>
                  {own.filter((t) => t.overdue).length} terlambat
                </span>
              </div>
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <Clock3 size={12} /> API ·{" "}
                {p.last_used_at ? date(p.last_used_at) : "Belum digunakan"}
              </p>
            </button>
          );
        })}
      </div>
        </>
      )}
      {tab === "Tim & RACI" && (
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
      {tab === "Antrean per PIC" && (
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
          Ringkasan mengikuti filter. Kartu tim mencakup semua tugas. Waktu dalam WIB.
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
      {tab === "Approval" && (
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
      {tab === "Tim & RACI" && <TeamProfileEditor data={data} reload={() => reload((n) => n + 1)} />}
      {tab === "Handbook" && (
        <div className={panel + " space-y-2 text-sm"}>
          <h2 className="font-semibold">Handbook</h2>
          {[
            "BayTasks sumber kebenaran tunggal; AICC hanya referensi dan tidak dihapus sebelum merge terbukti + persetujuan Bayu.",
            "Satu tugas satu PIC; ganti PIC satu update atomik dan hasil/verifikasi lama dibersihkan server.",
            "Awaiting Approval hanya dibuka keputusan Bayu; PIC tidak melewati gate ini.",
            "Done hanya verifikasi non-PIC dengan hasil + bukti.",
            "Visibilitas per divisi ditegakkan server; konteks UNIMUS/KABYRA/PRIBADI tidak dicampur tanpa otorisasi.",
            "Dispatch ke Muse belum terintegrasi: status jujur Integration Required, pengiriman manual melalui Han.",
          ].map((line) => (
            <p key={line} className="border-t border-white/10 py-2">{line}</p>
          ))}
          <HandbookDownload />
        </div>
      )}
      {tab === "Aktivitas" && (
        <div className={panel + " space-y-3"}>
          <h2 className="font-semibold">Aktivitas</h2>
          <p className="text-sm text-muted-foreground">Tugas terbaru dari API BayTasks. Riwayat audit lengkap ada di detail tugas.</p>
          {activity.length > 0
            ? activity.map((a) => (
                <button key={a.id} onClick={() => select(a.task_id)} className="block w-full border-t border-white/10 py-2 text-left text-sm hover:text-cyan-400">
                  {date(a.created_at)} · {name(a.actor)} · {a.action} · #{a.task_id} {a.task_title ?? ""}
                </button>
              ))
            : [...data.tasks].sort((a, b) => b.id - a.id).slice(0, 40).map((t) => (
                <button key={t.id} onClick={() => select(t.id)} className="block w-full border-t border-white/10 py-2 text-left text-sm hover:text-cyan-400">
                  #{t.id} · {labels[t.status] ?? t.status} · {name(t.assignee)} · {t.title}
                </button>
              ))}
        </div>
      )}
      {tab === "Integrasi" && (
        <div className={panel + " space-y-3 text-sm"}>
          <h2 className="font-semibold">Integrasi</h2>
          <p>Dispatch: <strong className="text-amber-400">{data.dispatch ?? "integration_required"}</strong></p>
          <p className="text-muted-foreground">
            Web membaca API BayTasks langsung (polling 60 detik), sama sumbernya dengan Space.
            Endpoint: GET /owner/office, GET /owner/activity, GET /owner/tasks/:id, POST /owner/tasks/:id/decision.
          </p>
          <button className={field} onClick={exportJson}>Ekspor JSON referensi merge</button>
        </div>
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
        void act(() => officeAction(0, { action: "coordination_create", board_id: Number(board || data.boards?.[0]?.id),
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
          void act(() => officeAction(0, { action: "project_create", name: projectName }), "Project ditambah."); }}>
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

function HandbookDownload() {
  const [owner, setOwner] = useState("clover");
  const [msg, setMsg] = useState("");
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
      <select aria-label="Handbook divisi" className={field} value={owner} onChange={(e) => setOwner(e.target.value)}>
        {Object.keys(roles).map((id) => <option key={id} value={id}>{name(id)}</option>)}
      </select>
      <button className={field} onClick={() => void officeAction<{ filename: string; pdf_base64: string }>(0,
        { action: "handbook", owner }).then((r) => {
          const bytes = Uint8Array.from(atob(r.pdf_base64), (c) => c.charCodeAt(0));
          const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
          const a = document.createElement("a"); a.href = url; a.download = r.filename; a.click();
          URL.revokeObjectURL(url);
        }).catch((e) => setMsg(message(e)))}>
        Unduh Handbook PDF (tergerbang peran)
      </button>
      {msg && <span role="alert" className="text-rose-400">{msg}</span>}
    </div>
  );
}
