/* eslint-disable prettier/prettier */
import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, Check, Loader2, Package, Plus, RefreshCw, Archive } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { kantorAiApi, type Brand, type Produk } from "@/lib/kantorAi/api";

export const Route = createFileRoute("/katalog")({
  head: () => ({
    meta: [
      { title: "Katalog — BayTasks" },
      {
        name: "description",
        content:
          "Brand dan produk Kantor AI. Fakta produk di sini adalah satu-satunya klaim yang boleh ditulis Designer dan Publisher.",
      },
    ],
  }),
  component: KatalogPage,
});

/** Satu kalimat per baris, dan APA ADANYA — tidak ada pembersihan "pintar". */
const keBaris = (daftar: string[]) => daftar.join("\n");
const dariBaris = (teks: string) =>
  teks
    .split("\n")
    .map((b) => b.trim())
    .filter((b) => b.length > 0);

type FormProduk = {
  id: number | null;
  brand_id: number;
  nama: string;
  kategori: string;
  fakta: string;
  harga: string;
  target: string;
  cta: string;
  alias: string;
};

const kosongProduk = (brandId: number): FormProduk => ({
  id: null,
  brand_id: brandId,
  nama: "",
  kategori: "",
  fakta: "",
  harga: "",
  target: "",
  cta: "",
  alias: "",
});

const dariProduk = (p: Produk): FormProduk => ({
  id: p.id,
  brand_id: p.brand_id,
  nama: p.nama,
  kategori: p.kategori ?? "",
  fakta: keBaris(p.fakta),
  harga: p.harga ?? "",
  target: p.target ?? "",
  cta: p.cta ?? "",
  alias: p.alias.join(", "),
});

function KatalogPage() {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [tanpaFakta, setTanpaFakta] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [kabar, setKabar] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);
  const [form, setForm] = useState<FormProduk | null>(null);
  const [brandForm, setBrandForm] = useState<{ id: number; gaya: string; larangan: string; contoh: string } | null>(
    null,
  );

  const muat = useCallback(async () => {
    try {
      const r = await kantorAiApi.katalog();
      setBrands(r.brands ?? []);
      setTanpaFakta(r.produk_tanpa_fakta ?? []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat katalog.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void muat();
  }, [muat]);

  const simpanProduk = async () => {
    if (!form || form.nama.trim() === "") return;

    setMenyimpan(true);

    try {
      await kantorAiApi.simpanProduk(form.id, {
        brand_id: form.brand_id,
        nama: form.nama.trim(),
        kategori: form.kategori.trim() || null,
        fakta: dariBaris(form.fakta),
        harga: form.harga.trim() || null,
        target: form.target.trim() || null,
        cta: form.cta.trim() || null,
        alias: dariBaris(form.alias.replace(/,/g, "\n")),
      });

      setKabar(`Produk "${form.nama.trim()}" disimpan.`);
      setForm(null);
      await muat();
    } catch (err) {
      setKabar(err instanceof Error ? err.message : "Gagal menyimpan produk.");
    } finally {
      setMenyimpan(false);
    }
  };

  const simpanBrand = async () => {
    if (!brandForm) return;

    setMenyimpan(true);

    try {
      await kantorAiApi.simpanBrand(brandForm.id, {
        gaya_bahasa: brandForm.gaya.trim() || null,
        larangan: dariBaris(brandForm.larangan),
        contoh_caption: dariBaris(brandForm.contoh),
      });

      setKabar("Brand disimpan.");
      setBrandForm(null);
      await muat();
    } catch (err) {
      setKabar(err instanceof Error ? err.message : "Gagal menyimpan brand.");
    } finally {
      setMenyimpan(false);
    }
  };

  const arsip = async (p: Produk) => {
    setMenyimpan(true);

    try {
      await kantorAiApi.arsipProduk(p.id);
      setKabar(`"${p.nama}" dinonaktifkan. Konten lama tetap menunjuk ke produk ini.`);
      await muat();
    } catch (err) {
      setKabar(err instanceof Error ? err.message : "Gagal menonaktifkan produk.");
    } finally {
      setMenyimpan(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 p-6 text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" /> Memuat katalog…
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-100 light:text-slate-800">
            <Package className="h-6 w-6" /> Katalog
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">
            Brand menentukan CARA menulis. Produk menentukan APA yang boleh ditulis. Daftar
            <strong className="text-slate-200 light:text-slate-800"> fakta produk</strong> di bawah adalah satu-satunya klaim yang
            boleh dipakai Designer dan Publisher — kalau kosong, mereka menulis tanpa klaim sama sekali.
          </p>
        </div>

        <button
          onClick={() => void muat()}
          className="flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 light:text-slate-700 hover:bg-slate-800"
        >
          <RefreshCw className="h-4 w-4" /> Muat ulang
        </button>
      </header>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-900 bg-red-950/40 p-3 text-sm text-red-200 light:text-red-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      {kabar && (
        <div className="flex items-start gap-2 rounded-lg border border-slate-700 bg-slate-900 p-3 text-sm text-slate-200 light:text-slate-800">
          <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> {kabar}
        </div>
      )}

      {tanpaFakta.length > 0 && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-900 bg-amber-950/30 p-3 text-sm text-amber-100 light:text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Belum ada fakta untuk: <strong>{tanpaFakta.join(", ")}</strong>. Itu bukan kerusakan — selama kosong,
            caption dan kartunya ditulis tanpa klaim. Isi kalau kamu memang punya datanya.
          </span>
        </div>
      )}

      {brands.map((b) => (
        <section key={b.id} className="rounded-xl border border-slate-800 bg-slate-900/60">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 p-4">
            <div>
              <h2 className="text-lg font-medium text-slate-100 light:text-slate-800">{b.nama}</h2>
              <p className="text-xs text-slate-500">
                {b.slug} · {b.produk.length} produk
              </p>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() =>
                  setBrandForm({
                    id: b.id,
                    gaya: b.gaya_bahasa ?? "",
                    larangan: keBaris(b.larangan),
                    contoh: keBaris(b.contoh_caption),
                  })
                }
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-300 light:text-slate-700 hover:bg-slate-800"
              >
                Ubah gaya &amp; larangan
              </button>

              <button
                onClick={() => setForm(kosongProduk(b.id))}
                className="flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-900 hover:bg-white"
              >
                <Plus className="h-4 w-4" /> Produk
              </button>
            </div>
          </div>

          {brandForm?.id === b.id && (
            <div className="space-y-3 border-b border-slate-800 bg-slate-950/40 p-4">
              <Bidang label="Gaya bahasa (cara menulis, BUKAN sifat barang)">
                <textarea
                  value={brandForm.gaya}
                  onChange={(e) => setBrandForm({ ...brandForm, gaya: e.target.value })}
                  rows={3}
                  className={kelasInput}
                />
              </Bidang>

              <Bidang label="Larangan — satu per baris">
                <textarea
                  value={brandForm.larangan}
                  onChange={(e) => setBrandForm({ ...brandForm, larangan: e.target.value })}
                  rows={4}
                  className={kelasInput}
                />
              </Bidang>

              <Bidang label="Contoh caption yang kamu anggap benar — satu per baris">
                <textarea
                  value={brandForm.contoh}
                  onChange={(e) => setBrandForm({ ...brandForm, contoh: e.target.value })}
                  rows={3}
                  className={kelasInput}
                />
              </Bidang>

              <Tombol menyimpan={menyimpan} onSimpan={() => void simpanBrand()} onBatal={() => setBrandForm(null)} />
            </div>
          )}

          <ul className="divide-y divide-slate-800">
            {b.produk.length === 0 && (
              <li className="p-4 text-sm text-slate-500">Belum ada produk di brand ini.</li>
            )}

            {b.produk.map((p) => (
              <li key={p.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-medium text-slate-100 light:text-slate-800">
                      {p.nama}
                      {!p.is_active && <span className="ml-2 text-xs text-slate-500">(nonaktif)</span>}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {p.kategori || "tanpa kategori"}
                      {p.harga ? ` · ${p.harga}` : ""}
                      {p.alias.length > 0 ? ` · alias: ${p.alias.join(", ")}` : ""}
                    </p>
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={() => setForm(dariProduk(p))}
                      className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-300 light:text-slate-700 hover:bg-slate-800"
                    >
                      Ubah
                    </button>

                    {p.is_active && (
                      <button
                        onClick={() => void arsip(p)}
                        className="flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-400 hover:bg-slate-800"
                      >
                        <Archive className="h-4 w-4" /> Nonaktifkan
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950/50 p-3">
                  <p className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">Fakta produk</p>

                  {p.fakta.length === 0 ? (
                    <p className="text-sm text-amber-200 light:text-amber-800/80">
                      Kosong. Karyawan akan menulis tanpa satu klaim pun tentang produk ini.
                    </p>
                  ) : (
                    <ul className="list-disc space-y-0.5 pl-5 text-sm text-slate-200 light:text-slate-800">
                      {p.fakta.map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  )}
                </div>

                {form?.id === p.id && (
                  <FormulirProduk
                    form={form}
                    setForm={setForm}
                    menyimpan={menyimpan}
                    onSimpan={() => void simpanProduk()}
                  />
                )}
              </li>
            ))}

            {form && form.id === null && form.brand_id === b.id && (
              <li className="p-4">
                <FormulirProduk
                  form={form}
                  setForm={setForm}
                  menyimpan={menyimpan}
                  onSimpan={() => void simpanProduk()}
                />
              </li>
            )}
          </ul>
        </section>
      ))}

      {brands.length === 0 && !error && (
        <p className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 text-sm text-slate-400">
          Katalog masih kosong. Jalankan{" "}
          <code className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-200 light:text-slate-800">
            php artisan db:seed --class=KantorAiKatalogSeeder
          </code>{" "}
          sekali, lalu muat ulang halaman ini.
        </p>
      )}
    </div>
  );
}

const kelasInput =
  "w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 light:text-slate-800 outline-none focus:border-slate-500";

function Bidang({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500">{label}</span>
      {children}
    </label>
  );
}

function Tombol({
  menyimpan,
  onSimpan,
  onBatal,
}: {
  menyimpan: boolean;
  onSimpan: () => void;
  onBatal: () => void;
}) {
  return (
    <div className="flex gap-2">
      <button
        disabled={menyimpan}
        onClick={onSimpan}
        className="flex items-center gap-2 rounded-lg bg-slate-100 px-4 py-2 text-sm font-medium text-slate-900 hover:bg-white disabled:opacity-50"
      >
        {menyimpan ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Simpan
      </button>

      <button
        onClick={onBatal}
        className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 light:text-slate-700 hover:bg-slate-800"
      >
        Batal
      </button>
    </div>
  );
}

function FormulirProduk({
  form,
  setForm,
  menyimpan,
  onSimpan,
}: {
  form: FormProduk;
  setForm: (f: FormProduk | null) => void;
  menyimpan: boolean;
  onSimpan: () => void;
}) {
  return (
    <div className="mt-3 space-y-3 rounded-lg border border-slate-700 bg-slate-950/60 p-4">
      <div className="grid gap-3 md:grid-cols-2">
        <Bidang label="Nama produk">
          <input value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} className={kelasInput} />
        </Bidang>

        <Bidang label="Kategori">
          <input
            value={form.kategori}
            onChange={(e) => setForm({ ...form, kategori: e.target.value })}
            className={kelasInput}
          />
        </Bidang>

        <Bidang label="Harga (tulis apa adanya: Rp 150.000, mulai 150rb, belum ditentukan)">
          <input
            value={form.harga}
            onChange={(e) => setForm({ ...form, harga: e.target.value })}
            className={kelasInput}
          />
        </Bidang>

        <Bidang label="Alias — dipisah koma, dipakai mengenali produk dari pesanmu">
          <input
            value={form.alias}
            onChange={(e) => setForm({ ...form, alias: e.target.value })}
            className={kelasInput}
          />
        </Bidang>
      </div>

      <Bidang label="FAKTA PRODUK — satu per baris. Hanya ini yang boleh dikutip sebagai klaim.">
        <textarea
          value={form.fakta}
          onChange={(e) => setForm({ ...form, fakta: e.target.value })}
          rows={5}
          placeholder={"Bahan drill, dijahit rangkap di lengan\nUkuran S sampai XXL"}
          className={kelasInput}
        />
      </Bidang>

      <div className="grid gap-3 md:grid-cols-2">
        <Bidang label="Target pembeli">
          <textarea
            value={form.target}
            onChange={(e) => setForm({ ...form, target: e.target.value })}
            rows={2}
            className={kelasInput}
          />
        </Bidang>

        <Bidang label="CTA — ajakan di akhir caption">
          <textarea
            value={form.cta}
            onChange={(e) => setForm({ ...form, cta: e.target.value })}
            rows={2}
            className={kelasInput}
          />
        </Bidang>
      </div>

      <Tombol menyimpan={menyimpan} onSimpan={onSimpan} onBatal={() => setForm(null)} />
    </div>
  );
}
