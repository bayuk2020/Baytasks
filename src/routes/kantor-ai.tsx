/* eslint-disable prettier/prettier */
import { createFileRoute } from "@tanstack/react-router";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Bot,
  Check,
  Clock,
  Cpu,
  DollarSign,
  Inbox,
  Loader2,
  RefreshCw,
  Wrench,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  kantorAiApi,
  type Approval,
  type Job,
  type Karyawan,
  type Ringkasan,
} from "@/lib/kantorAi/api";

export const Route = createFileRoute("/kantor-ai")({
  head: () => ({
    meta: [
      { title: "Kantor AI — BayTasks" },
      {
        name: "description",
        content: "Layar pantau karyawan AI: kartu karyawan, antrian job, inbox approval, biaya hari ini.",
      },
    ],
  }),
  component: KantorAiPage,
});

/** Sekali semenit. Job dikerjakan n8n di luar halaman ini, jadi layar harus menyusul sendiri. */
const POLL_MS = 60_000;

function KantorAiPage() {
  const [karyawan, setKaryawan] = useState<Karyawan[]>([]);
  const [ringkasan, setRingkasan] = useState<Ringkasan | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [memuatUlang, setMemuatUlang] = useState(false);

  // Saringan antrian. Perlu ada: ringkasan bisa berkata "job terbuka 3"
  // sementara 40 baris terbaru semuanya `done`, karena yang macet justru job
  // LAMA. Tanpa saringan ini angka di atas tidak bisa ditelusuri ke barisnya.
  const [hanyaTerbuka, setHanyaTerbuka] = useState(false);

  // Baris approval yang sedang dikirim. Tombolnya dimatikan supaya satu
  // keputusan tidak terkirim dua kali dari layar yang sama.
  const [mengirim, setMengirim] = useState<number | null>(null);
  const [kabar, setKabar] = useState<{ nada: "ok" | "kalah" | "gagal"; teks: string } | null>(null);

  const muat = useCallback(async (halus = false, terbukaSaja = false) => {
    if (halus) setMemuatUlang(true);

    try {
      // Tiga permintaan sekaligus: halaman ini satu layar, jadi tidak ada
      // gunanya menunggu berurutan.
      const [k, j, a] = await Promise.all([
        kantorAiApi.karyawan(),
        kantorAiApi.jobs(terbukaSaja ? "terbuka" : undefined),
        kantorAiApi.approvals("pending"),
      ]);

      setKaryawan(k.karyawan ?? []);
      setRingkasan(k.ringkasan ?? null);
      setJobs(j.jobs ?? []);
      setApprovals(a.approvals ?? []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat Kantor AI.");
    } finally {
      setLoading(false);
      setMemuatUlang(false);
    }
  }, []);

  useEffect(() => {
    void muat(false, hanyaTerbuka);

    const t = setInterval(() => void muat(true, hanyaTerbuka), POLL_MS);

    return () => clearInterval(t);
  }, [muat, hanyaTerbuka]);

  const putuskan = async (id: number, keputusan: "setuju" | "tolak") => {
    setMengirim(id);
    setKabar(null);

    try {
      const hasil = await kantorAiApi.putuskan(id, keputusan);

      setKabar({
        nada: hasil.menang ? "ok" : "kalah",
        teks: hasil.pesan || (hasil.menang ? "Terkirim." : "Sudah diputuskan di pintu lain."),
      });
    } catch (err) {
      // 409 = pintu Telegram menang. Itu bukan error yang perlu ditakuti;
      // itu justru aturan "yang pertama menang" yang sedang bekerja.
      const status = (err as { status?: number }).status;

      setKabar({
        nada: status === 409 ? "kalah" : "gagal",
        teks: err instanceof Error ? err.message : "Gagal mengirim keputusan.",
      });
    } finally {
      setMengirim(null);
      await muat(true, hanyaTerbuka);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-3 p-10 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
        Memuat Kantor AI…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* HEADER + RINGKASAN HARI INI */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-3xl border border-cyan-500/10 bg-gradient-to-br from-cyan-500/[0.04] via-background to-blue-500/[0.03] p-6 shadow-[0_0_50px_rgba(34,211,238,0.06)]"
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(34,211,238,0.08),transparent_35%)] pointer-events-none" />
        <div className="relative z-10">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight heading-gradient">Kantor AI</h1>
                <Bot className="h-5 w-5 text-[var(--neon)]" />
              </div>
              <p className="text-sm text-muted-foreground mt-1">
                Karyawan AI bekerja di n8n; semua datanya di sini. Angka hari ini pakai zona WIB.
              </p>
            </div>

            <button
              onClick={() => void muat(true, hanyaTerbuka)}
              className="flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs text-muted-foreground hover:text-foreground hover:border-cyan-400/30 transition"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${memuatUlang ? "animate-spin" : ""}`} />
              Muat ulang
            </button>
          </div>

          {ringkasan && (
            <div className="mt-5 grid grid-cols-2 lg:grid-cols-5 gap-3">
              <Angka label="Job hari ini" nilai={String(ringkasan.job_hari_ini)} />
              <Angka
                label="Job gagal"
                nilai={String(ringkasan.job_gagal_hari_ini)}
                nada={ringkasan.job_gagal_hari_ini > 0 ? "merah" : undefined}
              />
              <Angka label="Job terbuka" nilai={String(ringkasan.job_terbuka)} />
              <Angka
                label="Approval menunggu"
                nilai={String(ringkasan.approval_pending)}
                nada={ringkasan.approval_pending > 0 ? "kuning" : undefined}
              />
              <Angka
                label={`Biaya hari ini / $${ringkasan.anggaran_harian}`}
                nilai={rupiahDolar(ringkasan.biaya_hari_ini)}
                nada={
                  ringkasan.anggaran_persen !== null && ringkasan.anggaran_persen >= 80 ? "merah" : undefined
                }
                catatan={ringkasan.anggaran_persen !== null ? `${ringkasan.anggaran_persen}% anggaran` : undefined}
              />
            </div>
          )}
        </div>
      </motion.div>

      {error && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-500/20 bg-rose-500/[0.04] p-4 text-sm text-rose-300 light:text-rose-700">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
          <div>{error}</div>
        </div>
      )}

      {/* INBOX APPROVAL — paling atas karena ini satu-satunya yang menunggu Bayu */}
      <section className="glass rounded-2xl border border-white/5 p-5">
        <div className="flex items-center gap-2 mb-1">
          <Inbox className="h-4 w-4 text-[var(--neon)]" />
          <h2 className="font-semibold">Inbox approval</h2>
          <span className="text-xs text-muted-foreground">
            pintu kedua — tombol Telegram tetap jalan, yang pertama menekan menang
          </span>
        </div>

        {kabar && (
          <div
            className={`mt-3 rounded-xl border p-3 text-sm ${
              kabar.nada === "ok"
                ? "border-emerald-500/20 bg-emerald-500/[0.05] text-emerald-300 light:text-emerald-700"
                : kabar.nada === "kalah"
                  ? "border-amber-500/20 bg-amber-500/[0.05] text-amber-300 light:text-amber-700"
                  : "border-rose-500/20 bg-rose-500/[0.05] text-rose-300 light:text-rose-700"
            }`}
          >
            <pre className="whitespace-pre-wrap font-sans">{kabar.teks}</pre>
          </div>
        )}

        {approvals.length === 0 ? (
          <p className="text-sm text-muted-foreground mt-3">Tidak ada yang menunggu keputusan.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {approvals.map((a) => (
              <div
                key={a.id}
                className="rounded-xl border border-amber-500/15 bg-amber-500/[0.03] p-4 flex flex-col sm:flex-row sm:items-center gap-3"
              >
                <div className="flex-1 min-w-0">
                  <div className="font-medium">{a.summary}</div>
                  <div className="text-xs text-muted-foreground mt-1 flex flex-wrap gap-x-3 gap-y-1">
                    <span>#{a.id}</span>
                    <span>job #{a.job_id}</span>
                    {a.karyawan && <span>{a.karyawan.name}</span>}
                    <span className={a.sisa_jam !== null && a.sisa_jam <= 6 ? "text-rose-300 light:text-rose-700" : ""}>
                      {a.sisa_jam === null ? "tanpa kedaluwarsa" : `sisa ${a.sisa_jam} jam`}
                    </span>
                  </div>
                  {typeof a.payload?.isi === "string" && (
                    <div className="mt-2 rounded-lg bg-black/20 p-2 text-xs text-muted-foreground whitespace-pre-wrap">
                      {a.payload.isi}
                    </div>
                  )}
                </div>

                <div className="flex gap-2 shrink-0">
                  <button
                    disabled={mengirim === a.id}
                    onClick={() => void putuskan(a.id, "setuju")}
                    className="flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300 light:text-emerald-700 hover:bg-emerald-500/20 disabled:opacity-40 transition"
                  >
                    {mengirim === a.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    Setuju
                  </button>
                  <button
                    disabled={mengirim === a.id}
                    onClick={() => void putuskan(a.id, "tolak")}
                    className="flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300 light:text-rose-700 hover:bg-rose-500/20 disabled:opacity-40 transition"
                  >
                    <X className="h-3.5 w-3.5" />
                    Tolak
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* KARTU KARYAWAN */}
      <section>
        <div className="flex items-center gap-2 mb-3">
          <Cpu className="h-4 w-4 text-[var(--neon)]" />
          <h2 className="font-semibold">Karyawan</h2>
        </div>

        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {karyawan.map((k) => (
            <div
              key={k.code}
              className={`glass rounded-2xl border p-4 ${
                k.is_active ? "border-cyan-400/15" : "border-white/5 opacity-60"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold">{k.name}</div>
                  <div className="text-xs text-muted-foreground">{k.code}</div>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] uppercase tracking-wide ${
                    k.is_active
                      ? "bg-emerald-500/15 text-emerald-300 light:text-emerald-700"
                      : "bg-white/5 text-muted-foreground"
                  }`}
                >
                  {k.is_active ? "aktif" : "nonaktif"}
                </span>
              </div>

              {k.role && <p className="text-xs text-muted-foreground mt-2 line-clamp-2">{k.role}</p>}

              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-black/20 p-2">
                  <div className="text-muted-foreground">Job hari ini</div>
                  <div className="font-mono mt-0.5">
                    {k.job_hari_ini}
                    <span className="text-muted-foreground"> / {k.limit_harian}</span>
                    {k.limit_tercapai && <span className="text-rose-300 light:text-rose-700 ml-1">limit</span>}
                  </div>
                </div>
                <div className="rounded-lg bg-black/20 p-2">
                  <div className="text-muted-foreground">Biaya hari ini</div>
                  <div className="font-mono mt-0.5">{rupiahDolar(k.biaya_hari_ini)}</div>
                </div>
              </div>

              <div className="mt-2 text-xs text-muted-foreground space-y-1">
                <div className="flex items-center gap-1.5">
                  <Cpu className="h-3 w-3" />
                  <span className="font-mono truncate">{k.rantai.join(" → ") || k.model || "—"}</span>
                </div>
                {k.cache_persen !== null && (
                  <div className="flex items-center gap-1.5">
                    <DollarSign className="h-3 w-3" />
                    cache {k.cache_persen}% dari token masukan
                  </div>
                )}
                {k.job_gagal_hari_ini > 0 && (
                  <div className="flex items-center gap-1.5 text-rose-300 light:text-rose-700">
                    <AlertTriangle className="h-3 w-3" />
                    {k.job_gagal_hari_ini} job gagal hari ini
                  </div>
                )}
                {k.terakhir_bekerja && (
                  <div className="flex items-center gap-1.5">
                    <Clock className="h-3 w-3" />
                    terakhir {waktuSingkat(k.terakhir_bekerja)}
                  </div>
                )}
              </div>

              {k.alat.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {k.alat.map((a) => (
                    <span
                      key={a.kode}
                      title={a.kode}
                      className="flex items-center gap-1 rounded-md bg-cyan-500/10 px-1.5 py-0.5 text-[10px] text-cyan-200 light:text-cyan-800"
                    >
                      <Wrench className="h-2.5 w-2.5" />
                      {a.label}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* ANTRIAN JOB */}
      <section className="glass rounded-2xl border border-white/5 p-5">
        <div className="flex items-center gap-2 mb-3">
          <Clock className="h-4 w-4 text-[var(--neon)]" />
          <h2 className="font-semibold">Antrian job</h2>
          <span className="text-xs text-muted-foreground">
            {jobs.length} {hanyaTerbuka ? "yang belum selesai" : "terbaru"}
          </span>

          <button
            onClick={() => setHanyaTerbuka((v) => !v)}
            className={`ml-auto rounded-lg border px-2.5 py-1 text-xs transition ${
              hanyaTerbuka
                ? "border-cyan-400/40 bg-cyan-500/10 text-cyan-200 light:text-cyan-800"
                : "border-white/10 text-muted-foreground hover:text-foreground"
            }`}
          >
            {hanyaTerbuka ? "Tampilkan semua" : "Hanya yang belum selesai"}
          </button>
        </div>

        {jobs.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {hanyaTerbuka ? "Tidak ada job yang menggantung." : "Belum ada job."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground border-b border-white/5">
                  <th className="py-2 pr-3 font-medium">#</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 pr-3 font-medium">Karyawan</th>
                  <th className="py-2 pr-3 font-medium">Pesan</th>
                  <th className="py-2 pr-3 font-medium">Hasil</th>
                  <th className="py-2 pr-3 font-medium text-right">Biaya</th>
                  <th className="py-2 pr-3 font-medium text-right">Durasi</th>
                  <th className="py-2 font-medium">Waktu</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((j) => (
                  <tr key={j.id} className="border-b border-white/[0.03] last:border-0 align-top">
                    <td className="py-2 pr-3 font-mono text-xs text-muted-foreground">
                      {j.id}
                      {j.parent_job_id && (
                        <div className="text-[10px]" title="job serah terima">
                          ← {j.parent_job_id}
                        </div>
                      )}
                    </td>
                    <td className="py-2 pr-3">
                      <LencanaStatus status={j.status} terbuka={j.terbuka} />
                      {j.error && (
                        <div className="text-[10px] text-rose-300 light:text-rose-700 mt-1 max-w-[18rem] line-clamp-2" title={j.error}>
                          {j.error}
                        </div>
                      )}
                    </td>
                    <td className="py-2 pr-3 text-xs">{j.karyawan?.name ?? "—"}</td>
                    <td className="py-2 pr-3 text-xs max-w-[16rem]">
                      <div className="line-clamp-2">{j.pesan || "—"}</div>
                      <div className="text-[10px] text-muted-foreground mt-0.5">{j.source}</div>
                    </td>
                    <td className="py-2 pr-3 text-xs max-w-[14rem]">
                      <div className="line-clamp-2">{j.ringkas || "—"}</div>
                    </td>
                    <td className="py-2 pr-3 text-right font-mono text-xs">
                      {j.biaya === null ? "—" : rupiahDolar(j.biaya)}
                      {j.tarif && <div className="text-[10px] text-muted-foreground">{j.tarif}</div>}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono text-xs">
                      {j.durasi_ms === null ? "—" : `${(j.durasi_ms / 1000).toFixed(1)}s`}
                    </td>
                    <td className="py-2 text-xs text-muted-foreground whitespace-nowrap">
                      {waktuSingkat(j.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

// =====================================================================
// POTONGAN KECIL
// =====================================================================

function Angka({
  label,
  nilai,
  nada,
  catatan,
}: {
  label: string;
  nilai: string;
  nada?: "merah" | "kuning";
  catatan?: string;
}) {
  return (
    <div className="rounded-xl border border-white/5 bg-black/20 p-3">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div
        className={`mt-1 font-mono text-lg ${
          nada === "merah" ? "text-rose-300 light:text-rose-700" : nada === "kuning" ? "text-amber-300 light:text-amber-700" : ""
        }`}
      >
        {nilai}
      </div>
      {catatan && <div className="text-[10px] text-muted-foreground">{catatan}</div>}
    </div>
  );
}

const WARNA_STATUS: Record<string, string> = {
  queued: "bg-white/5 text-muted-foreground",
  running: "bg-cyan-500/15 text-cyan-300 light:text-cyan-700",
  waiting_input: "bg-amber-500/15 text-amber-300 light:text-amber-700",
  waiting_approval: "bg-amber-500/15 text-amber-300 light:text-amber-700",
  done: "bg-emerald-500/15 text-emerald-300 light:text-emerald-700",
  failed: "bg-rose-500/15 text-rose-300 light:text-rose-700",
  expired: "bg-rose-500/10 text-rose-300 light:text-rose-700/70",
  cancelled: "bg-white/5 text-muted-foreground",
};

function LencanaStatus({ status, terbuka }: { status: string; terbuka: boolean }) {
  return (
    <span
      className={`inline-block rounded-md px-1.5 py-0.5 text-[10px] whitespace-nowrap ${
        WARNA_STATUS[status] ?? "bg-white/5 text-muted-foreground"
      }`}
      title={terbuka ? "belum selesai" : "sudah selesai"}
    >
      {status}
    </span>
  );
}

/** Biaya LLM hitungannya pecahan sen, jadi 2 desimal akan selalu tampil $0.00. */
function rupiahDolar(n: number): string {
  if (n === 0) return "$0";

  return n < 0.01 ? `$${n.toFixed(6)}` : `$${n.toFixed(4)}`;
}

function waktuSingkat(iso: string | null): string {
  if (!iso) return "—";

  const d = new Date(iso);

  if (Number.isNaN(d.getTime())) return "—";

  return d.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });
}
