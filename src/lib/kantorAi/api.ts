/* eslint-disable prettier/prettier */
/**
 * Klien API halaman "Kantor AI".
 *
 * Pola request-nya disengaja sama dengan src/lib/finance/api.ts: origin di
 * balik Cloudflare Tunnel sesekali membalas 502/503/504 atau menggantung, dan
 * tanpa timeout fetch() browser menunggu tanpa batas — itu yang membuat satu
 * modul bisa "loading" selamanya tanpa pesan error apa pun.
 */
const API = "https://api.kabyra.my.id/api/kantor-ai";

const REQUEST_TIMEOUT_MS = 20_000;
const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);
const MAX_RETRIES = 2;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class KantorAiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "KantorAiError";
  }
}

async function readError(res: Response): Promise<KantorAiError> {
  const text = await res.text().catch(() => "");

  try {
    const parsed = JSON.parse(text) as { message?: string; pesan?: string; errors?: Record<string, string[]> };
    const validasi = parsed.errors ? Object.values(parsed.errors).flat()[0] : undefined;
    return new KantorAiError(
      parsed.pesan || validasi || parsed.message || `API ERROR (${res.status})`,
      res.status,
    );
  } catch {
    const fallback =
      res.status === 502 || res.status === 503 || res.status === 504
        ? "Server API sedang tidak merespons. Coba lagi sebentar."
        : `API ERROR (${res.status})`;
    return new KantorAiError(text && text.length < 200 ? text : fallback, res.status);
  }
}

async function request<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const method = (options?.method || "GET").toUpperCase();
  // Hanya GET yang di-retry. Keputusan approval TIDAK idempoten: mengulangnya
  // bisa membuat pintu kedua kalah hanya karena jaringan goyang.
  const retries = method === "GET" ? MAX_RETRIES : 0;

  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      // Unggahan berkas TIDAK boleh membawa Content-Type buatan kita: kalau
      // header itu ada, browser tidak menulis boundary multipart-nya sendiri
      // dan Laravel menerima body kosong tanpa satu pun pesan error.
      const kirimBerkas = typeof FormData !== "undefined" && options?.body instanceof FormData;

      const res = await fetch(`${API}${endpoint}`, {
        ...options,
        signal: controller.signal,
        headers: kirimBerkas
          ? { Accept: "application/json" }
          : { "Content-Type": "application/json", Accept: "application/json", ...(options?.headers || {}) },
      });

      if (!res.ok) {
        const error = await readError(res);

        // 409 BUKAN kegagalan yang perlu diulang: artinya pintu lain sudah
        // memutuskan lebih dulu. Pemanggil yang menampilkannya.
        if (attempt < retries && RETRYABLE_STATUS.has(res.status)) {
          lastError = error;
          await sleep(400 * 2 ** attempt);
          continue;
        }

        throw error;
      }

      return (await res.json()) as T;
    } catch (error) {
      if (error instanceof KantorAiError && !RETRYABLE_STATUS.has(error.status ?? 0)) {
        throw error;
      }

      lastError = error;

      const isAbort = error instanceof DOMException && error.name === "AbortError";

      if (attempt >= retries) {
        if (isAbort) {
          throw new KantorAiError(`Request ke ${endpoint} timeout setelah ${REQUEST_TIMEOUT_MS / 1000}s.`);
        }

        throw error instanceof Error ? error : new KantorAiError("API ERROR");
      }

      await sleep(400 * 2 ** attempt);
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError instanceof Error ? lastError : new KantorAiError("API ERROR");
}

// =====================================================================
// BENTUK DATA
// =====================================================================

export type AlatKaryawan = { kode: string; label: string };

export type Karyawan = {
  code: string;
  name: string;
  role: string | null;
  is_active: boolean;
  model: string | null;
  rantai: string[];
  thinking: boolean;
  alat: AlatKaryawan[];
  job_hari_ini: number;
  job_gagal_hari_ini: number;
  limit_harian: number;
  limit_tercapai: boolean;
  biaya_hari_ini: number;
  cache_persen: number | null;
  terakhir_bekerja: string | null;
};

export type Ringkasan = {
  job_hari_ini: number;
  job_gagal_hari_ini: number;
  biaya_hari_ini: number;
  anggaran_harian: number;
  anggaran_persen: number | null;
  job_terbuka: number;
  approval_pending: number;
};

export type Job = {
  id: number;
  parent_job_id: number | null;
  karyawan: { code: string; name: string } | null;
  status: string;
  terbuka: boolean;
  source: string | null;
  pesan: string;
  ringkas: string;
  model: string | null;
  provider: string | null;
  biaya: number | null;
  tarif: string | null;
  durasi_ms: number | null;
  percobaan: number | null;
  dispatch_count: number | null;
  error: string | null;
  scheduled_at: string | null;
  created_at: string | null;
};

export type Approval = {
  id: number;
  job_id: number;
  summary: string;
  payload: Record<string, unknown>;
  status: string;
  decided_via: string | null;
  decided_at: string | null;
  expires_at: string | null;
  sisa_jam: number | null;
  created_at: string | null;
  karyawan: { code: string; name: string } | null;
  job_status: string | null;
  job_terbuka: boolean;
};

export type HasilKeputusan = {
  success: boolean;
  menang: boolean;
  pesan: string;
  status: string;
};

/**
 * Katalog dua tingkat (D-072). `fakta` adalah satu-satunya sumber klaim yang
 * boleh ditulis Designer dan Publisher; kosong berarti mereka menulis tanpa
 * klaim sama sekali, bukan berarti boleh mengarang.
 */
export type Produk = {
  id: number;
  brand_id: number;
  nama: string;
  slug: string;
  kategori: string | null;
  fakta: string[];
  harga: string | null;
  target: string | null;
  cta: string | null;
  alias: string[];
  is_active: boolean;
};

export type Brand = {
  id: number;
  nama: string;
  slug: string;
  akun_sosmed: Record<string, string>;
  gaya_bahasa: string | null;
  warna: Record<string, string>;
  font: string | null;
  contoh_caption: string[];
  larangan: string[];
  is_active: boolean;
  produk: Produk[];
};

/**
 * Bank Ide (D-073 BAGIAN 4).
 *
 * `status` di sini istilah layar ("baru", "dipertimbangkan", "jadi_tugas",
 * "arsip"), bukan nilai yang tersimpan di kolom `ideas.status`. Pemetaannya
 * ada di BankIdeController: tabelnya tabel lama berisi data lama, dan
 * mengubah isinya berarti ALTER tabel lama (dilarang, D-057).
 */
export type StatusIde = "baru" | "dipertimbangkan" | "jadi_tugas" | "arsip";

export type Lampiran = {
  id: number;
  jenis: "gambar" | "tautan";
  url: string;
  judul: string | null;
};

export type Ide = {
  id: number;
  text: string;
  category: string | null;
  next_action: string | null;
  status: StatusIde;
  project: { id: number; name: string; emoji?: string | null } | null;
  lampiran: Lampiran[];
  created_at: string | null;
};

/**
 * `projects` TIDAK punya kolom `code` -- versi pertama halaman ini memintanya
 * dan setiap pembukaan berakhir 500 (terukur 14 Des 2026).
 */
export type ProjectRingkas = { id: number; name: string; emoji: string | null };

export type DaftarIde = {
  ide: Ide[];
  jumlah: Record<StatusIde, number>;
  project: ProjectRingkas[];
};

export const kantorAiApi = {
  ide: (filter?: { status?: StatusIde; project_id?: number; cari?: string }) => {
    const q = new URLSearchParams();
    if (filter?.status) q.set("status", filter.status);
    if (filter?.project_id) q.set("project_id", String(filter.project_id));
    if (filter?.cari) q.set("cari", filter.cari);
    const ekor = q.toString();

    return request<DaftarIde>(ekor ? `/ide?${ekor}` : "/ide");
  },

  buatIde: (data: { text: string; category?: string | null; next_action?: string | null; project_id?: number | null; status?: StatusIde }) =>
    request<{ ide: Ide }>("/ide", { method: "POST", body: JSON.stringify(data) }),

  simpanIde: (id: number, data: Partial<Pick<Ide, "text" | "category" | "next_action" | "status">> & { project_id?: number | null }) =>
    request<{ ide: Ide }>(`/ide/${id}`, { method: "PUT", body: JSON.stringify(data) }),

  hapusIde: (id: number) => request<{ ok: boolean }>(`/ide/${id}`, { method: "DELETE" }),

  tambahTautan: (id: number, url: string, judul?: string) =>
    request<{ lampiran: Lampiran; ide: Ide }>(`/ide/${id}/lampiran`, {
      method: "POST",
      body: JSON.stringify({ jenis: "tautan", url, judul: judul || null }),
    }),

  /** Unggah gambar; `request()` yang melepas Content-Type untuk FormData. */
  unggahGambar: (id: number, berkas: File, judul?: string) => {
    const form = new FormData();
    form.append("jenis", "gambar");
    form.append("gambar", berkas);
    if (judul) form.append("judul", judul);

    return request<{ lampiran: Lampiran; ide: Ide }>(`/ide/${id}/lampiran`, {
      method: "POST",
      body: form,
    });
  },

  hapusLampiran: (id: number, lampiranId: number) =>
    request<{ ok: boolean }>(`/ide/${id}/lampiran/${lampiranId}`, { method: "DELETE" }),

  /** Ide TIDAK dipindah: statusnya jadi "jadi_tugas" dan teksnya tetap utuh. */
  jadikanTugas: (id: number, data: { board_id: number; title?: string; due_at?: string | null }) =>
    request<{ ide: Ide; task: { id: number; title: string; board_id: number } }>(
      `/ide/${id}/jadikan-tugas`,
      { method: "POST", body: JSON.stringify(data) },
    ),

  katalog: () =>
    request<{ brands: Brand[]; jumlah_produk: number; produk_tanpa_fakta: string[] }>("/katalog"),

  simpanBrand: (id: number | null, data: Partial<Brand>) =>
    request<{ brand: Brand }>(id ? `/katalog/brand/${id}` : "/katalog/brand", {
      method: id ? "PUT" : "POST",
      body: JSON.stringify(data),
    }),

  simpanProduk: (id: number | null, data: Partial<Produk>) =>
    request<{ produk: Produk }>(id ? `/katalog/produk/${id}` : "/katalog/produk", {
      method: id ? "PUT" : "POST",
      body: JSON.stringify(data),
    }),

  /** Produk tidak dihapus, hanya dinonaktifkan: konten lama menunjuk ke sini. */
  arsipProduk: (id: number) =>
    request<{ produk: Produk }>(`/katalog/produk/${id}/arsip`, { method: "POST" }),

  karyawan: () => request<{ success: boolean; karyawan: Karyawan[]; ringkasan: Ringkasan }>("/karyawan"),

  jobs: (status?: string) =>
    request<{ success: boolean; jobs: Job[] }>(status ? `/jobs?status=${encodeURIComponent(status)}` : "/jobs"),

  approvals: (status?: string) =>
    request<{ success: boolean; approvals: Approval[] }>(
      status ? `/approvals?status=${encodeURIComponent(status)}` : "/approvals",
    ),

  /**
   * Pintu KEDUA approval. Yang pertama memutuskan menang; kalau pintu Telegram
   * sudah menekan lebih dulu, endpoint membalas 409 dan `menang` false.
   */
  putuskan: (id: number, keputusan: "setuju" | "tolak") =>
    request<HasilKeputusan>(`/approvals/${id}/putuskan`, {
      method: "POST",
      body: JSON.stringify({ keputusan }),
    }),
};
