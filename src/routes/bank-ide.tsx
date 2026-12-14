/* eslint-disable prettier/prettier */
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  ExternalLink,
  Image as ImageIcon,
  Lightbulb,
  Link2,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  kantorAiApi,
  type DaftarIde,
  type Ide,
  type Lampiran,
  type ProjectRingkas,
  type StatusIde,
} from "@/lib/kantorAi/api";

export const Route = createFileRoute("/bank-ide")({
  head: () => ({
    meta: [
      { title: "Bank Ide — BayTasks" },
      {
        name: "description",
        content:
          "Ide yang ditangkap Sekretaris dan yang ditulis sendiri. Tempat ide dibaca ulang, bukan tempat ide dikubur.",
      },
    ],
  }),
  component: BankIdePage,
});

/**
 * WARNA DAN TEMA — baca ini sebelum menambah kelas warna di berkas ini.
 *
 * `dark:` TIDAK bisa dipakai di proyek ini. <html> selalu membawa class
 * "dark", dan mode terang hanya MENAMBAH class "light" di atasnya (lihat
 * SKRIP_TEMA_AWAL di routes/__root.tsx), jadi setiap `dark:...` ikut menyala
 * di mode terang. Aturannya:
 *
 *   - kelas biasa  = nilai untuk mode GELAP
 *   - `light:...`  = penggantinya untuk mode TERANG
 *
 * Untuk teks dan permukaan, pakai token (`text-foreground`,
 * `text-muted-foreground`, `bg-card`, `border-border`): keduanya sudah
 * berganti sendiri. Warna mentah hanya untuk aksen.
 */
const PAPAN: { id: number; label: string }[] = [
  { id: 2, label: "Kerjaan" },
  { id: 4, label: "Personal" },
];

const TAB: { nilai: StatusIde; label: string; aktif: string }[] = [
  {
    nilai: "baru",
    label: "Baru",
    aktif: "border-amber-500/50 bg-amber-500/15 text-amber-300 light:bg-amber-500/15 light:text-amber-800",
  },
  {
    nilai: "dipertimbangkan",
    label: "Dipertimbangkan",
    aktif: "border-sky-500/50 bg-sky-500/15 text-sky-300 light:bg-sky-500/15 light:text-sky-800",
  },
  {
    nilai: "jadi_tugas",
    label: "Jadi tugas",
    aktif:
      "border-emerald-500/50 bg-emerald-500/15 text-emerald-300 light:bg-emerald-500/15 light:text-emerald-800",
  },
  {
    nilai: "arsip",
    label: "Arsip",
    aktif: "border-border bg-foreground/10 text-foreground",
  },
];

const KOSONG: DaftarIde = {
  ide: [],
  jumlah: { baru: 0, dipertimbangkan: 0, jadi_tugas: 0, arsip: 0 },
  project: [],
};

/* ============================================================== utilitas */

/**
 * Pecah teks jadi potongan biasa dan tautan yang bisa diklik.
 *
 * Dikerjakan sendiri, bukan lewat `dangerouslySetInnerHTML`: isi ide bisa
 * datang dari pesan Telegram, dan menyuntikkan HTML dari sana ke halaman ini
 * sama dengan mengizinkan pengirim pesan menulis skrip di layar Bayu.
 */
function pecahTautan(teks: string): { tipe: "teks" | "tautan"; isi: string }[] {
  const pola = /(https?:\/\/[^\s<>"')]+)/g;
  const keping: { tipe: "teks" | "tautan"; isi: string }[] = [];
  let akhir = 0;

  for (const cocok of teks.matchAll(pola)) {
    const mulai = cocok.index ?? 0;
    if (mulai > akhir) keping.push({ tipe: "teks", isi: teks.slice(akhir, mulai) });
    keping.push({ tipe: "tautan", isi: cocok[0] });
    akhir = mulai + cocok[0].length;
  }

  if (akhir < teks.length) keping.push({ tipe: "teks", isi: teks.slice(akhir) });

  return keping.length ? keping : [{ tipe: "teks", isi: teks }];
}

function TeksBertautan({ teks }: { teks: string }) {
  return (
    <>
      {pecahTautan(teks).map((k, i) =>
        k.tipe === "tautan" ? (
          <a
            key={i}
            href={k.isi}
            target="_blank"
            rel="noreferrer noopener"
            className="break-all text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
          >
            {k.isi.replace(/^https?:\/\//, "")}
          </a>
        ) : (
          <span key={i}>{k.isi}</span>
        ),
      )}
    </>
  );
}

function tanggalPendek(iso: string | null): string {
  if (!iso) return "";

  const d = new Date(iso);

  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
}

/** Umur ide dalam hari — dipakai untuk menandai yang mulai berdebu. */
function umurHari(iso: string | null): number {
  if (!iso) return 0;

  const d = new Date(iso);

  return Number.isNaN(d.getTime()) ? 0 : Math.floor((Date.now() - d.getTime()) / 86_400_000);
}

/* ================================================================ halaman */

function BankIdePage() {
  const [data, setData] = useState<DaftarIde>(KOSONG);
  const [tab, setTab] = useState<StatusIde>("baru");
  const [project, setProject] = useState(0);
  const [cari, setCari] = useState("");
  const [cariAktif, setCariAktif] = useState("");
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState<string | null>(null);
  const [sunting, setSunting] = useState<Ide | null>(null);
  const [tulisBaru, setTulisBaru] = useState(false);
  const [gambarBesar, setGambarBesar] = useState<string | null>(null);

  const muat = useCallback(async () => {
    setMemuat(true);
    setGalat(null);

    try {
      setData(
        await kantorAiApi.ide({
          status: tab,
          project_id: project || undefined,
          cari: cariAktif || undefined,
        }),
      );
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Gagal memuat ide.");
    } finally {
      setMemuat(false);
    }
  }, [tab, project, cariAktif]);

  useEffect(() => {
    void muat();
  }, [muat]);

  const total = useMemo(
    () => Object.values(data.jumlah).reduce((a, b) => a + b, 0),
    [data.jumlah],
  );

  return (
    <div className="space-y-5">
      <Kepala
        total={total}
        baru={data.jumlah.baru}
        memuat={memuat}
        onMuat={() => void muat()}
        onTulis={() => setTulisBaru(true)}
      />

      {galat && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {galat}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {TAB.map((t) => (
          <button
            key={t.nilai}
            onClick={() => setTab(t.nilai)}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${
              tab === t.nilai
                ? t.aktif
                : "border-border bg-card text-muted-foreground hover:border-foreground/25 hover:text-foreground"
            }`}
          >
            {t.label}
            <span className="ml-2 text-xs opacity-70">{data.jumlah[t.nilai]}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <select
          value={project}
          onChange={(e) => setProject(Number(e.target.value))}
          className="rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground outline-none focus:border-primary/60"
        >
          <option value={0}>Semua project</option>
          {data.project.map((p: ProjectRingkas) => (
            <option key={p.id} value={p.id}>
              {p.emoji ? `${p.emoji} ` : ""}
              {p.name}
            </option>
          ))}
        </select>

        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") setCariAktif(cari.trim());
              if (e.key === "Escape") {
                setCari("");
                setCariAktif("");
              }
            }}
            placeholder="Cari isi ide, kategori, langkah pertama… lalu Enter"
            className="w-full rounded-xl border border-border bg-card py-2 pl-9 pr-9 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-primary/60"
          />
          {(cari || cariAktif) && (
            <button
              onClick={() => {
                setCari("");
                setCariAktif("");
              }}
              aria-label="Bersihkan pencarian"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {memuat ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-44 animate-pulse rounded-2xl border border-border bg-card" />
          ))}
        </div>
      ) : data.ide.length === 0 ? (
        <Kosong tab={tab} onTulis={() => setTulisBaru(true)} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {data.ide.map((ide) => (
            <Kartu
              key={ide.id}
              ide={ide}
              onBerubah={() => void muat()}
              onSunting={() => setSunting(ide)}
              onLihatGambar={setGambarBesar}
            />
          ))}
        </div>
      )}

      {(sunting || tulisBaru) && (
        <Modal
          ide={sunting}
          project={data.project}
          onTutup={() => {
            setSunting(null);
            setTulisBaru(false);
          }}
          onSimpan={() => {
            setSunting(null);
            setTulisBaru(false);
            void muat();
          }}
        />
      )}

      {gambarBesar && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6"
          onClick={() => setGambarBesar(null)}
        >
          <img
            src={gambarBesar}
            alt=""
            className="max-h-full max-w-full rounded-xl object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}

/* ================================================================= kepala */

function Kepala({
  total,
  baru,
  memuat,
  onMuat,
  onTulis,
}: {
  total: number;
  baru: number;
  memuat: boolean;
  onMuat: () => void;
  onTulis: () => void;
}) {
  return (
    <header className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-amber-500/10 via-card to-card p-6">
      <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-amber-400/15 blur-3xl" />

      <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Lightbulb className="h-6 w-6 text-amber-400 light:text-amber-600" />
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Bank Ide
            </h1>
          </div>

          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            {total === 0
              ? "Belum ada apa-apa di sini. Satu kalimat pun cukup untuk memulai."
              : baru > 0
                ? `${baru} ide menunggu dilihat. Pilih satu, jadikan tugas, selesai hari ini.`
                : `${total} ide tersimpan, tidak ada yang menggantung.`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onMuat}
            disabled={memuat}
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm text-muted-foreground transition hover:text-foreground disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${memuat ? "animate-spin" : ""}`} />
            Muat ulang
          </button>

          <button
            onClick={onTulis}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-3.5 py-2 text-sm font-semibold text-amber-950 transition hover:bg-amber-400"
          >
            <Plus className="h-4 w-4" />
            Ide baru
          </button>
        </div>
      </div>
    </header>
  );
}

function Kosong({ tab, onTulis }: { tab: StatusIde; onTulis: () => void }) {
  const pesan: Record<StatusIde, string> = {
    baru: "Tidak ada ide baru. Yang terpikir barusan — tulis sekarang, lima detik.",
    dipertimbangkan: "Belum ada yang sedang dipertimbangkan.",
    jadi_tugas: "Belum ada ide yang naik jadi tugas. Pilih satu dari tab Baru.",
    arsip: "Arsipnya masih kosong.",
  };

  return (
    <div className="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-14 text-center">
      <Sparkles className="mx-auto mb-3 h-7 w-7 text-amber-400/70 light:text-amber-600/70" />
      <p className="text-sm text-muted-foreground">{pesan[tab]}</p>
      <button
        onClick={onTulis}
        className="mt-4 inline-flex items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2 text-sm font-medium text-foreground transition hover:border-amber-500/50"
      >
        <Plus className="h-4 w-4" />
        Tulis ide
      </button>
    </div>
  );
}

/* ================================================================== kartu */

function Kartu({
  ide,
  onBerubah,
  onSunting,
  onLihatGambar,
}: {
  ide: Ide;
  onBerubah: () => void;
  onSunting: () => void;
  onLihatGambar: (url: string) => void;
}) {
  const [sibuk, setSibuk] = useState(false);
  const [pilihPapan, setPilihPapan] = useState(false);
  const [konfirmasiHapus, setKonfirmasiHapus] = useState(false);
  const [pesan, setPesan] = useState<string | null>(null);

  const gambar = ide.lampiran.filter((l) => l.jenis === "gambar");
  const tautan = ide.lampiran.filter((l) => l.jenis === "tautan");
  const umur = umurHari(ide.created_at);

  const jalankan = async (fn: () => Promise<unknown>) => {
    setSibuk(true);
    setPesan(null);

    try {
      await fn();
      onBerubah();
    } catch (e) {
      setPesan(e instanceof Error ? e.message : "Gagal.");
      setSibuk(false);
    }
  };

  const tombolKecil =
    "rounded-lg border border-border bg-muted px-2.5 py-1 text-xs text-muted-foreground transition hover:text-foreground disabled:opacity-50";

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-card transition hover:border-amber-500/40 hover:shadow-lg">
      {gambar.length > 0 && (
        <div className={`grid gap-px bg-border ${gambar.length > 1 ? "grid-cols-2" : ""}`}>
          {gambar.slice(0, 4).map((g) => (
            <button
              key={g.id}
              onClick={() => onLihatGambar(g.url)}
              className="relative aspect-video overflow-hidden bg-muted"
            >
              <img
                src={g.url}
                alt={g.judul ?? ""}
                loading="lazy"
                className="h-full w-full object-cover transition group-hover:scale-[1.02]"
              />
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {ide.project && (
              <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-muted-foreground">
                {ide.project.emoji ? `${ide.project.emoji} ` : ""}
                {ide.project.name}
              </span>
            )}
            {ide.category && (
              <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-amber-300 light:text-amber-800">
                {ide.category}
              </span>
            )}
          </div>

          <span className="shrink-0 text-xs text-muted-foreground" title={ide.created_at ?? ""}>
            {tanggalPendek(ide.created_at)}
          </span>
        </div>

        <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
          <TeksBertautan teks={ide.text} />
        </p>

        {ide.next_action && (
          <p className="rounded-lg border border-border bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">Langkah pertama: </span>
            <TeksBertautan teks={ide.next_action} />
          </p>
        )}

        {tautan.length > 0 && (
          <ul className="space-y-1">
            {tautan.map((t) => (
              <li key={t.id}>
                <a
                  href={t.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
                >
                  <ExternalLink className="h-3 w-3 shrink-0" />
                  <span className="break-all">{t.judul || t.url.replace(/^https?:\/\//, "")}</span>
                </a>
              </li>
            ))}
          </ul>
        )}

        {umur >= 14 && ide.status === "baru" && (
          <p className="text-xs text-amber-400 light:text-amber-700">
            Sudah {umur} hari di sini — kerjakan atau arsipkan.
          </p>
        )}

        {pesan && <p className="text-xs text-destructive">{pesan}</p>}

        <div className="mt-auto flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
          {pilihPapan ? (
            <>
              <span className="text-xs text-muted-foreground">Papan:</span>
              {PAPAN.map((p) => (
                <button
                  key={p.id}
                  disabled={sibuk}
                  onClick={() =>
                    void jalankan(() => kantorAiApi.jadikanTugas(ide.id, { board_id: p.id }))
                  }
                  className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20 light:text-emerald-800 disabled:opacity-50"
                >
                  {p.label}
                </button>
              ))}
              <button
                onClick={() => setPilihPapan(false)}
                className="rounded-lg px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
              >
                batal
              </button>
            </>
          ) : konfirmasiHapus ? (
            <>
              <span className="text-xs text-muted-foreground">Hapus permanen?</span>
              <button
                disabled={sibuk}
                onClick={() => void jalankan(() => kantorAiApi.hapusIde(ide.id))}
                className="rounded-lg border border-destructive/40 bg-destructive/10 px-2.5 py-1 text-xs font-medium text-destructive transition hover:bg-destructive/20 disabled:opacity-50"
              >
                Ya, hapus
              </button>
              <button
                onClick={() => setKonfirmasiHapus(false)}
                className="rounded-lg px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
              >
                batal
              </button>
            </>
          ) : (
            <>
              {ide.status !== "jadi_tugas" && (
                <button
                  onClick={() => setPilihPapan(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-muted px-2.5 py-1 text-xs font-medium text-foreground transition hover:border-emerald-500/50"
                >
                  <ArrowRight className="h-3 w-3" />
                  Jadikan tugas
                </button>
              )}

              {ide.status === "baru" && (
                <button
                  disabled={sibuk}
                  onClick={() =>
                    void jalankan(() => kantorAiApi.simpanIde(ide.id, { status: "dipertimbangkan" }))
                  }
                  className={tombolKecil}
                >
                  Pertimbangkan
                </button>
              )}

              {ide.status !== "arsip" ? (
                <button
                  disabled={sibuk}
                  onClick={() => void jalankan(() => kantorAiApi.simpanIde(ide.id, { status: "arsip" }))}
                  className={tombolKecil}
                >
                  Arsipkan
                </button>
              ) : (
                <button
                  disabled={sibuk}
                  onClick={() => void jalankan(() => kantorAiApi.simpanIde(ide.id, { status: "baru" }))}
                  className={tombolKecil}
                >
                  Kembalikan
                </button>
              )}

              <div className="ml-auto flex items-center gap-1">
                <button
                  onClick={onSunting}
                  aria-label="Sunting ide"
                  className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-accent hover:text-foreground"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => setKonfirmasiHapus(true)}
                  aria-label="Hapus ide"
                  className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </article>
  );
}

/* ================================================================== modal */

function Modal({
  ide,
  project,
  onTutup,
  onSimpan,
}: {
  ide: Ide | null;
  project: ProjectRingkas[];
  onTutup: () => void;
  onSimpan: () => void;
}) {
  const [text, setText] = useState(ide?.text ?? "");
  const [kategori, setKategori] = useState(ide?.category ?? "");
  const [langkah, setLangkah] = useState(ide?.next_action ?? "");
  const [projectId, setProjectId] = useState(ide?.project?.id ?? 0);
  const [lampiran, setLampiran] = useState<Lampiran[]>(ide?.lampiran ?? []);
  const [urlBaru, setUrlBaru] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const berkasRef = useRef<HTMLInputElement>(null);

  // Lampiran hanya bisa ditempel pada ide yang SUDAH punya id. Menyimpan
  // berkas untuk baris yang belum ada berarti harus membereskan berkas yatim
  // setiap kali modal ditutup tanpa disimpan.
  const bisaLampir = ide !== null;

  const kotak =
    "w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-primary/60";

  const simpan = async () => {
    if (text.trim().length < 3) {
      setGalat("Isi idenya minimal 3 huruf.");

      return;
    }

    setSibuk(true);
    setGalat(null);

    try {
      const isi = {
        text: text.trim(),
        category: kategori.trim() || null,
        next_action: langkah.trim() || null,
        project_id: projectId || null,
      };

      if (ide) await kantorAiApi.simpanIde(ide.id, isi);
      else await kantorAiApi.buatIde(isi);

      onSimpan();
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Gagal menyimpan.");
      setSibuk(false);
    }
  };

  const unggah = async (berkas: File) => {
    if (!ide) return;

    setSibuk(true);
    setGalat(null);

    try {
      setLampiran((await kantorAiApi.unggahGambar(ide.id, berkas)).ide.lampiran);
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Gagal mengunggah gambar.");
    } finally {
      setSibuk(false);
    }
  };

  const tambahTautan = async () => {
    if (!ide || !urlBaru.trim()) return;

    setSibuk(true);
    setGalat(null);

    try {
      setLampiran((await kantorAiApi.tambahTautan(ide.id, urlBaru.trim())).ide.lampiran);
      setUrlBaru("");
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Tautan tidak bisa ditambahkan.");
    } finally {
      setSibuk(false);
    }
  };

  const hapusLampiran = async (id: number) => {
    if (!ide) return;

    try {
      await kantorAiApi.hapusLampiran(ide.id, id);
      setLampiran((l) => l.filter((x) => x.id !== id));
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Gagal menghapus lampiran.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4 sm:p-8">
      <div className="w-full max-w-xl rounded-2xl border border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <h2 className="font-semibold text-foreground">{ide ? "Sunting ide" : "Ide baru"}</h2>
          <button
            onClick={onTutup}
            aria-label="Tutup"
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-muted-foreground">Idenya</span>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={4}
              autoFocus
              placeholder="Tulis apa adanya. Tempel link juga boleh — nanti otomatis bisa diklik."
              className={`${kotak} resize-y`}
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Kategori
              </span>
              <input
                value={kategori}
                onChange={(e) => setKategori(e.target.value)}
                placeholder="konten, produk, …"
                className={kotak}
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-muted-foreground">Project</span>
              <select
                value={projectId}
                onChange={(e) => setProjectId(Number(e.target.value))}
                className={kotak}
              >
                <option value={0}>Tanpa project</option>
                {project.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.emoji ? `${p.emoji} ` : ""}
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Langkah pertama <span className="opacity-70">(yang bisa dikerjakan 10 menit)</span>
            </span>
            <input
              value={langkah}
              onChange={(e) => setLangkah(e.target.value)}
              placeholder="misal: kumpulkan 5 referensi"
              className={kotak}
            />
          </label>

          <div className="rounded-xl border border-border bg-muted/40 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Gambar & tautan</span>
              {!bisaLampir && (
                <span className="text-xs text-muted-foreground">simpan dulu idenya</span>
              )}
            </div>

            {lampiran.length > 0 && (
              <ul className="mb-3 space-y-1.5">
                {lampiran.map((l) => (
                  <li
                    key={l.id}
                    className="flex items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5"
                  >
                    {l.jenis === "gambar" ? (
                      <img src={l.url} alt="" className="h-8 w-8 rounded object-cover" />
                    ) : (
                      <Link2 className="h-4 w-4 shrink-0 text-primary" />
                    )}

                    <a
                      href={l.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="flex-1 truncate text-xs text-primary hover:underline"
                    >
                      {l.judul || l.url.replace(/^https?:\/\//, "")}
                    </a>

                    <button
                      onClick={() => void hapusLampiran(l.id)}
                      aria-label="Hapus lampiran"
                      className="rounded p-1 text-muted-foreground hover:text-destructive"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={berkasRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void unggah(f);
                  e.target.value = "";
                }}
              />

              <button
                disabled={!bisaLampir || sibuk}
                onClick={() => berkasRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground transition hover:border-primary/50 disabled:opacity-40"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                Unggah gambar
              </button>

              <div className="flex min-w-[200px] flex-1 items-center gap-1.5">
                <input
                  value={urlBaru}
                  onChange={(e) => setUrlBaru(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void tambahTautan();
                  }}
                  disabled={!bisaLampir}
                  placeholder="https://… lalu Enter"
                  className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground outline-none placeholder:text-muted-foreground focus:border-primary/60 disabled:opacity-40"
                />
                <button
                  disabled={!bisaLampir || sibuk || !urlBaru.trim()}
                  onClick={() => void tambahTautan()}
                  aria-label="Tambah tautan"
                  className="rounded-lg border border-border bg-card p-1.5 text-muted-foreground transition hover:text-foreground disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {galat && <p className="text-xs text-destructive">{galat}</p>}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-3.5">
          <button
            onClick={onTutup}
            className="rounded-xl px-3.5 py-2 text-sm text-muted-foreground transition hover:text-foreground"
          >
            Tutup
          </button>
          <button
            disabled={sibuk}
            onClick={() => void simpan()}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-amber-950 transition hover:bg-amber-400 disabled:opacity-50"
          >
            {sibuk ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            Simpan
          </button>
        </div>
      </div>
    </div>
  );
}
