import { useEffect, useRef, useState } from "react";
import { ArrowRight, Clock3, LockKeyhole, RefreshCw, X } from "lucide-react";

const api =
  import.meta.env.VITE_BAYTASKS_V1_URL ||
  (import.meta.env.DEV ? "http://127.0.0.1:8000/api/v1" : "/api/v1");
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
};
type Office = { team: { id: string; last_used_at: string | null }[]; tasks: Task[] };
type Detail = {
  id: number;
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
    : "—";
const name = (s: string | null) => (s ? (roles[s]?.[0] ?? s) : "Tanpa PIC");

async function request<T>(token: string, path: string, data?: object): Promise<T> {
  const res = await fetch(api + path, { credentials: "include",
    method: data ? "POST" : "GET",
    headers: {
      Accept: "application/json",
      Authorization: "Bearer " + token,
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
        ? "Akses Bayu diperlukan. Periksa token atau masa berlakunya."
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
  const [token, setToken] = useState("");
  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="heading-gradient text-3xl font-bold">Kantor AI</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            BayTasks · Pengiriman ke Muse masih manual melalui Han
          </p>
        </div>
        {token && (
          <button className={field} onClick={() => setToken("")}>
            Kunci halaman
          </button>
        )}
      </header>
      {token ? (
        <Dashboard token={token} />
      ) : (
        <form
          method="post"
          className={panel + " mx-auto max-w-lg space-y-4 sm:p-7"}
          onSubmit={(e) => {
            e.preventDefault();
            setToken(String(new FormData(e.currentTarget).get("key")).trim());
          }}
        >
          <LockKeyhole className="text-cyan-400" />
          <h2 className="text-lg font-semibold">Akses pribadi Bayu</h2>
          <label className="block text-sm">
            Token pemilik • berlaku 30 menit
            <input
              className={field + " mt-2 w-full"}
              type="password"
              required
              name="key"
              autoComplete="off"
              placeholder="Masukkan token sementara"
            />
          </label>
          <p className="text-xs text-muted-foreground">
            Buat di terminal backend dengan <code>php artisan muse:token create bayu</code>. Token
            hanya disimpan di memori halaman.
          </p>
          <button className={active}>Buka dashboard</button>
        </form>
      )}
    </section>
  );
}

function Dashboard({ token }: { token: string }) {
  const [data, setData] = useState<Office>();
  const [error, setError] = useState("");
  const [refresh, reload] = useState(0);
  const [pic, setPic] = useState("");
  const [context, setContext] = useState("");
  const [status, setStatus] = useState("");
  const [late, setLate] = useState(false);
  const [selected, select] = useState<number>();
  const [limit, setLimit] = useState(40);
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const value = await request<Office>(token, "/office");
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
  }, [token, refresh]);
  if (!data)
    return (
      <div role="status" className={panel}>
        {error || "Memuat data BayTasks…"}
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
  return (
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
                {t.context} · {t.board} · {t.priority} {!t.managed && "· Kanban lama"}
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
      {selected !== undefined && (
        <TaskDetail
          token={token}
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
  token,
  id,
  close,
  changed,
}: {
  token: string;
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
    void request<Detail>(token, "/tasks/" + id)
      .then((t) => {
        if (alive) setTask(t);
      })
      .catch((e) => {
        if (alive) setError(message(e));
      });
    return () => {
      alive = false;
    };
  }, [token, id]);
  async function decide(decision: string) {
    setBusy(true);
    try {
      await request(token, "/tasks/" + id + "/decision", {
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
              <p className="whitespace-pre-wrap">{v || "—"}</p>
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
        !error && "Memuat detail…"
      )}
    </dialog>
  );
}
