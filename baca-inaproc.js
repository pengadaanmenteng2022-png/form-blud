/* Membaca PDF Surat Pesanan INAPROC di peramban (versi 22, 30 Des 2026). Berkas tidak dikirim atau disimpan ke mana pun.
   Cara membaca baris dan kolom diturunkan dari generator BAST lama. Dimuat sebelum pesanan.js. */
'use strict';

const muatPdf = () => muatPustaka(() => window.pdfjsLib, 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js', 'sha384-/1qUCSGwTur9vjf/z9lmu/eCUYbpOTgSjmpbMQZ1/CtX2v/WcAIKqRv+U1DUCG6e', 'PDF').then(async () => {
  if (pdfjsLib.GlobalWorkerOptions.workerSrc) return;
  const r = await fetch('https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js', { integrity: 'sha384-SnzOobpRMLXZ52iJvZm/C0fYw0OQemTXzTjIsdsfMcrCtCEe9qgzxTd3RSklO5x2' });
  if (!r.ok) throw new Error('Pembaca PDF gagal dimuat. Periksa koneksi internet lalu coba lagi.');
  pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(await r.blob());
});
const BULAN_PDF = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, ags: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12 };
const angkaPdf = t => Number(String(t).replace(/\./g, '').replace(',', '.'));
const RE_JUMLAH = /(?:^|\s)([\d.]+(?:,\d+)?)\s+(\S+(?:\s\S+)?)\s*\(\s*[\d.,]+\s*gr\s*\)/i; // "104,00 kantong (52.000 gr)"
const RE_HARGA = /Rp\s?([\d.]+(?:,\d+)?)/i;

// Satu baris dipecah menjadi beberapa penggal bila jaraknya lebar, supaya kolom Pemesan dan Penyedia tidak tercampur
function barisHalaman(tc, hal) {
  const baris = [];
  tc.items.filter(t => t.str).forEach(t => {
    const [x, y] = [t.transform[4], t.transform[5]];
    let b = baris.find(r => Math.abs(r.y - y) < 3); if (!b) baris.push(b = { y, hal, kata: [] });
    b.kata.push({ x, w: t.width || 0, s: t.str });
  });
  return baris.sort((a, b) => b.y - a.y).map(b => {
    const penggal = []; let ujung = null;
    b.kata.sort((p, q) => p.x - q.x).forEach(k => {
      const g = penggal[penggal.length - 1];
      if (!g || k.x - ujung > 20) penggal.push({ x: k.x, t: k.s });
      else g.t += (k.x - ujung > 1.2 && !/\s$/.test(g.t) && !/^\s/.test(k.s) ? ' ' : '') + k.s;
      ujung = k.x + k.w;
    });
    const p = penggal.map(g => ({ x: g.x, t: g.t.replace(/\s+/g, ' ').trim() })).filter(g => g.t);
    return { y: b.y, hal, p, teks: p.map(g => g.t).join(' ') };
  }).filter(b => b.teks);
}
function kolomPenyedia(baris) {
  const i = baris.findIndex(b => b.p.some(g => /^Penyedia$/i.test(g.t))); if (i < 0) return [];
  const x = baris[i].p.find(g => /^Penyedia$/i.test(g.t)).x, hasil = [];
  for (const b of baris.slice(i + 1)) {
    if (b.hal !== baris[i].hal || /Ringkasan Pesanan|Nama Produk/i.test(b.teks)) break;
    const t = b.p.filter(g => g.x >= x - 8).map(g => g.t).join(' ').trim();
    if (/^(Kemitraan dari|Informasi )/i.test(t)) break;
    if (t) hasil.push(t);
  }
  return hasil;
}
// Baris barisan "Surat Pesanan" yang terulang di setiap halaman dan nomor halaman dibuang
const barisKop = t => /^(Surat Pesanan|Halaman \d+\/\d+|Lampiran)$|^(No\.|Tanggal) Surat Pesanan/i.test(t);

function uraikanPesanan(baris) {
  const semua = baris.map(b => b.teks), teks = semua.join('\n'), o = { barang: [], catatan: [] };
  o.nomor = teks.match(/No\.?\s*Surat Pesanan\s*:?\s*#?\s*([A-Z0-9-]{10,})/i)?.[1] || '';
  const tanggal = (t, akhir) => { const m = [...String(t || '').matchAll(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?\s+(\d{4})/g)]; const x = m[akhir ? m.length - 1 : 0]; return x && BULAN_PDF[x[2].toLowerCase()] ? `${x[3]}-${String(BULAN_PDF[x[2].toLowerCase()]).padStart(2, '0')}-${x[1].padStart(2, '0')}` : ''; };
  o.tanggal = tanggal(teks.match(/Tanggal Surat Pesanan\s*:?\s*([^\n]+)/i)?.[1]);
  o.batas = [...teks.matchAll(/Permintaan Tiba\s*:\s*([^\n]+)/gi)].map(m => tanggal(m[1], true)).filter(Boolean).sort().pop() || '';
  const rupiah = re => { const m = teks.match(re); return m ? angkaPdf(m[1]) : null; };
  o.subtotal = rupiah(/Total Transaksi[^\n]*?Rp\s?([\d.]+(?:,\d+)?)/i);
  o.ppn = rupiah(/Total PPN\b[^\n]*?Rp\s?([\d.]+(?:,\d+)?)/i) || 0;
  o.total = rupiah(/Estimasi Total Pembayaran(?! Termin)[^\n]*?Rp\s?([\d.]+(?:,\d+)?)/i);

  // Kolom penyedia
  const kol = kolomPenyedia(baris), p = o.penyedia = { nama: '', pemilik: '', jabatan_pemilik: '', npwp: '', alamat: '' };
  const label = kol.findIndex(t => /^(Nama|Jabatan) Penanggung Jawab/i.test(t));
  p.nama = kol.slice(0, label < 0 ? 1 : label).join(' ').replace(/\s*\bUMKK?\b\s*/g, ' ').trim();
  const isi = re => (kol.find(t => re.test(t)) || '').replace(re, '').trim();
  p.pemilik = isi(/^Nama Penanggung Jawab\s*:?\s*/i); p.jabatan_pemilik = isi(/^Jabatan Penanggung Jawab\s*:?\s*/i); p.npwp = isi(/^NPWP Penyedia\s*:?\s*/i);
  const rapi = t => t && t === t.toUpperCase() ? t.toLowerCase().replace(/(^|[\s.'-])([a-z])/g, (_, a, b) => a + b.toUpperCase()) : t;
  p.pemilik = rapi(p.pemilik); p.jabatan_pemilik = rapi(p.jabatan_pemilik);
  const a = kol.findIndex(t => /^Alamat Penyedia/i.test(t));
  if (a >= 0) p.alamat = kol.slice(a).join(' ').replace(/^Alamat Penyedia\s*:?\s*/i, '').replace(/\s+/g, ' ').trim();

  // Daftar barang: antara "Ringkasan Pesanan" dan "Ringkasan Pembayaran"
  const mulai = semua.findIndex(t => /^Ringkasan Pesanan/i.test(t)), henti = semua.findIndex((t, i) => i > mulai && /^Ringkasan Pembayaran/i.test(t));
  const blok = semua.slice(mulai + 1, henti < 0 ? undefined : henti).filter(t => !barisKop(t));
  const label2 = t => /^(Barang|Jasa)(\s+(PDN|TKDN|Impor|UMKK?|BMP)\b.*)?$/i.test(t.replace(RE_HARGA, '').replace(/[\d.,%:]+/g, ' ').trim());
  const letak = blok.map((t, i) => RE_JUMLAH.test(t) ? i : -1).filter(i => i >= 0);
  letak.forEach((i, n) => {
    const m = blok[i].match(RE_JUMLAH), nama = []; let harga = null;
    for (let j = i - 1; j > (n ? letak[n - 1] : -1); j--) {
      const h = blok[j].match(RE_HARGA); if (h && harga == null) harga = angkaPdf(h[1]);
      if (label2(blok[j])) break;
      const t = blok[j].replace(/Rp\s?[\d.]+(,\d+)?(\s+[\d.]+(,\d+)?)?\s*$/i, '').replace(/\s+Harga (Kota|Kab|Prov|Zona|Nasional).*$/i, '').trim();
      if (/^(Golongan PPN|https?:|Nama Produk)/i.test(t)) break;
      if (t) nama.unshift(t);
    }
    const sesudah = blok.slice(i + 1, letak[n + 1] ?? blok.length), pajak = sesudah.find(t => /PPN/i.test(t)) || '';
    if (harga == null) harga = angkaPdf(sesudah.slice(0, 2).map(t => t.match(RE_HARGA)?.[1]).find(Boolean) || NaN);
    o.barang.push({ nama: nama.join(' '), jumlah: angkaPdf(m[1]), satuan: m[2], harga, kenaPpn: !/(tidak|bebas|non|tanpa|\b0\s*%)/i.test(pajak) });
  });

  // Total setiap barang termasuk PPN dan bagian ongkos kirim, dibulatkan ke rupiah, jumlahnya sama dengan total di PDF
  const lengkap = o.barang.length && o.barang.every(b => b.jumlah > 0 && b.harga > 0);
  if (lengkap) {
    const jml = d => d.reduce((t, b) => t + b.jumlah * b.harga, 0), polos = jml(o.barang), kena = jml(o.barang.filter(b => b.kenaPpn)) || polos;
    o.tambahan = o.subtotal == null ? 0 : Math.round((o.subtotal - polos) * 100) / 100;
    if (o.total == null) o.total = o.subtotal == null ? polos : o.subtotal + o.ppn;
    const semuaKena = !o.barang.some(b => b.kenaPpn);
    o.barang.forEach(b => { const d = b.jumlah * b.harga; b.total = Math.round(d * (1 + (o.tambahan || 0) / polos) + (b.kenaPpn || semuaKena ? o.ppn * d / kena : 0)); });
    const selisih = o.total - o.barang.reduce((t, b) => t + b.total, 0), besar = o.barang.reduce((x, b) => b.total > x.total ? b : x);
    if (Math.abs(selisih) <= Math.max(2, o.barang.length)) besar.total += selisih; else o.selisih = selisih;
    o.ppn_persen = o.ppn ? Math.min(20, Math.round(o.ppn / (o.total - o.ppn) * 10000) / 100) : 0;
    if (Math.abs(o.ppn_persen - Math.round(o.ppn_persen)) < 0.02) o.ppn_persen = Math.round(o.ppn_persen);
  }
  if (!o.nomor) o.catatan.push('nomor pesanan'); if (!o.tanggal) o.catatan.push('tanggal pesanan'); if (!o.batas) o.catatan.push('tanggal barang diminta tiba');
  if (!p.nama) o.catatan.push('nama penyedia'); if (!lengkap) o.catatan.push('daftar atau harga barang'); if (o.selisih) o.catatan.push('rincian harga (jumlah barang tidak sama dengan total)');
  return o;
}
async function bacaPdfPesanan(berkas) {
  if (berkas.size > 20e6) throw new Error('Berkas lebih dari 20 MB. Pastikan ini PDF Surat Pesanan dari INAPROC.');
  await muatPdf();
  let pdf;
  try { pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await berkas.arrayBuffer()), isEvalSupported: false }).promise; }
  catch (e) { throw new Error('Berkas ini tidak bisa dibaca sebagai PDF.'); }
  const baris = [];
  for (let n = 1; n <= Math.min(pdf.numPages, 15); n++) baris.push(...barisHalaman(await (await pdf.getPage(n)).getTextContent(), n));
  pdf.destroy();
  if (!baris.length) throw new Error('PDF ini berupa gambar (hasil pindai), jadi isinya tidak terbaca. Pakai PDF asli yang diunduh dari INAPROC.');
  if (!/Surat Pesanan/i.test(baris.map(b => b.teks).join('\n'))) throw new Error('PDF ini bukan Surat Pesanan INAPROC.');
  return uraikanPesanan(baris);
}

// ---------- memadankan dengan data SAPI ----------
const kataKunci = t => String(t || '').toLowerCase().replace(/(\d)[.,](\d)/g, '$1$2').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(x => x && !['pt', 'cv', 'ud', 'pd', 'toko', 'dan', 'dengan', 'untuk'].includes(x));
const kemiripan = (a, b) => { const x = new Set(kataKunci(a)), y = new Set(kataKunci(b)); if (!x.size || !y.size) return 0; return [...x].filter(k => y.has(k)).length / Math.min(x.size, y.size); };
function cariPenyedia(nama, daftar) {
  const kunci = t => kataKunci(t).join(' '), sama = daftar.filter(p => kunci(p.nama) === kunci(nama));
  if (sama.length === 1) return { pasti: sama[0], mirip: [] };
  return { pasti: null, mirip: (sama.length ? sama : daftar.filter(p => kemiripan(p.nama, nama) >= 0.75)).slice(0, 5) };
}
// Hasil: untuk setiap barang paket, nomor barang di PDF (atau -1)
function padankanBarang(item, barang) {
  if (item.length === 1 && barang.length === 1) return [0];
  const skor = []; item.forEach((i, a) => barang.forEach((b, c) => { const m = kemiripan(`${i.nama} ${i.spesifikasi || ''}`, b.nama), s = Math.max(m, kemiripan(i.nama, b.nama)) + (Number(i.sisa) === b.jumlah ? 0.3 : 0); if (s >= 0.6) skor.push({ a, c, s }); }));
  const hasil = item.map(() => -1), terpakai = new Set();
  skor.sort((x, y) => y.s - x.s).forEach(({ a, c }) => { if (hasil[a] < 0 && !terpakai.has(c)) { hasil[a] = c; terpakai.add(c); } });
  // Barang yang sama dari beberapa unit (paket gabungan) menunjuk ke baris PDF yang sama
  item.forEach((i, a) => { if (hasil[a] < 0) { const kembar = item.findIndex((z, n) => hasil[n] >= 0 && z.nama === i.nama && (z.spesifikasi || '') === (i.spesifikasi || '')); if (kembar >= 0) hasil[a] = hasil[kembar]; } });
  return hasil;
}
