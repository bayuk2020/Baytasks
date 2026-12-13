/* eslint-disable prettier/prettier */
import { createFileRoute } from "@tanstack/react-router";
import { Check, Lightbulb, Loader2, RefreshCw, Search, Pencil, ArrowRight, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { kantorAiApi, type DaftarIde, type Ide, type StatusIde } from "@/lib/kantorAi/api";

export const Route = createFileRoute("/bank-ide")({
  head: () => ({
    meta: [
      { title: "Bank Ide — BayTasks" },
      {
        name: "description",
        content:
          "Ide yang ditangkap Sekretaris dan n8n. Tempat ide dibaca ulang, bukan tempat ide dikubur.",
      },
    ],
  }),
  component: BankIdePage,
});

/**
 * Papan tujuan "Jadikan tugas".
 *
 * Sengaja hanya dua, dan id-nya ditulis di sini apa adanya: sama dengan yang
 * dipakai Sekretaris di `config/kantor_ai.php` (D-073 BAGIAN 2). Daftar papan
 * penuh justru membuat ide nyasar ke papan yang tidak pernah dibuka.
 */
const PAPAN: { id: number; label: string }[] = [
  { id: 2, label: "Kerjaan" },
  { id: 4, label: "Personal" },
];

const TAB: { kode: StatusIde; label: string }[] = [
  { kode: "baru", label: "Baru" },
  { kode: "dipertimbangkan", label: "Dipertimbangkan" },
  { kode: "jadi_tugas", label: "Jadi tugas" },
  { kode: "arsip", label: "Arsip" },
];

const warnaStatus: Record<StatusIde, string> = {
  baru: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  dipertimbangkan: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  jadi_tugas: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  arsip: "bg-zinc-500/15 text-zinc-400 border-zinc-500/30",
};

function BankIdePage() {
  const [data, setData] = useState<DaftarIde | null>(null);
  const [status, setStatus] = useState<StatusIde>("baru");
  const [projectId, setProjectId] = useState<number | 0>(0);
  const [cari, setCari] = useState("");
  const [cariAktif, setCariAktif] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [kabar, setKabar] = useState<string | null>(null);
  const [sibuk, setSibuk] = useState<number | null>(null);
  const [edit, setEdit] = useState<Ide | null>(null);
  const [draf, setDraf] = useState({ text: "", category: "", next_action: "" });

  const muat = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const hasil = await kantorAiApi.ide({
        status,
        project_id: projectId || undefined,
        cari: cariAktif || undefined,
      });
      setData(hasil);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat Bank Ide.");
    } finally {
      setLoading(false);
    }
  }, [status, projectId, cariAktif]);

  useEffect(() => {
    void muat();
  }, [muat]);

  const ubahStatus = async (ide: Ide, baru: StatusIde) => {
    setSibuk(ide.id);
    setKabar(null);

    try {
      await kantorAiApi.simpanIde(ide.id, { status: baru });
      setKabar(`Ide #${ide.id} dipindah ke ${TAB.find((t) => t.kode === baru)?.label}.`);
      await muat();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengubah status.");
    } finally {
      setSibuk(null);
    }
  };

  const jadikanTugas = async (ide: Ide, boardId: number) => {
    setSibuk(ide.id);
    setKabar(null);

    try {
      const hasil = await kantorAiApi.jadikanTugas(ide.id, { board_id: boardId });
      setKabar(`Tugas #${hasil.task.id} dibuat di papan ${PAPAN.find((p) => p.id === boardId)?.label}: ${hasil.task.title}`);
      await muat();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal membuat tugas.");
    } finally {
      setSibuk(null);
    }
  };

  const simpanEdit = async () => {
    if (!edit) return;

    setSibuk(edit.id);

    try {
      await kantorAiApi.simpanIde(edit.id, {
        text: draf.text,
        category: draf.category || null,
        next_action: draf.next_action || null,
      });
      setKabar(`Ide #${edit.id} disimpan.`);
      setEdit(null);
      await muat();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan ide.");
    } finally {
      setSibuk(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-zinc-100">
            <Lightbulb className="h-6 w-6 text-amber-400" />
            Bank Ide
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Ide yang ditangkap Sekretaris dan n8n. Sebelum halaman ini, tabelnya hanya bisa diisi.
          </p>
        </div>

        <button
          onClick={() => void muat()}
          className="flex items-center gap-2 rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 hover:bg-zinc-800"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Muat ulang
        </button>
      </header>

      {error && (
        <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {kabar && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          <Check className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{kabar}</span>
        </div>
      )}

      {/* Tab status */}
      <div className="mb-4 flex flex-wrap gap-2">
        {TAB.map((t) => (
          <button
            key={t.kode}
            onClick={() => setStatus(t.kode)}
            className={`rounded-lg border px-3 py-1.5 text-sm transition ${
              status === t.kode
                ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
                : "border-zinc-700 text-zinc-400 hover:bg-zinc-800"
            }`}
          >
            {t.label}
            {data ? <span className="ml-2 text-xs opacity-70">{data.jumlah[t.kode]}</span> : null}
          </button>
        ))}
      </div>

      {/* Filter project + pencarian */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <select
          value={projectId}
          onChange={(e) => setProjectId(Number(e.target.value))}
          className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-200"
        >
          <option value={0}>Semua project</option>
          {(data?.project ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.code ? `${p.code} — ${p.name}` : p.name}
            </option>
          ))}
        </select>

        <div className="flex flex-1 items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2">
          <Search className="h-4 w-4 text-zinc-500" />
          <input
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") setCariAktif(cari.trim());
            }}
            placeholder="Cari isi ide, kategori, langkah pertama…"
            className="w-full bg-transparent text-sm text-zinc-200 outline-none placeholder:text-zinc-600"
          />
          {cariAktif && (
            <button
              onClick={() => {
                setCari("");
                setCariAktif("");
              }}
              className="text-zinc-500 hover:text-zinc-300"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {loading && !data ? (
        <div className="flex items-center gap-2 py-10 text-sm text-zinc-400">
          <Loader2 className="h-4 w-4 animate-spin" />
          Memuat…
        </div>
      ) : (data?.ide.length ?? 0) === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-700 px-6 py-10 text-center text-sm text-zinc-500">
          Tidak ada ide di sini.
          {cariAktif ? " Coba hapus pencariannya." : ""}
        </div>
      ) : (
        <ul className="space-y-3">
          {(data?.ide ?? []).map((ide) => (
            <li
              key={ide.id}
              className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="whitespace-pre-wrap text-sm text-zinc-100">{ide.text}</p>

                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    <span className={`rounded border px-2 py-0.5 ${warnaStatus[ide.status]}`}>
                      {TAB.find((t) => t.kode === ide.status)?.label}
                    </span>
                    {ide.category && (
                      <span className="rounded border border-zinc-700 px-2 py-0.5 text-zinc-400">
                        {ide.category}
                      </span>
                    )}
                    {ide.project && (
                      <span className="rounded border border-zinc-700 px-2 py-0.5 text-zinc-400">
                        {ide.project.name}
                      </span>
                    )}
                    <span className="text-zinc-600">#{ide.id}</span>
                    {ide.created_at && (
                      <span className="text-zinc-600">{ide.created_at.slice(0, 16).replace("T", " ")}</span>
                    )}
                  </div>

                  {ide.next_action && (
                    <p className="mt-2 text-xs text-zinc-400">
                      Langkah pertama: {ide.next_action}
                    </p>
                  )}
                </div>

                <button
                  onClick={() => {
                    setEdit(ide);
                    setDraf({
                      text: ide.text,
                      category: ide.category ?? "",
                      next_action: ide.next_action ?? "",
                    });
                  }}
                  className="shrink-0 rounded-lg border border-zinc-700 p-2 text-zinc-400 hover:bg-zinc-800"
                  title="Edit"
                >
                  <Pencil className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-zinc-800 pt-3">
                {ide.status !== "jadi_tugas" &&
                  PAPAN.map((p) => (
                    <button
                      key={p.id}
                      disabled={sibuk === ide.id}
                      onClick={() => void jadikanTugas(ide, p.id)}
                      className="flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                      Jadikan tugas — {p.label}
                    </button>
                  ))}

                {TAB.filter((t) => t.kode !== ide.status && t.kode !== "jadi_tugas").map((t) => (
                  <button
                    key={t.kode}
                    disabled={sibuk === ide.id}
                    onClick={() => void ubahStatus(ide, t.kode)}
                    className="rounded-lg border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-400 hover:bg-zinc-800 disabled:opacity-50"
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Penyunting */}
      {edit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-xl border border-zinc-700 bg-zinc-900 p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-zinc-100">Edit ide #{edit.id}</h2>
              <button onClick={() => setEdit(null)} className="text-zinc-500 hover:text-zinc-300">
                <X className="h-5 w-5" />
              </button>
            </div>

            <label className="mb-1 block text-xs text-zinc-400">Isi ide</label>
            <textarea
              value={draf.text}
              onChange={(e) => setDraf({ ...draf, text: e.target.value })}
              rows={5}
              className="mb-3 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-amber-500/50"
            />

            <label className="mb-1 block text-xs text-zinc-400">Kategori</label>
            <input
              value={draf.category}
              onChange={(e) => setDraf({ ...draf, category: e.target.value })}
              className="mb-3 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-amber-500/50"
            />

            <label className="mb-1 block text-xs text-zinc-400">Langkah pertama</label>
            <input
              value={draf.next_action}
              onChange={(e) => setDraf({ ...draf, next_action: e.target.value })}
              className="mb-5 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-amber-500/50"
            />

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setEdit(null)}
                className="rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 hover:bg-zinc-800"
              >
                Batal
              </button>
              <button
                disabled={draf.text.trim().length < 3 || sibuk === edit.id}
                onClick={() => void simpanEdit()}
                className="flex items-center gap-2 rounded-lg bg-amber-500/90 px-3 py-2 text-sm font-medium text-zinc-900 hover:bg-amber-400 disabled:opacity-50"
              >
                {sibuk === edit.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
