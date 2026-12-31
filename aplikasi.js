/* SAPI (Sistem Administrasi Pengadaan Internal) - halaman web (versi 22, 30 Des 2026: langkah kerja dan cetak sepaket ada di langkah-cetak.js, pembaca PDF INAPROC di baca-inaproc.js; v20: anggaran, persetujuan ulang, survei harga, dan HPS ada di anggaran-hps.js; v19: daftar kerja dan pemantauan; v18: catat tanda tangan basah di tabel Surat, tahap pengadaan di Beranda dan formulir, satu giliran PPK/PP; v17: nama SAPI; v16: pendaftaran Gmail pegawai; pesanan sampai BAPP di pesanan.js).
   Semua aturan (siapa boleh apa, urutan paraf, penomoran) dijaga di basis data.
   Berkas ini hanya menampilkan data dan memanggil "tombol alur" (fungsi rpc). */
'use strict';
const sb = supabase.createClient(KONFIG.url, KONFIG.kunci);
const S = { saya: null, peran: [], email: '' };

// ---------- alat bantu ----------
const $ = (sel, root = document) => root.querySelector(sel);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rp = n => n == null ? '' : 'Rp' + Number(n).toLocaleString('id-ID', {maximumFractionDigits: 2});
const angka = n => n == null ? '' : Number(n).toLocaleString('id-ID', {maximumFractionDigits: 2});
const tgl = d => d ? new Date(d).toLocaleDateString('id-ID', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta'}) : '';
const waktu = d => d ? new Date(d).toLocaleString('id-ID', {dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta'}) + ' WIB' : '';
const punya = r => S.peran.some(p => p.peran === r);
const pejabat = () => S.peran.some(p => p.peran !== 'pemohon');
function pesan(t, galat = false) {
  const el = $('#pesan'); el.textContent = t; el.className = 'pesan' + (galat ? ' galat' : ''); el.hidden = false;
  clearTimeout(pesan.t); pesan.t = setTimeout(() => el.hidden = true, galat ? 8000 : 3500);
}
function bersihkanGalat(e) {
  const m = (e && (e.message || e.error_description)) || String(e);
  return m.replace(/^.*?ERROR:\s*/, '');
}
async function q(promise) {
  const { data, error } = await promise;
  if (error) { pesan(bersihkanGalat(error), true); throw error; }
  return data;
}
async function rpc(fn, args) { return q(sb.rpc(fn, args)); }

// Terbilang (bilangan bulat, rupiah)
function terbilang(n) {
  const s = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];
  n = Math.floor(Math.abs(Number(n) || 0));
  const t = x => x < 12 ? s[x] : x < 20 ? t(x - 10) + ' Belas' : x < 100 ? t(Math.floor(x / 10)) + ' Puluh ' + t(x % 10)
    : x < 200 ? 'Seratus ' + t(x - 100) : x < 1000 ? t(Math.floor(x / 100)) + ' Ratus ' + t(x % 100)
    : x < 2000 ? 'Seribu ' + t(x - 1000) : x < 1e6 ? t(Math.floor(x / 1000)) + ' Ribu ' + t(x % 1000)
    : x < 1e9 ? t(Math.floor(x / 1e6)) + ' Juta ' + t(x % 1e6)
    : x < 1e12 ? t(Math.floor(x / 1e9)) + ' Miliar ' + t(x % 1e9) : t(Math.floor(x / 1e12)) + ' Triliun ' + t(x % 1e12);
  return n === 0 ? 'Nol Rupiah' : (t(n).replace(/\s+/g, ' ').trim() + ' Rupiah');
}

const NAMA_STATUS = {
  draf: 'Draf', menunggu_pj_gudang: 'Menunggu PJ Gudang', menunggu_pengurus_barang: 'Menunggu Pengurus Barang',
  menunggu_perencana: 'Menunggu Perencana', menunggu_atasan_unit: 'Menunggu Atasan unit/PJ Klaster',
  menunggu_pptk: 'Menunggu PPTK', menunggu_ka_tu: 'Menunggu Ka TU', menunggu_kapus: 'Menunggu Kepala Puskesmas',
  disetujui: 'Disetujui KPA', dikembalikan: 'Dikembalikan', batal: 'Batal', ditahan: 'Ditahan Perencana (menunggu anggaran)',
  cek_katalog: 'Cek katalog', persiapan: 'Persiapan PPK', dikirim_ke_pp: 'Dikirim ke PP',
  dikembalikan_ke_ppk: 'Dikembalikan ke PPK', pemilihan: 'Pemilihan penyedia', kontrak: 'Kontrak',
  diterima: 'Diterima', selesai: 'Selesai', digabung: 'Digabung'
};
const NAMA_TINDAKAN = { ajukan: 'Diajukan', paraf: 'Diparaf', dilewati: 'Dilewati', kembalikan: 'Dikembalikan', setuju: 'Disetujui',
  isi_spesifikasi: 'Spesifikasi dilengkapi PPK', cek_katalog: 'Cek katalog', penilaian_ppk: 'Penilaian PPK', kirim_ke_pp: 'Dikirim ke PP', reviu_sesuai: 'Reviu PP: sesuai',
  reviu_kembalikan: 'Reviu PP: dikembalikan', pecah_paket: 'Paket dipecah', batal: 'Dibatalkan',
  tahan: 'Ditahan (menunggu anggaran)', lanjutkan: 'Dilanjutkan Perencana',
  buat_pesanan: 'Pesanan dibuat', batal_dokumen: 'Dokumen dibatalkan', permohonan_serah_terima: 'Permohonan serah terima dari penyedia', periksa: 'Barang diperiksa',
  bahp: 'Hasil pemeriksaan ditetapkan', bast: 'BAST', bapp: 'BAPP', bast_pengurus_barang: 'BAST ke Pengurus Barang', terima_sederhana: 'Serah terima dicatat',
  penilaian_kinerja: 'Kinerja penyedia dinilai', tutup_sisa: 'Sisa barang ditutup', gabung: 'Digabung', batal_gabung: 'Penggabungan dibatalkan', susulkan: 'Permintaan susulan',
  minta_harga: 'Harga penawaran diminta ke PP', isi_harga: 'Harga penawaran diisi PP', sahkan_mendesak: 'Sifat mendesak disahkan', tolak_mendesak: 'Sifat mendesak tidak disahkan', survei_dini: 'Survei harga lebih awal',
  tetapkan_harga: 'Harga ditetapkan PPK', ulang_buka: 'Diajukan untuk persetujuan ulang', ulang_perencana: 'Persetujuan ulang: ditelaah Perencana', ulang_pemohon: 'Persetujuan ulang: penyesuaian disetujui pemohon',
  ulang_pptk: 'Persetujuan ulang: disetujui PPTK', ulang_setuju: 'Persetujuan ulang: disetujui KPA', ulang_kembali: 'Persetujuan ulang: dikembalikan',
  minta_bantuan_pp: 'PPK minta PP mengecek', tarik_bantuan_pp: 'Permintaan ke PP ditarik kembali PPK', usulan_pp: 'Hasil PP dikembalikan ke PPK', pakai_usulan_pp: 'PPK memakai usulan PP' };
const NAMA_SURAT = { nota_dinas_pptk: 'Nota Dinas PPTK', surat_kpa_ppk: 'Surat KPA kepada PPK',
  surat_ppk_pp: 'Surat PPK kepada PP', surat_pesanan: 'Surat Pesanan', spk: 'SPK', surat_perjanjian: 'Surat Perjanjian',
  ba_hasil_pl: 'BA Hasil Pengadaan Langsung', bahp: 'BAHP', bast: 'BAST penyedia ke PPK', bast_kpa: 'BAST PPK ke KPA',
  bast_pengurus_barang: 'BAST KPA ke Pengurus Barang', bapp: 'BAPP', lainnya: 'Lainnya' };
// Huruf akhiran berita acara dalam satu transaksi (sama dengan generator BAST; aturannya di basis data)
const HURUF_BA = { bahp: 'a', bast: 'b', bast_kpa: 'c', bast_pengurus_barang: 'd', bapp: 'e' };
const STATUS_BOLEH_NOMOR = ['pemilihan', 'kontrak', 'diterima', 'selesai'];
const bisaAmbilNomor = () => ['pengadministrasi', 'pp', 'ppk', 'admin'].some(punya);
const NAMA_GUDANG = { farmasi: 'Farmasi (obat)', alkes: 'Alkes & BMHP', lab: 'Laboratorium', non_alkes: 'Non-alkes (ATK, cetakan, ART)', dapur: 'Dapur (bahan makanan)' };
const NAMA_KLASTER = { 1: 'Klaster 1 · Manajemen', 2: 'Klaster 2 · Ibu dan Anak', 3: 'Klaster 3 · Usia Dewasa dan Lansia',
  4: 'Klaster 4 · Penanggulangan Penyakit Menular', 5: 'Klaster 5 · Lintas Klaster' };
const NAMA_METODE = { e_purchasing: 'E-Purchasing', pengadaan_langsung: 'Pengadaan Langsung', penunjukan_langsung: 'Penunjukan Langsung', tender: 'Tender', seleksi: 'Seleksi' };
const NAMA_JENIS_BELANJA = { barang_jasa: 'Barang/jasa (umum)', konsultan: 'Jasa konsultansi', konstruksi: 'Jasa konstruksi',
  makmin_harian: 'Makan minum harian pegawai/tamu', makmin_rapat: 'Makan minum rapat/kegiatan', perawatan_kendaraan: 'Perawatan kendaraan',
  bbm: 'Bahan bakar kendaraan', utilitas: 'Telepon/air/listrik/langganan' };
const NAMA_PERAN = { pemohon: 'Pemohon', pj_gudang: 'PJ Gudang', pengurus_barang: 'Pengurus Barang', perencana: 'Perencana',
  atasan_unit: 'Atasan unit/PJ Klaster', pptk: 'PPTK', ka_tu: 'Ka TU', kapus: 'Kepala Puskesmas', ppk: 'PPK', pp: 'Pejabat Pengadaan',
  tenaga_pendukung_pp: 'Tenaga Pendukung PP', pemeriksa: 'Tim Pemeriksa', pengadministrasi: 'Pengadministrasi', admin: 'Admin', pembaca: 'Pembaca' };
const label = st => `<span class="label ${st === 'dikembalikan' || st === 'batal' || st === 'dikembalikan_ke_ppk' ? 'merah' : st && (st.startsWith('menunggu') || st === 'ditahan' || st === 'cek_katalog' || st === 'persiapan' || st === 'dikirim_ke_pp') ? 'kuning' : st === 'draf' ? '' : 'hijau'}">${esc(NAMA_STATUS[st] || st)}</span>`;
const kotak = (judul, isi, untuk) => `<section class="kartu"><div class="kartu-judul"><h3>${judul}</h3>${untuk ? `<span class="untuk">Untuk ${esc(untuk)}</span>` : ''}</div>${isi}</section>`;
const NAMA_KLASTER_PENDEK = k => k ? NAMA_KLASTER[k] : 'Pustu';
// Peran yang memaraf tiap status formulir
const PERAN_STATUS = { menunggu_pj_gudang: 'pj_gudang', menunggu_pengurus_barang: 'pengurus_barang', menunggu_perencana: 'perencana',
  menunggu_atasan_unit: 'atasan_unit', menunggu_pptk: 'pptk', menunggu_ka_tu: 'ka_tu', menunggu_kapus: 'kapus' };
// Tahap pengadaan (masukan No. 28, 29, 47): dipakai Beranda, halaman formulir, dan halaman paket
// Kelompok pekerjaan (masukan No. 58): [judul bila giliran pengguna, judul bila menunggu pihak lain]. Kodenya dari basis data (0037).
const KELOMPOK = {
  paraf: ['Formulir perlu Anda paraf', 'Formulir masih diparaf pihak lain'], ditahan: ['Ditahan, menunggu anggaran', 'Ditahan Perencana, menunggu anggaran'],
  sahkan_mendesak: ['Permintaan mendesak, perlu Anda sahkan', 'Menunggu pengesahan mendesak'], pp_harga: ['Perbaikan atau pemeliharaan, perlu harga penawaran', 'Menunggu harga penawaran dari PP'], survei_dini: ['Permintaan mendesak, bisa disurvei lebih awal', 'Disurvei lebih awal'],
  ulang_perencana: ['Survei melebihi nilai yang disetujui, perlu Anda telaah', 'Persetujuan ulang, ditelaah Perencana'], ulang_pemohon: ['Jumlah atau spesifikasi disesuaikan, perlu persetujuan Anda', 'Persetujuan ulang, menunggu pemohon'],
  ulang_pptk: ['Persetujuan ulang, perlu Anda putuskan', 'Persetujuan ulang, menunggu PPTK'], ulang_kapus: ['Persetujuan ulang, perlu Anda putuskan', 'Persetujuan ulang, menunggu KPA'],
  ppk_baru: ['Baru disetujui KPA, belum diproses', 'Baru disetujui KPA, belum diproses PPK'], ppk_putus: ['Survei selesai, menunggu keputusan Anda', 'Survei selesai, menunggu keputusan PPK'],
  ppk_kembali: ['Dikembalikan PP, perlu diperbaiki', 'Dikembalikan PP, sedang diperbaiki PPK'], pp_survei: ['Diminta survei oleh PPK', 'Sedang disurvei PP'],
  pp_reviu: ['Kiriman resmi PPK, perlu direviu', 'Sedang direviu PP'], pesan: ['Perlu dibuatkan pesanan', 'Menunggu pesanan dibuat'],
  barang: ['Sudah dipesan, periksa atau catat saat barang datang', 'Sudah dipesan, menunggu barang'], periksa: ['Barang datang, perlu Anda periksa', 'Barang datang, menunggu pemeriksaan'],
  bast: ['Barang sudah diperiksa, perlu Anda terbitkan dokumennya', 'Barang sudah diperiksa, menunggu dokumen terbit'], bapp: ['Perlu diterbitkan BAPP', 'Barang diterima, menunggu BAPP'],
  bast_pb: ['Perlu BAST ke Pengurus Barang', 'Menunggu BAST ke Pengurus Barang'], kinerja: ['Perlu penilaian kinerja penyedia', 'Menunggu penilaian kinerja penyedia'], selesai: ['', 'Selesai']
};
const SETELAH_DATANG = ['periksa', 'bast', 'bapp', 'bast_pb', 'kinerja'];
// Judul gabungan untuk daftar "menunggu pihak lain" sesuai rancangan yang disetujui
const TUNGGU_KHUSUS = {
  ppk: { pp_reviu: 'Sudah di PP, menunggu pesanan atau barang', pesan: 'Sudah di PP, menunggu pesanan atau barang', barang: 'Sudah di PP, menunggu pesanan atau barang', periksa: 'Barang datang, menunggu pemeriksaan atau BAST', bast: 'Barang datang, menunggu pemeriksaan atau BAST' },
  pp: Object.fromEntries(SETELAH_DATANG.map(k => [k, 'Barang sudah datang, sedang diselesaikan']))
};
const kodeKelompok = k => k.startsWith('paraf_') ? 'paraf' : k;
const peranAktif = () => { const p = [...new Set(S.peran.map(x => x.peran))].filter(x => x !== 'pemohon'); return S.sebagai && S.sebagai !== 'admin' ? p.filter(x => x !== 'admin') : p; };
// Pekerjaan pihak lain yang relevan bagi peran ini
function bolehTampilTunggu(k, peran) {
  const ada = d => d.some(r => peran.includes(r));
  if (k === 'sahkan_mendesak' || k === 'survei_dini') return false; // formulirnya sudah tampil di kelompok paraf
  if (k.startsWith('ulang_') && peran.includes('perencana')) return true;
  if (k === 'paraf' || k === 'ditahan' || k === 'pp_harga') return ada(['pj_gudang', 'pengurus_barang', 'perencana', 'atasan_unit', 'pptk', 'ka_tu', 'kapus', 'admin']);
  if (ada(['ppk', 'pptk', 'ka_tu', 'kapus', 'admin'])) return true;
  if (ada(['pp', 'tenaga_pendukung_pp'])) return ['barang', ...SETELAH_DATANG, 'selesai'].includes(k);
  return ada(['pemeriksa', 'pengadministrasi', 'pengurus_barang']) && ['barang', 'periksa', 'bast'].includes(k);
}
const namaHari = h => h ? `${h} hari kerja` : 'hari ini';
const tandaHari = d => d.kelompok === 'barang' ? `<span class="${d.mandek ? 'teks-merah' : ''}">${d.mandek ? 'Lewat batas pesanan' : 'Batas pesanan'} ${tgl(d.tenggat)}</span>` : `<span class="${d.mandek ? 'teks-merah' : ''}">${namaHari(d.hari)}${d.mandek ? ' ⚠' : ''}</span>`;
function daftarKerja(daftar) {
  const peran = peranAktif(), khusus = TUNGGU_KHUSUS[peran.length === 1 ? (peran[0] === 'tenaga_pendukung_pp' ? 'pp' : peran[0]) : ''] || {}, urut = Object.keys(KELOMPOK);
  const giliran = new Map(), tunggu = new Map();
  [...daftar].sort((a, b) => urut.indexOf(kodeKelompok(a.kelompok)) - urut.indexOf(kodeKelompok(b.kelompok)) || (b.mendesak - a.mendesak) || String(a.sejak || '').localeCompare(String(b.sejak || ''))).forEach(d => {
    const k = kodeKelompok(d.kelompok), g = d.giliran && (k === 'ulang_pemohon' || d.peran.some(r => peran.includes(r)));
    if (!g && !bolehTampilTunggu(k, peran)) return;
    const judul = g ? KELOMPOK[k][0] : khusus[k] || KELOMPOK[k][1], m = g ? giliran : tunggu;
    m.set(judul, [...(m.get(judul) || []), d]);
  });
  const kelompok = (m, g) => [...m.entries()].map(([judul, isi]) => { const lewat = g ? isi.filter(d => d.mandek).length : 0; return `<details class="kelompok" ${g ? 'open' : ''}><summary><b>${judul}</b> <span class="jumlah ${g ? 'giliran' : ''}">${isi.length}</span>${lewat ? ` <span class="teks-merah kecil">${lewat} lewat batas</span>` : ''}</summary>
    <table class="tabel-kartu tabel-ringkas"><thead><tr><th>Nomor</th><th>Uraian</th><th>${g ? 'Yang perlu dilakukan' : 'Langkah sekarang'}</th>${g ? '<th>Menunggu</th>' : ''}</tr></thead><tbody>${isi.map(d => `<tr><td data-label="Nomor"><a href="#/${d.jenis === 'formulir' ? 'f' : 'p'}/${d.id}">${esc(d.nomor)}</a></td>
      <td data-label="Uraian"><div>${esc(d.uraian)}${tandaMendesak(d.mendesak)}<div class="kecil">${esc(d.unit)} · ${rp(d.nilai)}</div></div></td>
      <td data-label="Langkah"><div>${esc(d.tugas)}${!g && d.peran.length ? `<div class="kecil">oleh ${esc(pelaku(d.peran))}</div>` : ''}</div></td>${g ? `<td data-label="Menunggu"><div>${tandaHari(d)}</div></td>` : ''}</tr>`).join('')}</tbody></table></details>`; }).join('');
  const n = [...giliran.values()].reduce((t, x) => t + x.length, 0);
  return `<section class="kartu sorot"><div class="kartu-judul"><h3>Perlu Anda kerjakan</h3><span class="angka-besar">${n}</span></div>${n ? kelompok(giliran, true) : '<p class="kecil">Tidak ada yang perlu Anda kerjakan sekarang.</p>'}</section>
    ${tunggu.size ? `<section class="kartu"><div class="kartu-judul"><h3>Menunggu pihak lain</h3><a class="kecil" href="#/pantau">Lihat pemantauan</a></div>${kelompok(tunggu, false)}</section>` : ''}`;
}

// Progres untuk pemohon (masukan No. 60), sampai barang diterima
const PERJALANAN = ['Disetujui KPA', 'Disiapkan PPK', 'Diperiksa PP', 'Dipesan', 'Barang diterima', 'Selesai'];
const POSISI = { ...Object.fromEntries(['perencana', 'pemohon', 'pptk', 'kapus'].map(x => ['ulang_' + x, 'Harga hasil survei sedang disetujui ulang'])), ppk_baru: 'Sedang disiapkan PPK', ppk_putus: 'Sedang disiapkan PPK', ppk_kembali: 'Sedang disiapkan PPK', pp_survei: 'PP sedang menyurvei harga', pp_reviu: 'Sedang diperiksa Pejabat Pengadaan',
  pesan: 'Pesanan sedang dibuat', barang: 'Sudah dipesan, menunggu barang dari penyedia', periksa: 'Barang sudah datang, sedang diperiksa', bast: 'Barang sudah diperiksa, serah terima sedang diproses',
  bapp: 'Barang sudah diterima, administrasi sedang diselesaikan', bast_pb: 'Barang sudah diterima, administrasi sedang diselesaikan', kinerja: 'Barang sudah diterima, administrasi sedang diselesaikan' };
const langkahJalan = r => ({ dikirim_ke_pp: 2, pemilihan: 3, kontrak: ['periksa', 'bast'].includes(r.kelompok) ? 4 : 3, diterima: 5, selesai: 6 })[r.status] ?? 1;
const posisiPaket = r => r.status === 'selesai' ? 'Pengadaan selesai' : POSISI[r.kelompok] || NAMA_STATUS[r.status];
const lamaPaket = r => r.status === 'selesai' || !r.kelompok ? '' : r.kelompok === 'barang' ? `${r.mandek ? 'melewati batas pesanan' : 'batas pesanan'} ${tgl(r.tenggat)}` : `di ${pelaku(r.peran)}, ${r.hari ? 'sudah ' + namaHari(r.hari) : 'mulai hari ini'}`;
const jejakJalan = r => { const kini = langkahJalan(r); return jejakHtml(PERJALANAN.map((nm, i) => ({ nm, ket: i === kini ? (kini === 5 ? 'administrasi akhir' : 'sekarang di sini') : '' })), kini, r.status === 'batal'); };
const ambilProgres = async ids => ids.length ? await rpc('progres_formulir', { p_formulir: ids }) : [];
// Kolom status di daftar formulir: tahap yang sedang berjalan, bukan hanya "disetujui"
function statusFormulir(r, progres) {
  const p = progres.filter(x => x.formulir_id === r.id);
  if (r.status !== 'disetujui' || !p.some(x => x.paket_id)) return label(r.status) + tandaMendesak(mendesakSah(r)) + (p[0] && r.status !== 'disetujui' ? `<div class="kecil tahap-kecil">${p[0].hari ? 'sudah ' + namaHari(p[0].hari) : 'mulai hari ini'}</div>` : '');
  return p.map(x => { const kini = langkahJalan(x); return `<div class="jalan-kecil"><span class="label ${x.status === 'selesai' ? 'hijau' : 'kuning'} lipat-teks">${esc(posisiPaket(x))}</span>
    <span class="ruas" role="img" aria-label="Langkah ${Math.min(kini + 1, 6)} dari 6">${PERJALANAN.map((n, i) => `<i class="${i < kini ? 'sudah' : i === kini ? 'kini' : ''}" title="${n}"></i>`).join('')}</span><div class="kecil">${p.length > 1 ? esc(x.nomor_paket) + ' · ' : ''}${esc(lamaPaket(x))}</div></div>`; }).join('') + tandaMendesak(mendesakSah(r));
}
// Mendesak diisi pemohon saat pengajuan dan terlihat di semua langkah (masukan No. 53)
const tandaMendesak = ya => ya ? ' <span class="label merah">Mendesak</span>' : '';
const mendesakSah = f => f.mendesak && f.mendesak_putusan !== 'tidak';
const alasanMendesak = f => `<div class="notis ${f.mendesak_putusan === 'tidak' ? 'kuning' : 'merah'}"><b>Permintaan mendesak${f.mendesak_putusan === 'disahkan' ? `, disahkan ${waktu(f.mendesak_pada)}` : f.mendesak_putusan === 'tidak' ? ' tidak disahkan. Diproses seperti permintaan biasa' : ', menunggu pengesahan Ka TU'}.</b> Alasan pemohon: ${esc(f.alasan_mendesak || '(belum ditulis)')}</div>`;
async function ambilTahap(ids) {
  const peta = new Map(); if (!ids.length) return peta;
  (await rpc('tahap_paket', { p_paket: [...new Set(ids)] })).forEach(b => {
    const t = peta.get(b.paket_id) || { ...b, tugas: [] };
    if (b.tugas) t.tugas.push({ nama: b.tugas, peran: b.peran }); peta.set(b.paket_id, t);
  });
  return peta;
}
const pelaku = peran => { const n = peran.map(p => NAMA_PERAN[p]); return n.length > 2 ? n.slice(0, -1).join(', ') + ', atau ' + n[n.length - 1] : n.join(' atau '); };
const tugasHtml = t => !t ? '' : t.tugas.length ? t.tugas.map(x => `<div>${esc(x.nama)} <span class="kecil">oleh ${esc(pelaku(x.peran))}</span></div>`).join('') : esc(NAMA_STATUS[t.status] || t.status);
// Judul halaman + jejak menu (masukan No. 23)
function judulHalaman(judul, jejak = [], ekor = '') {
  document.title = judul.replace(/<[^>]+>/g, '') + ' · SAPI';
  const remah = [['#/', 'Beranda'], ...jejak];
  return `<nav class="remah">${remah.map(([h, t], i) => h && i < remah.length - 1 ? `<a href="${h}">${esc(t)}</a>` : `<span>${esc(t)}</span>`).join(' › ')}</nav>
    <div class="judul-halaman"><h1>${judul}</h1>${ekor}</div>`;
}
// Pemberitahuan yang tetap tampil di halaman berikutnya (masukan No. 22)
function setNotis(teks, jenis = 'hijau') { S.notis = { teks, jenis }; }
function ambilNotis() {
  const n = S.notis; S.notis = null;
  return n ? `<div class="notis ${n.jenis}">${n.teks}</div>` : '';
}
// Jejak langkah: lengkap di komputer, satu baris di HP (masukan No. 13, 21)
function jejakHtml(langkah, kini, batal) {
  const lengkap = `<ol class="jejak">${langkah.map((l, i) => {
    const kelas = batal ? '' : i < kini ? 'selesai' : i === kini ? 'kini' : '';
    return `<li class="${kelas}" title="${esc(l.siapa || '')}"><span class="titik">${!batal && i < kini ? '✓' : i + 1}</span><span class="nm">${esc(l.nm)}</span><span class="kecil">${esc(l.ket || '')}</span></li>`;
  }).join('')}</ol>`;
  const k = Math.max(0, Math.min(kini, langkah.length - 1));
  const ringkas = `<div class="jejak-ringkas"><div><b>Langkah ${k + 1} dari ${langkah.length}:</b> ${esc(langkah[k].nm)}${langkah[k].ket ? ` <span class="kecil">(${esc(langkah[k].ket)})</span>` : ''}</div>
    <div class="kemajuan"><span style="width:${Math.round((batal ? 0 : k) / (langkah.length - 1) * 100)}%"></span></div></div>`;
  return lengkap + ringkas;
}

// ---------- masuk / keluar ----------
async function mulai() {
  const { data: { session } } = await sb.auth.getSession();
  sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT') location.reload(); });
  if (!session) return halamanMasuk();
  S.email = session.user.email;
  const id = await rpc('hubungkan_akun');
  if (!id) return halamanBelumTerdaftar();
  S.saya = (await q(sb.from('pegawai').select('*, unit(nama)').eq('id', id)))[0];
  if (S.saya.privasi_versi !== VERSI_PRIVASI) return halamanPersetujuan();
  S.peran = await q(sb.from('peran_pegawai').select('*').eq('pegawai_id', id));
  const hariIni = new Date().toISOString().slice(0, 10);
  S.semuaPeran = S.peran.filter(p => p.mulai <= hariIni && (!p.selesai || p.selesai >= hariIni));
  terapkanSebagai();
  if (punya('admin')) await hitungPendaftaran();
  gambarMenu();
  window.addEventListener('hashchange', arahkan);
  arahkan();
}
// "Coba sebagai" (masa uji coba, masukan No. 17): tampilan hanya memuat tugas peran yang dipilih.
const MODE_UJI = (typeof KONFIG !== 'undefined' && KONFIG.modeUji === false) ? false : true;
const simpanLokal = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { } };
const bacaLokal = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
function peranPejabat() { return [...new Set(S.semuaPeran.map(p => p.peran).filter(r => r !== 'pemohon'))]; }
function terapkanSebagai() {
  const daftar = peranPejabat();
  S.sebagai = MODE_UJI && daftar.length > 1 ? bacaLokal('cobaSebagai') : null;
  if (S.sebagai && !daftar.includes(S.sebagai)) S.sebagai = null;
  S.peran = S.sebagai ? S.semuaPeran.filter(p => p.peran === S.sebagai || p.peran === 'pemohon' || p.peran === 'admin') : S.semuaPeran;
}
function halamanMasuk() {
  $('#menu').innerHTML = '';
  $('#isi').innerHTML = `<div class="kartu masuk">
    <h1>Masuk ke SAPI</h1><p>Gunakan akun Gmail Anda. Bila belum terdaftar, Anda bisa mendaftar setelah masuk.</p>
    <button id="google" class="besar">Masuk dengan Google</button>
    <details><summary class="kecil">Tidak bisa masuk dengan Google?</summary>
    <p class="kecil">Kirim tautan masuk ke email Anda:</p>
    <input id="email" type="email" placeholder="nama@gmail.com"><button id="tautan" class="kedua">Kirim tautan masuk</button></details>
    <p class="kecil"><a href="privasi.html">Kebijakan privasi</a></p></div>`;
  $('#google').onclick = () => sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
  $('#tautan').onclick = async () => {
    const email = $('#email').value.trim().toLowerCase(); if (!email) return;
    await q(sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } }));
    pesan('Tautan masuk sudah dikirim. Buka email Anda.');
  };
}
// Persetujuan privasi saat pertama masuk (UU 27/2022 Pasal 20 ayat 2 huruf e, Pasal 21, Pasal 56 ayat 4).
// Naikkan VERSI_PRIVASI bila isi privasi.html berubah supaya persetujuan diminta lagi.
const VERSI_PRIVASI = '2026-12-20';
function halamanPersetujuan() {
  $('#menu').innerHTML = '<button id="keluar">Keluar</button>'; $('#keluar').onclick = () => sb.auth.signOut();
  $('#isi').innerHTML = `<div class="kartu persetujuan">
    <h1>Persetujuan pemrosesan data pribadi</h1>
    <p>Sebelum memakai sistem, mohon baca ringkasan berikut.</p>
    <ul>
      <li>Sistem memproses <b>nama, NIP/NRK, Gmail, unit, jabatan, dan peran</b> Anda, serta jejak paraf, persetujuan, dan catatan yang Anda buat.</li>
      <li>Tujuannya pelaksanaan tugas pengadaan barang/jasa BLUD Puskesmas Kecamatan Menteng (UU PDP Pasal 20 ayat 2 huruf e).</li>
      <li>Data disimpan di server Supabase wilayah <b>Singapura</b>, di luar wilayah hukum Indonesia. Untuk itu Puskesmas meminta persetujuan Anda (UU PDP Pasal 56 ayat 4).</li>
      <li>Data hanya dilihat pegawai sesuai perannya, disimpan sebagai arsip pengadaan sesuai jadwal retensi arsip, dan tidak dipakai untuk tujuan lain.</li>
      <li>Jangan menulis nama atau data pasien di kolom isian mana pun.</li>
    </ul>
    <p>Rincian lengkap dan hak Anda: <a href="privasi.html" target="_blank" rel="noopener">Pemberitahuan Privasi</a>.</p>
    <div class="tombol-baris"><button id="setuju" class="besar">Saya setuju</button><button id="tolak" class="kedua">Tidak setuju</button></div>
    <p class="kecil">Akun: ${esc(S.email)}</p></div>`;
  $('#setuju').onclick = async () => {
    $('#setuju').disabled = true;
    try { await rpc('setujui_privasi', { p_versi: VERSI_PRIVASI }); location.reload(); }
    catch (e) { $('#setuju').disabled = false; }
  };
  $('#tolak').onclick = () => {
    $('#isi').innerHTML = `<div class="kartu"><h1>Anda belum menyetujui</h1>
      <p>Tanpa persetujuan, sistem tidak dapat dipakai. Bila ada pertanyaan atau keberatan, hubungi pengelola pengadaan. Anda bisa kembali dan menyetujui kapan saja dengan memuat ulang halaman.</p>
      <button id="keluar2" class="kedua">Keluar</button></div>`;
    $('#keluar2').onclick = () => sb.auth.signOut();
  };
}
// Pengingat di setiap kotak isian bebas: jangan tulis data pasien (UU PDP; data kesehatan = data spesifik)
const TEKS_INGAT = 'Jangan tulis nama, nomor rekam medis, atau data pasien lain.';
function pasangPengingat(root) {
  root.querySelectorAll('textarea:not([data-ingat])').forEach(t => {
    t.dataset.ingat = '1';
    const p = document.createElement('p'); p.className = 'kecil ingat'; p.textContent = TEKS_INGAT;
    t.insertAdjacentElement('afterend', p);
  });
}
new MutationObserver(() => pasangPengingat(document.getElementById('isi'))).observe(document.getElementById('isi'), { childList: true, subtree: true });
// Pendaftaran Gmail (0032): hanya mencatat permintaan. Akses baru ada setelah admin menyetujui.
async function halamanBelumTerdaftar(ubah = false) {
  $('#menu').innerHTML = '<button id="keluar">Keluar</button>'; $('#keluar').onclick = () => sb.auth.signOut();
  const { pendaftaran: d, unit } = await rpc('pendaftaran_saya');
  const akun = `<p>Anda masuk dengan <b>${esc(S.email)}</b>. Bukan akun yang ingin dipakai? Tekan <b>Keluar</b>, lalu masuk dengan Gmail lain.</p>`;
  if (d && d.status === 'menunggu' && !ubah) {
    $('#isi').innerHTML = `<div class="kartu"><h1>Akun belum terdaftar</h1>
      <div class="notis kuning"><b>Pendaftaran terkirim, menunggu persetujuan admin.</b><br>${esc(d.nama)} · ${esc((unit || []).find(u => u.id === d.unit_id)?.nama || '')}<br><span class="kecil">Dikirim ${waktu(d.dibuat_pada)}</span></div>
      ${akun}<div class="tombol-baris"><button id="cek" class="besar">Periksa lagi</button><button id="ubah" class="kedua">Perbaiki isian</button></div></div>`;
    $('#cek').onclick = () => location.reload();
    $('#ubah').onclick = () => halamanBelumTerdaftar(true);
    return;
  }
  $('#isi').innerHTML = `<div class="kartu"><h1>Akun belum terdaftar</h1>
    ${d && d.status === 'ditolak' ? `<div class="notis merah"><b>Pendaftaran sebelumnya ditolak.</b> Alasan: ${esc(d.catatan)}<br>Anda bisa memperbaiki isian dan mengirim lagi.</div>` : ''}
    ${akun}<p>Pegawai Puskesmas Kecamatan Menteng dapat mendaftarkan Gmail ini. Admin memeriksa dan menyetujuinya sebelum sistem bisa dipakai.</p>
    <div class="grid"><label>Nama lengkap <span class="wajib">*</span><input id="d-nama" maxlength="100" autocomplete="name" value="${esc(d ? d.nama : '')}"></label>
    <label>Unit <span class="wajib">*</span><select id="d-unit"><option value="">(pilih unit)</option>${(unit || []).map(u => `<option value="${u.id}" ${d && d.unit_id === u.id ? 'selected' : ''}>${esc(u.nama)}</option>`).join('')}</select></label></div>
    <p class="kecil">Nama, unit, dan Gmail Anda disimpan untuk memeriksa pendaftaran ini. Lihat <a href="privasi.html" target="_blank" rel="noopener">Pemberitahuan Privasi</a>.</p>
    <button id="d-kirim" class="besar">Daftarkan Gmail ini</button></div>`;
  $('#d-kirim').onclick = async () => {
    const nama = $('#d-nama').value.trim(), u = $('#d-unit').value;
    if (nama.length < 3) return pesan('Isi nama lengkap Anda.', true);
    if (!u) return pesan('Pilih unit Anda.', true);
    $('#d-kirim').disabled = true;
    try { await rpc('ajukan_pendaftaran', { p_nama: nama, p_unit: u }); await halamanBelumTerdaftar(); }
    catch (e) { if ($('#d-kirim')) $('#d-kirim').disabled = false; }
  };
}
function gambarMenu() {
  const m = [['#/', 'Beranda'], ['#/baru', '+ Formulir baru']];
  m.push(['#/pantau', 'Pemantauan']);
  if (['perencana', 'pptk', 'kapus', 'ka_tu', 'admin'].some(punya)) m.push(['#/anggaran', 'Anggaran']);
  if (punya('pengadministrasi') || punya('admin') || punya('ppk') || punya('ka_tu')) m.push(['#/ttd', 'Tanda tangan basah']);
  if (punya('ppk')) m.push(['#/gabung', 'Gabung mingguan']);
  if (bisaKelolaPenyedia()) m.push(['#/penyedia', 'Penyedia']);
  if (bisaAmbilNomor()) m.push(['#/nomor', 'Ambil nomor']);
  if (punya('admin')) m.push(['#/admin', 'Pegawai & peran' + (S.jumlahDaftar ? ` (${S.jumlahDaftar})` : '')]);
  const daftar = peranPejabat();
  const pilihSebagai = MODE_UJI && daftar.length > 1 ? `<label class="sebagai">Coba sebagai
    <select id="sebagai"><option value="">Semua peran</option>${daftar.map(r => `<option value="${r}" ${r === S.sebagai ? 'selected' : ''}>${esc(NAMA_PERAN[r] || r)}</option>`).join('')}</select></label>` : '';
  $('#menu').innerHTML = m.map(([h, t]) => `<a href="${h}" data-hal="${h}">${t}</a>`).join('') + pilihSebagai +
    `<a href="privasi.html" class="kecil">Privasi</a><span class="nama-akun">${esc(S.saya.nama)}</span><button id="keluar" title="${esc(S.email)}">Keluar</button>`;
  $('#keluar').onclick = () => sb.auth.signOut();
  if ($('#sebagai')) $('#sebagai').onchange = e => {
    simpanLokal('cobaSebagai', e.target.value || null); terapkanSebagai(); gambarMenu();
    setNotis(e.target.value ? `Sekarang Anda mencoba sebagai <b>${esc(NAMA_PERAN[e.target.value])}</b>. Hanya tugas peran ini yang ditampilkan.` : 'Sekarang menampilkan semua peran Anda.');
    arahkan();
  };
  $('#siapa').textContent = S.saya.nama + (S.sebagai ? ' · sebagai ' + (NAMA_PERAN[S.sebagai] || S.sebagai) : '');
  const tm = $('#tombol-menu');
  if (tm) tm.onclick = () => document.body.classList.toggle('menu-buka');
}
function arahkan() {
  const [, hal, idMentah] = (location.hash || '#/').split('?')[0].split('/');
  const peta = { '': beranda, baru: formulirBaru, f: detailFormulir, p: detailPaket, s: cetakSurat, ttd: halamanTtd, nomor: halamanNomor, gabung: halamanGabung, pantau: halamanPantau, penyedia: halamanPenyedia, contoh: cetakContohPermohonan, nilai: cetakPenilaian, cetak: halamanCetak, bagi: cetakPembagian, admin: halamanAdmin, anggaran: halamanAnggaran };
  window.onbeforeunload = null; $('#isi').oninput = null; $('#isi').onchange = null;
  document.body.classList.remove('menu-buka');
  const kini = '#/' + (hal || '');
  document.querySelectorAll('#menu a').forEach(a => a.classList.toggle('aktif', a.dataset.hal === kini || (kini === '#/' && a.dataset.hal === '#/')));
  window.scrollTo(0, 0);
  (peta[hal] || beranda)(idMentah).catch(e => console.error(e));
}

// Di HP semua tabel tampil sebagai kartu (v23): judul kolom disalin ke tiap sel
function siapkanKartu() {
  document.querySelectorAll('#isi .tabel-gulir > table').forEach(t => {
    if (t.closest('.surat') || t.dataset.kartu) return;
    t.dataset.kartu = '1'; t.classList.add('tabel-kartu');
    const [kepala, ...baris] = t.rows, judul = [...kepala.cells].map(c => c.textContent.trim());
    if (!kepala.querySelector('th')) return;
    kepala.classList.add('kepala');
    const utama = Math.max(0, judul.findIndex(j => j && j !== 'Pisah'));
    baris.forEach(tr => [...tr.cells].forEach((c, i) => {
      if (tr.cells.length !== judul.length) return;
      c.dataset.label = judul[i]; if (i === utama) c.classList.add('sel-judul'); else if (!judul[i]) c.classList.add('sel-tombol');
      if (c.childNodes.length > 1) { const d = document.createElement('div'); d.append(...c.childNodes); c.append(d); }
    }));
  });
}
new MutationObserver(siapkanKartu).observe(document.getElementById('isi'), { childList: true, subtree: true });

// ---------- beranda ----------
async function beranda() {
  const isi = $('#isi'); isi.innerHTML = '<p>Memuat…</p>';
  const kolom = 'id,nomor,status,mendesak,mendesak_putusan,keperluan,tanggal,unit(nama)';
  const [daftar, notifikasi, milik, semua] = await Promise.all([rpc('daftar_kerja'), kotakPemberitahuan(),
    q(sb.from('formulir').select(kolom + ',dibuat_pada').eq('pemohon_id', S.saya.id).order('dibuat_pada', { ascending: false }).limit(50)),
    pejabat() ? q(sb.from('formulir').select(kolom + ',pemohon:pegawai!formulir_pemohon_id_fkey(nama)').neq('status', 'draf').order('diperbarui_pada', { ascending: false }).limit(30)) : []]);
  const progres = await ambilProgres([...new Set([...milik, ...semua].filter(r => r.status !== 'draf').map(r => r.id))]);
  const belumAjukan = milik.filter(r => ['draf', 'dikembalikan'].includes(r.status));
  const tabelF = (d, pem) => `<table class="tabel-kartu tabel-ringkas"><thead><tr><th>Nomor</th><th>Unit</th>${pem ? '<th>Pemohon</th>' : ''}<th>Keperluan</th><th>Sampai di mana</th></tr></thead><tbody>${d.map(r => `<tr><td data-label="Nomor"><a href="#/f/${r.id}">${esc(r.nomor || '(draf)')}</a></td><td data-label="Unit">${esc(r.unit?.nama)}</td>${pem ? `<td data-label="Pemohon">${esc(r.pemohon?.nama)}</td>` : ''}<td data-label="Keperluan">${esc(r.keperluan)}</td><td data-label="Sampai di mana"><div>${statusFormulir(r, progres)}</div></td></tr>`).join('')}</tbody></table>`;
  isi.innerHTML = `${judulHalaman('Beranda')}${ambilNotis()}
    <p class="kecil">Selamat datang, <b>${esc(S.saya.nama)}</b> · ${esc(S.saya.unit?.nama || 'Unit belum diisi')}${S.sebagai ? ` · sedang mencoba sebagai <b>${esc(NAMA_PERAN[S.sebagai])}</b>` : ''}</p>
    ${belumAjukan.length ? `<section class="kartu peringatan"><div class="kartu-judul"><h3>Draf belum diajukan (${belumAjukan.length})</h3></div>
      <p class="kecil">Formulir di bawah ini <b>belum masuk</b> ke alur paraf. Buka, periksa, lalu tekan <b>Ajukan</b>.</p>
      <ul class="daftar-draf">${belumAjukan.map(r => `<li><a href="#/f/${r.id}">${esc(r.nomor || 'Draf tanpa nomor')}</a> · ${esc(r.keperluan || '(keperluan belum diisi)')} ${label(r.status)} <a class="tombol kecil-tombol" href="#/f/${r.id}">Buka & ajukan</a></li>`).join('')}</ul></section>` : ''}
    ${notifikasi}${pejabat() || daftar.length ? daftarKerja(daftar) : ''}
    <section class="kartu"><div class="kartu-judul"><h3>Formulir saya</h3><a class="tombol" href="#/baru">+ Formulir baru</a></div>
    ${milik.length ? tabelF(milik) : '<p class="kecil">Belum ada formulir.</p>'}</section>
    ${semua.length ? `<details class="kartu lipat"><summary><b>Formulir terbaru dari semua unit</b> <span class="kecil">(${semua.length})</span></summary>${tabelF(semua, true)}</details>` : ''}`;
  pasangPemberitahuan();
}

// ---------- pemantauan (masukan No. 59) ----------
const ALUR = [['Persetujuan', [['PJ Gudang', ['paraf_pj_gudang']], ['Pengurus Barang', ['paraf_pengurus_barang']], ['Perencana', ['paraf_perencana', 'ditahan']], ['Harga dari PP', ['pp_harga']], ['Atasan unit', ['paraf_atasan_unit']], ['PPTK', ['paraf_pptk']], ['Ka TU', ['paraf_ka_tu']], ['KPA', ['paraf_kapus']]]],
  ['Pengadaan', [['Disiapkan PPK', ['ppk_baru', 'ppk_putus', 'ppk_kembali']], ['Survei PP', ['pp_survei']], ['Persetujuan ulang', ['ulang_perencana', 'ulang_pemohon', 'ulang_pptk', 'ulang_kapus']], ['Reviu PP', ['pp_reviu']], ['Pembuatan pesanan', ['pesan']], ['Menunggu barang', ['barang']], ['Pemeriksaan & BAST', ['periksa', 'bast']], ['Administrasi akhir', ['bapp', 'bast_pb', 'kinerja']]]]];
const pihak = d => d.kelompok === 'barang' ? 'penyedia' : d.peran[0];
const namaPihak = p => p === 'penyedia' ? 'Penyedia (menunggu barang)' : p === 'kapus' ? 'KPA' : NAMA_PERAN[p] || p;
async function halamanPantau() {
  const isi = $('#isi'); isi.innerHTML = '<p>Memuat…</p>';
  const r = await rpc('pantau_ringkas');
  const rinci = r.rinci && ['ppk', 'kapus', 'pptk', 'ka_tu'].some(punya) ? await rpc('pantau_rinci') : null;
  const hitung = kode => r.tahap.filter(t => kode.includes(t.kelompok)).reduce((a, t) => [a[0] + t.jumlah, a[1] + t.mandek], [0, 0]);
  const kembali = hitung(['dikembalikan'])[0], paraf = r.tahap.filter(t => t.kelompok.startsWith('paraf_') || ['ditahan', 'dikembalikan', 'pp_harga'].includes(t.kelompok)).reduce((a, t) => a + t.jumlah, 0);
  const puncak = Math.max(1, ...r.peran.map(p => p.jumlah)), el = rinci ? 'button type="button"' : 'div', tutup = rinci ? 'button' : 'div';
  const simpul = ([nama, kode], i) => { const [n, m] = hitung(kode); return `<li class="${n ? '' : 'kosong'}"><${el} class="simpul" ${rinci ? `data-tahap="${kode.join(',')}" data-nama="${esc(nama)}" ${n ? '' : 'disabled'}` : ''}><span class="bulat">${n}</span><span class="nm">${esc(nama)}</span><span class="lewat">${m ? `⚠ ${m} lewat batas` : ''}</span></${tutup}></li>`; };
  isi.innerHTML = `${judulHalaman('Pemantauan pengadaan', [['', 'Pemantauan']])}
    <div class="ubin"><div><b>${r.total}</b><span>sedang berjalan</span></div><div><b>${paraf}</b><span>dalam persetujuan</span></div><div><b>${r.total - paraf}</b><span>dalam pengadaan</span></div><div class="${r.mandek ? 'awas' : ''}"><b>${r.mandek ? '⚠ ' : ''}${r.mandek}</b><span>lewat batas waktu</span></div></div>
    ${kotak('Posisi saat ini', `${ALUR.map(([judul, d]) => `<h4>${judul}</h4><ol class="alur">${d.map(simpul).join('')}</ol>`).join('')}${kembali ? `<p class="kecil">${kembali} formulir dikembalikan dan menunggu diperbaiki pemohon.</p>` : ''}`)}
    ${kotak('Sedang ditunggu dari siapa', r.peran.length ? `<div class="legenda"><span><i class="aman"></i>dalam batas waktu</span><span><i class="lewat"></i>lewat batas waktu</span></div>
      <div class="batang">${r.peran.map(p => `<${el} class="baris-batang" ${rinci ? `data-pihak="${p.peran}"` : ''} title="${esc(namaPihak(p.peran))}: ${p.jumlah - p.mandek} dalam batas, ${p.mandek} lewat batas"><span class="nm">${esc(namaPihak(p.peran))}</span>
        <span class="lajur">${p.jumlah - p.mandek ? `<i class="aman" style="width:${(p.jumlah - p.mandek) / puncak * 100}%"></i>` : ''}${p.mandek ? `<i class="lewat" style="width:${p.mandek / puncak * 100}%"></i>` : ''}</span><span class="nilai"><b>${p.jumlah}</b>${p.mandek ? ` <span class="kecil">(${p.mandek} lewat)</span>` : ''}</span></${tutup}>`).join('')}</div>` : '<p class="kecil">Tidak ada pekerjaan yang sedang berjalan.</p>')}
    <details class="jelas"><summary>Kapan disebut lewat batas?</summary><div>Lewat batas berarti sudah lebih dari ${r.batas} hari kerja di pihak yang sama. Untuk permintaan mendesak, batasnya 1 hari kerja. Untuk barang yang sudah dipesan, batasnya mengikuti tanggal batas pesanan. Permintaan yang ditahan karena anggaran tidak dihitung lewat batas.${rinci ? '' : ' Halaman ini hanya menampilkan jumlah.'}</div></details>
    ${rinci ? '<div id="rincian"></div>' : ''}`;
  if (!rinci) return;
  const lama = Math.max(r.batas + 1, ...rinci.map(d => d.hari));
  const gambar = (saring, judul) => {
    const d = rinci.filter(saring);
    $('#rincian').innerHTML = kotak(`${judul} <span class="kecil">(${new Set(d.map(x => x.jenis + x.id)).size})</span>`, `${judul !== 'Semua yang berjalan' ? '<p><button class="kedua kecil-tombol" id="semua">Tampilkan semua</button></p>' : '<p class="kecil">Yang paling lama ada di atas. Tekan angka atau batang di atas untuk menyaring daftar ini.</p>'}
      ${d.length ? `<table class="tabel-kartu"><thead><tr><th>Nomor</th><th>Uraian</th><th>Ditunggu dari</th><th>Lama</th><th class="angka">Nilai</th></tr></thead><tbody>${d.map(x => `<tr><td data-label="Nomor"><a href="#/${x.jenis === 'formulir' ? 'f' : 'p'}/${x.id}">${esc(x.nomor)}</a></td><td data-label="Uraian"><div>${esc(x.uraian)}${tandaMendesak(x.mendesak)}<div class="kecil">${esc(x.unit)}</div></div></td>
        <td data-label="Ditunggu dari"><div>${esc(namaPihak(pihak(x)))}<div class="kecil">${esc(x.tugas)}</div></div></td><td data-label="Lama"><div class="lama">${tandaHari(x)}${x.kelompok === 'barang' ? '' : `<span class="lajur"><i class="${x.mandek ? 'lewat' : 'aman'}" style="width:${Math.max(3, x.hari / lama * 100)}%"></i></span>`}</div></td><td class="angka" data-label="Nilai">${rp(x.nilai)}</td></tr>`).join('')}</tbody></table>` : '<p class="kecil">Tidak ada.</p>'}`);
    if ($('#semua')) $('#semua').onclick = () => gambar(() => true, 'Semua yang berjalan');
  };
  gambar(() => true, 'Semua yang berjalan');
  const pilih = (saring, judul) => { gambar(saring, judul); $('#rincian').scrollIntoView({ behavior: 'smooth' }); };
  // Satu paket dihitung sekali per tahap, jadi saringannya memakai langkah paling awal seperti di basis data
  const awal = new Map(); [...rinci].sort((a, b) => a.urut - b.urut || b.mandek - a.mandek).forEach(d => { if (!awal.has(d.jenis + d.id)) awal.set(d.jenis + d.id, d); });
  isi.querySelectorAll('[data-tahap]').forEach(b => b.onclick = () => { const k = b.dataset.tahap.split(','); pilih(d => awal.get(d.jenis + d.id) === d && k.includes(d.kelompok), b.dataset.nama); });
  isi.querySelectorAll('[data-pihak]').forEach(b => b.onclick = () => pilih(d => pihak(d) === b.dataset.pihak, 'Ditunggu dari ' + namaPihak(b.dataset.pihak)));
}

// ---------- formulir baru / ubah draf ----------
async function formulirBaru() { return editorFormulir(null); }

// ===== Excel (SheetJS dimuat hanya saat dibutuhkan) =====
const KOLOM_EXCEL = [['nama', 'Nama barang/jasa'], ['spesifikasi', 'Spesifikasi'], ['jumlah', 'Jumlah'], ['satuan', 'Satuan'],
  ['harga', 'Harga satuan (Rp, sudah termasuk pajak)'], ['keterangan', 'Keterangan'], ['modal', 'Usulan modal (Ya/Tidak)']];
function muatSheetJS() {
  if (window.XLSX) return Promise.resolve();
  return new Promise((ok, gagal) => {
    const s = document.createElement('script'); s.src = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
    s.integrity = 'sha384-EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT'; s.crossOrigin = 'anonymous'; // SRI (20 Des 2026)
    s.onload = ok; s.onerror = () => gagal(new Error('Pembaca Excel gagal dimuat. Periksa koneksi internet lalu coba lagi.'));
    document.head.appendChild(s);
  });
}
function angkaExcel(v) {
  if (typeof v === 'number') return v;
  let t = String(v ?? '').replace(/rp/ig, '').replace(/\s/g, '');
  if (!t) return null;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t) || /,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else t = t.replace(/,/g, '');
  const n = Number(t); return isFinite(n) ? n : null;
}
function bacaBarisExcel(aoa) {
  const norm = x => String(x ?? '').toLowerCase().replace(/[^a-z]/g, '');
  const kunci = { nama: ['nama'], spesifikasi: ['spesifikasi', 'spek'], jumlah: ['jumlah', 'volume', 'vol'], satuan: ['satuan'], harga: ['harga'], keterangan: ['keterangan', 'ket'], modal: ['modal'] };
  const iJudul = aoa.findIndex(r => r.some(c => norm(c).startsWith('nama')));
  if (iJudul < 0) throw new Error('Kolom "Nama barang/jasa" tidak ditemukan. Gunakan berkas dari tombol "Unduh format Excel".');
  const kol = {};
  aoa[iJudul].forEach((c, i) => { const n = norm(c); for (const [k, daftar] of Object.entries(kunci)) if (kol[k] == null && daftar.some(d => n.startsWith(d) || (k === 'modal' && n.includes('modal')))) { kol[k] = i; break; } });
  const ambil = (r, k) => kol[k] == null ? '' : r[kol[k]];
  return aoa.slice(iJudul + 1).map(r => ({
    nama: String(ambil(r, 'nama') ?? '').trim(), spesifikasi: String(ambil(r, 'spesifikasi') ?? '').trim() || null,
    jumlah: angkaExcel(ambil(r, 'jumlah')), satuan: String(ambil(r, 'satuan') ?? '').trim(), harga: angkaExcel(ambil(r, 'harga')),
    keterangan: String(ambil(r, 'keterangan') ?? '').trim() || null, modal: /^(ya|y|1|true|v|✓)$/i.test(String(ambil(r, 'modal') ?? '').trim())
  })).filter(b => b.nama);
}
async function editorFormulir(f, pulih) {
  const [unit, item0] = await Promise.all([
    q(sb.from('unit').select('id,nama,klaster,keterangan,jenis').eq('aktif', true).order('nama')),
    f ? q(sb.from('formulir_item').select('*').eq('formulir_id', f.id).order('urut')) : Promise.resolve([])]);
  const kunciLokal = 'isianFormulir:' + (f ? f.id : 'baru') + ':' + S.saya.id;
  // Isian yang belum tersimpan (masukan No. 18)
  if (!pulih) {
    let simpanan = null; try { simpanan = JSON.parse(bacaLokal(kunciLokal) || 'null'); } catch (e) { }
    if (simpanan && (!f || new Date(simpanan.pada) > new Date(f.diperbarui_pada))) S.tawarPulih = simpanan; else S.tawarPulih = null;
  }
  const nilai = pulih ? { ...(f || {}), ...pulih.kepala } : (f || { unit_id: S.saya.unit_id, tahun: KONFIG.tahunAnggaranBawaan, gudang: '', jenis_rutin: 'rutin', jenis_kategori: 'medis' });
  const item = pulih ? pulih.baris : item0;
  const pilih = (arr, v) => arr.map(([k, t]) => `<option value="${esc(k)}" ${String(k) === String(v ?? '') ? 'selected' : ''}>${esc(t)}</option>`).join('');
  const namaUnit = u => u.nama + (u.keterangan ? ' (' + u.keterangan + ')' : '');
  const grupUnit = [1, 2, 3, 4, 5].map(k => [NAMA_KLASTER[k], unit.filter(u => u.klaster === k)])
    .concat([['Pustu', unit.filter(u => u.klaster == null)]]).filter(([, d]) => d.length);
  const opsiUnit = `<option value="">(pilih unit/ruangan)</option>` + grupUnit.map(([g, d]) => `<optgroup label="${esc(g)}">${d.map(u => `<option value="${u.id}" ${u.id === nilai.unit_id ? 'selected' : ''}>${esc(namaUnit(u))}</option>`).join('')}</optgroup>`).join('');
  const judul = f ? 'Ubah formulir ' + esc(f.nomor || '(draf)') : 'Formulir permintaan baru';
  $('#isi').innerHTML = `${judulHalaman(judul, f ? [['#/f/' + f.id, 'Formulir ' + (f.nomor || '(draf)')], ['', 'Ubah isi']] : [['', 'Formulir baru']])}
   ${S.tawarPulih && !pulih ? `<div class="notis kuning" id="tawar-pulih">Ada isian yang belum tersimpan dari ${waktu(S.tawarPulih.pada)}. <button id="pulihkan" class="kecil-tombol">Pulihkan</button> <button id="buang" class="kedua kecil-tombol">Buang</button></div>` : ''}
   ${f && f.catatan_pengembalian ? `<div class="kartu peringatan"><b>Catatan pengembalian:</b> ${esc(f.catatan_pengembalian)}</div>` : ''}
   <section class="kartu"><div class="kartu-judul"><h3>1. Data permintaan</h3></div><div class="grid">
    <label class="penuh">Unit/ruangan <span class="wajib">*</span><select id="unit">${opsiUnit}</select><span class="kecil" id="info-klaster"></span></label>
    <label>Gudang tujuan <span class="wajib">*</span><select id="gudang"><option value="">(terisi otomatis dari barang)</option>${pilih(Object.entries(NAMA_GUDANG), nilai.gudang)}</select><span class="kecil">Terisi sendiri saat barang dipilih dari daftar gudang. Untuk permintaan dapur, pilih Dapur sendiri karena daftar barangnya belum ada.</span></label>
    <label>Kategori<select id="kategori">${pilih([['medis', 'Medis'], ['non_medis', 'Non-medis'], ['gedung', 'Gedung']], nilai.jenis_kategori)}</select></label>
    <label>Jenis<select id="rutin">${pilih([['rutin', 'Rutin'], ['non_rutin', 'Non-rutin']], nilai.jenis_rutin)}</select></label>
    <label>Tahun anggaran<input id="tahun" type="number" value="${esc(nilai.tahun)}"></label>
    <label>Kegiatan (boleh kosong)<input id="kegiatan" value="${esc(nilai.kegiatan)}" placeholder="mis. Monitoring dan evaluasi UKS"></label>
    <label class="penuh">Keperluan (uraian singkat) <span class="wajib">*</span><textarea id="keperluan" placeholder="mis. Pemenuhan kebutuhan ATK ruang TU triwulan I">${esc(nilai.keperluan)}</textarea></label>
    <div class="penuh"><label class="centang"><input type="checkbox" id="mendesak" ${nilai.mendesak ? 'checked' : ''}> Permintaan mendesak</label>
     <span class="kecil">Centang hanya bila tidak bisa menunggu penggabungan mingguan. Sifat mendesak disahkan Ka TU. Paraf tetap lengkap; tandanya terlihat oleh semua pemaraf, PPK, dan PP.</span>
     <label id="wadah-mendesak" ${nilai.mendesak ? '' : 'hidden'}>Alasan mendesak <span class="wajib">*</span><textarea id="alasan-mendesak" maxlength="1000" placeholder="mis. Stok habis 2 Januari 2027, pelayanan UGD terhenti bila barang belum datang">${esc(nilai.alasan_mendesak)}</textarea></label></div>
   </div></section>
   <section class="kartu"><div class="kartu-judul"><h3>2. Daftar barang/jasa</h3></div>
   <p class="kecil">Ketik minimal 2 huruf untuk mencari di daftar barang gudang.</p><details class="jelas"><summary>Penjelasan</summary><div>Bila dipilih dari daftar, satuan, harga gudang, stok, dan gudang tujuan terisi otomatis (harga tetap boleh diubah). Bila tidak ada, ketik nama barang baru dan pilih gudang tujuan sendiri. Harga yang diisi adalah harga <b>sudah termasuk pajak</b>. Untuk barang modal/aset (mis. AC, meja, alat kesehatan), centang "Usulan barang modal/aset"; keputusan akhir ada di Pengurus Barang.</div></details>
   <label class="centang"><input type="checkbox" id="tanpa-harga" ${nilai.tanpa_harga ? 'checked' : ''}> Perbaikan atau pemeliharaan yang harganya belum diketahui</label>
   <span class="kecil">Kolom harga boleh dikosongkan. Jelaskan kerusakan atau pekerjaannya di kolom spesifikasi; Pejabat Pengadaan akan meminta harga penawaran, lalu formulir kembali ke Perencana.</span>
   <div id="daftar-item"></div>
   <button class="kedua" id="tambah">+ Tambah barang</button>
   <span class="excel-wadah"><button class="kedua" id="unduh-format">Unduh format Excel</button> <label class="tombol kedua" for="unggah-excel">Unggah Excel</label><input type="file" id="unggah-excel" accept=".xlsx,.xls,.csv" hidden></span>
   <div class="kecil">Banyak barang? Unduh format Excel, isi, lalu unggah. Barang langsung masuk ke daftar di atas dan tetap bisa diperiksa/diubah sebelum disimpan. Baris berwarna kuning perlu dicek.</div>
   <p class="total">Total perkiraan: <span id="total"></span></p></section>
   <div class="aksi-bawah"><button id="ajukan-langsung" class="besar">Simpan & ajukan</button> <button id="simpan" class="kedua">Simpan draf</button> ${f ? `<a class="tombol kedua" href="#/f/${f.id}">Batal ubah</a>` : ''}
   <div class="kecil">"Simpan draf" belum mengirim formulir ke alur paraf. Isian juga tersimpan sementara di perangkat ini setiap kali Anda mengetik.</div></div>`;
  if ($('#pulihkan')) {
    $('#pulihkan').onclick = () => { const p = S.tawarPulih; S.tawarPulih = null; editorFormulir(f, p); };
    $('#buang').onclick = () => { simpanLokal(kunciLokal, null); S.tawarPulih = null; $('#tawar-pulih').remove(); };
  }
  const infoKlaster = () => {
    const u = unit.find(x => x.id === $('#unit').value);
    $('#info-klaster').textContent = u ? 'Klaster otomatis: ' + NAMA_KLASTER_PENDEK(u.klaster) : '';
  };
  $('#unit').onchange = infoKlaster; infoKlaster();
  const aturHarga = () => document.body.classList.toggle('tanpa-harga', !!$('#tanpa-harga')?.checked);
  $('#tanpa-harga').onchange = aturHarga; aturHarga();
  $('#mendesak').onchange = () => { $('#wadah-mendesak').hidden = !$('#mendesak').checked; };
  const KATEGORI_GUDANG = { farmasi: 'medis', alkes: 'medis', lab: 'medis', non_alkes: 'non_medis', dapur: 'non_medis' };
  const aturGudang = g => { $('#gudang').value = g; if (KATEGORI_GUDANG[g]) $('#kategori').value = KATEGORI_GUDANG[g]; };
  $('#gudang').onchange = () => aturGudang($('#gudang').value);
  const wadah = $('#daftar-item');
  let kotor = false;
  const tandai = () => {
    kotor = true;
    clearTimeout(tandai.t); tandai.t = setTimeout(() => { if ($('#unit')) simpanLokal(kunciLokal, JSON.stringify({ pada: new Date().toISOString(), ...kumpulkan() })); }, 400);
  };
  window.onbeforeunload = e => { if (kotor) { e.preventDefault(); e.returnValue = ''; } };
  const tambahBaris = (it = {}) => {
    const d = document.createElement('div'); d.className = 'baris-barang'; d.dataset.id = it.id || ''; d.dataset.barang = it.barang_id || ''; d.dataset.gudang = it.gudang_barang || (it.barang_id ? nilai.gudang || '' : '');
    d.innerHTML = `<div class="no"></div>
      <label class="nama-wadah">Nama barang/jasa <span class="wajib">*</span><input class="nama" value="${esc(it.nama)}" autocomplete="off" placeholder="ketik untuk mencari…"><div class="cari-hasil" hidden></div></label>
      <label class="spek-wadah">Spesifikasi<input class="spek" value="${esc(it.spesifikasi)}" placeholder="mis. ukuran folio, 70 gsm, warna putih, isi 500 lembar/rim, merek setara"></label>
      <label>Jumlah <span class="wajib">*</span><input class="jml" type="number" min="0" step="any" value="${esc(it.jumlah_diminta)}"></label>
      <label>Satuan <span class="wajib">*</span><input class="satuan" value="${esc(it.satuan)}" placeholder="rim/box/pcs"></label>
      <label>Harga satuan (Rp, sudah termasuk pajak) <span class="wajib wajib-harga">*</span><input class="harga" type="number" min="0" step="any" value="${esc(Number(it.harga_satuan) ? it.harga_satuan : '')}"><span class="kecil sumber-harga"></span></label>
      <label>Stok gudang (bila tahu)<input class="stok" type="number" step="any" value="${esc(it.stok_gudang)}"><span class="kecil sumber-stok"></span></label>
      <label class="ket-wadah">Keterangan<input class="ket" value="${esc(it.keterangan)}" placeholder="boleh kosong; jangan tulis data pasien"></label>
      <label class="centang modal-wadah"><input type="checkbox" class="usul-modal" ${it.usulan_modal ? 'checked' : ''}> Usulan barang modal/aset <span class="kecil">(diputuskan Pengurus Barang)</span></label>
      <div class="subtotal"></div>
      <button class="kedua-bahaya hapus" title="Hapus barang ini">Hapus</button>`;
    wadah.appendChild(d); nomori();
    d.querySelector('.hapus').onclick = () => { d.remove(); nomori(); hitung(); tandai(); };
    d.querySelectorAll('.jml,.harga').forEach(i => i.oninput = hitung);
    const nama = d.querySelector('.nama'), hasil = d.querySelector('.cari-hasil');
    nama.oninput = () => {
      d.dataset.barang = ''; d.dataset.gudang = ''; d.querySelector('.sumber-harga').textContent = ''; d.querySelector('.sumber-stok').textContent = '';
      clearTimeout(nama.t); nama.t = setTimeout(async () => {
        const kata = nama.value.trim(); if (kata.length < 2) { hasil.hidden = true; return; }
        const data = await q(sb.from('master_barang').select('id,kode,nama,satuan,merk,harga_satuan,stok,stok_per,ganda,gudang').eq('aktif', true).ilike('nama', `%${kata}%`).limit(20));
        hasil.innerHTML = data.map(b => `<div data-b='${esc(JSON.stringify(b))}'><b>${esc(b.nama)}</b><br><span class="kecil">${esc(NAMA_GUDANG[b.gudang] || '')} · ${esc(b.satuan || '')}${b.merk ? ' · ' + esc(b.merk) : ''}${b.harga_satuan != null ? ' · harga gudang ' + rp(b.harga_satuan) : ''}${b.stok != null ? ' · stok ' + angka(b.stok) + (b.stok_per ? ' per ' + tgl(b.stok_per) : '') : ''}${b.ganda ? ' · (nama ganda)' : ''}</span></div>`).join('') || '<div class="kecil">Tidak ditemukan di daftar gudang. Barang baru akan dicatat sesuai ketikan; pilih gudang tujuan sendiri.</div>';
        hasil.hidden = false;
        hasil.querySelectorAll('div[data-b]').forEach(x => x.onclick = () => {
          const b = JSON.parse(x.dataset.b);
          const g = $('#gudang').value;
          const lain = [...wadah.querySelectorAll('.baris-barang')].some(y => y !== d && y.dataset.gudang);
          if (g && b.gudang && b.gudang !== g && lain) {
            hasil.hidden = true;
            return pesan(`"${b.nama}" ada di gudang ${NAMA_GUDANG[b.gudang]}, sedangkan formulir ini untuk gudang ${NAMA_GUDANG[g]}. Buat formulir terpisah untuk barang ini.`, true);
          }
          if (b.gudang) aturGudang(b.gudang);
          d.dataset.barang = b.id; d.dataset.gudang = b.gudang || ''; nama.value = b.nama;
          d.querySelector('.satuan').value = b.satuan || '';
          if (b.harga_satuan != null) { d.querySelector('.harga').value = b.harga_satuan; d.querySelector('.sumber-harga').textContent = 'dari harga gudang'; }
          d.querySelector('.stok').value = b.stok != null ? b.stok : ''; d.querySelector('.sumber-stok').textContent = b.stok != null && b.stok_per ? 'menurut sheet gudang per ' + tgl(b.stok_per) : ''; hasil.hidden = true; hitung(); tandai();
        });
      }, 300);
    };
    nama.onblur = () => setTimeout(() => hasil.hidden = true, 200);
  };
  const nomori = () => wadah.querySelectorAll('.baris-barang .no').forEach((x, i) => x.textContent = 'Barang ' + (i + 1));
  const hitung = () => {
    let t = 0;
    wadah.querySelectorAll('.baris-barang').forEach(d => { const s = (+d.querySelector('.jml').value || 0) * (+d.querySelector('.harga').value || 0); t += s; d.querySelector('.subtotal').textContent = s ? 'Jumlah: ' + rp(s) : ''; });
    $('#total').textContent = rp(t);
  };
  const kumpulkan = () => ({
    kepala: { unit_id: $('#unit').value || null, tahun: +$('#tahun').value, gudang: $('#gudang').value || null,
      jenis_rutin: $('#rutin').value, jenis_kategori: $('#kategori').value,
      kegiatan: $('#kegiatan').value, keperluan: $('#keperluan').value,
      tanpa_harga: $('#tanpa-harga').checked, mendesak: $('#mendesak').checked, alasan_mendesak: $('#mendesak').checked ? $('#alasan-mendesak').value.trim() || null : null },
    baris: [...wadah.querySelectorAll('.baris-barang')].map((d, i) => ({ id: d.dataset.id || undefined, urut: i + 1,
      barang_id: d.dataset.barang || null, gudang_barang: d.dataset.gudang || '', nama: d.querySelector('.nama').value.trim(), spesifikasi: d.querySelector('.spek').value || null,
      jumlah_diminta: d.querySelector('.jml').value === '' ? null : +d.querySelector('.jml').value, satuan: d.querySelector('.satuan').value.trim(),
      harga_satuan: d.querySelector('.harga').value === '' ? null : +d.querySelector('.harga').value,
      stok_gudang: d.querySelector('.stok').value === '' ? null : +d.querySelector('.stok').value, keterangan: d.querySelector('.ket').value || null, usulan_modal: d.querySelector('.usul-modal').checked }))
  });
  (item.length ? item : [{}]).forEach(tambahBaris); hitung();
  $('#isi').oninput = tandai; $('#isi').onchange = tandai;
  if (pulih) kotor = true;
  $('#tambah').onclick = () => tambahBaris();
  // Unggah Excel (masukan Bu Dewi, 10 Des): dibaca di peramban, tidak disimpan di server
  $('#unduh-format').onclick = async () => {
    try { await muatSheetJS(); } catch (e) { return pesan(e.message, true); }
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([KOLOM_EXCEL.map(k => k[1])]);
    ws['!cols'] = [{ wch: 40 }, { wch: 40 }, { wch: 10 }, { wch: 12 }, { wch: 28 }, { wch: 30 }, { wch: 22 }];
    XLSX.utils.book_append_sheet(wb, ws, 'Barang');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Petunjuk pengisian'], [''],
      ['1. Isi satu barang per baris di sheet "Barang", mulai baris ke-2. Jangan ubah judul kolom.'],
      ['2. Nama barang: tulis persis seperti di daftar gudang bila tahu, agar satuan, harga, dan stok terisi otomatis.'],
      ['3. Jumlah dan Harga satuan diisi angka saja (tanpa "Rp" dan titik). Harga sudah termasuk pajak.'],
      ['4. Usulan modal: isi "Ya" untuk barang modal/aset (mis. AC, meja, alat kesehatan); selain itu kosongkan atau "Tidak".'],
      ['5. Satu formulir untuk satu gudang. Barang dari gudang lain buat di formulir terpisah.'],
      ['6. Simpan, lalu unggah lewat tombol "Unggah Excel" di formulir. Periksa baris berwarna kuning sebelum menyimpan.']]), 'Petunjuk');
    XLSX.writeFile(wb, 'format-formulir-barang.xlsx');
  };
  $('#unggah-excel').onchange = async e => {
    const berkas = e.target.files[0]; e.target.value = ''; if (!berkas) return;
    try { await muatSheetJS(); } catch (er) { return pesan(er.message, true); }
    let baris;
    try {
      const wb = XLSX.read(await berkas.arrayBuffer());
      const ws = wb.Sheets['Barang'] || wb.Sheets[wb.SheetNames[0]];
      baris = bacaBarisExcel(XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true }));
    } catch (er) { return pesan(er.message || 'Berkas tidak bisa dibaca. Pastikan berkas Excel dari tombol "Unduh format Excel".', true); }
    if (!baris.length) return pesan('Tidak ada baris barang yang terisi di berkas ini.', true);
    if (baris.length > 200) return pesan('Paling banyak 200 barang per unggahan. Pecah menjadi beberapa formulir.', true);
    // cocokkan nama dengan daftar gudang (tidak membedakan huruf besar/kecil)
    const nama = [...new Set(baris.map(b => b.nama))];
    const cocok = {};
    for (let i = 0; i < nama.length; i += 40) {
      const pot = nama.slice(i, i + 40).map(n => n.replace(/["\\]/g, c => '\\' + c));
      const data = await q(sb.from('master_barang').select('id,nama,satuan,harga_satuan,stok,stok_per,gudang').eq('aktif', true).or(pot.map(n => `nama.ilike."${n}"`).join(',')));
      data.forEach(b => { const k = b.nama.trim().toLowerCase(); (cocok[k] = cocok[k] || []).push(b); });
    }
    // buang baris kosong di formulir
    wadah.querySelectorAll('.baris-barang').forEach(d => { if (!d.querySelector('.nama').value.trim()) d.remove(); });
    let g = $('#gudang').value || [...wadah.querySelectorAll('.baris-barang')].map(d => d.dataset.gudang).find(Boolean) || '';
    let kuning = 0;
    for (const b of baris) {
      const hasil = cocok[b.nama.toLowerCase()] || [];
      let catatan = '', m = null;
      if (hasil.length === 1 || (hasil.length > 1 && new Set(hasil.map(x => x.id)).size === 1)) m = hasil[0];
      else if (hasil.length > 1) { m = hasil.find(x => x.gudang === g) || null; if (!m) catatan = 'Nama ini ada lebih dari satu di daftar gudang. Ketik ulang nama lalu pilih dari daftar.'; }
      else catatan = 'Tidak ditemukan di daftar gudang (dicatat sebagai barang baru). Periksa ejaan, atau biarkan bila memang barang baru.';
      if (m && g && m.gudang && m.gudang !== g) { catatan = `Barang ini ada di gudang ${NAMA_GUDANG[m.gudang]}, sedangkan formulir ini untuk gudang ${NAMA_GUDANG[g]}. Hapus dan buat formulir terpisah.`; m = null; }
      if (m && m.gudang && !g) { g = m.gudang; aturGudang(g); }
      tambahBaris({ nama: m ? m.nama : b.nama, spesifikasi: b.spesifikasi, jumlah_diminta: b.jumlah, satuan: b.satuan || (m && m.satuan) || '',
        harga_satuan: b.harga != null ? b.harga : (m && m.harga_satuan != null ? m.harga_satuan : ''), stok_gudang: m && m.stok != null ? m.stok : '',
        keterangan: b.keterangan, usulan_modal: b.modal, barang_id: m ? m.id : '', gudang_barang: m ? m.gudang || '' : '' });
      const d = wadah.lastElementChild;
      if (m && b.harga == null && m.harga_satuan != null) d.querySelector('.sumber-harga').textContent = 'dari harga gudang';
      if (m && m.stok != null && m.stok_per) d.querySelector('.sumber-stok').textContent = 'menurut sheet gudang per ' + tgl(m.stok_per);
      const kurang = [!(b.jumlah > 0) && 'jumlah', !(b.satuan || (m && m.satuan)) && 'satuan', !$('#tanpa-harga').checked && !(b.harga > 0 || (m && m.harga_satuan > 0)) && 'harga'].filter(Boolean);
      if (kurang.length) catatan = (catatan ? catatan + ' ' : '') + 'Lengkapi: ' + kurang.join(', ') + '.';
      if (catatan) { kuning++; d.classList.add('tanda-kuning'); d.insertAdjacentHTML('beforeend', `<div class="catatan-kuning">${esc(catatan)}</div>`);
        d.querySelector('.nama').addEventListener('input', () => { d.classList.remove('tanda-kuning'); d.querySelector('.catatan-kuning')?.remove(); }, { once: true }); }
    }
    hitung(); tandai();
    pesan(`${baris.length} barang dari Excel ditambahkan.` + (kuning ? ` ${kuning} baris berwarna kuning perlu dicek.` : ' Semua cocok dengan daftar gudang.'));
  };
  const simpan = async (lanjutAjukan) => {
    const { kepala, baris: semuaBaris } = kumpulkan();
    const baris = semuaBaris.filter(b => b.nama).map(({ gudang_barang, ...b }) => ({ ...b, harga_satuan: b.harga_satuan ?? (kepala.tanpa_harga ? 0 : null) }));
    if (!kepala.unit_id) return pesan('Pilih unit/ruangan dulu.', true);
    if (!kepala.keperluan.trim()) return pesan('Isi keperluan (uraian singkat) dulu.', true);
    if (lanjutAjukan && kepala.mendesak && !kepala.alasan_mendesak) { $('#alasan-mendesak').focus(); return pesan('Tulis alasan mendesak, atau hapus centangnya.', true); }
    if (!baris.length) return pesan('Isi minimal satu barang/jasa.', true);
    const kurang = baris.find(b => !(b.jumlah_diminta > 0) || !b.satuan || !(b.harga_satuan > 0 || (kepala.tanpa_harga && b.harga_satuan === 0)));
    if (kurang) return pesan(`Barang "${kurang.nama}": jumlah, satuan, dan harga satuan wajib diisi.${kepala.tanpa_harga ? '' : ' Untuk perbaikan atau pemeliharaan yang harganya belum diketahui, centang pilihan di atas daftar barang.'}`, true);
    if (lanjutAjukan && !kepala.gudang) return pesan('Gudang tujuan belum terisi. Pilih barang dari daftar gudang, atau pilih gudang tujuan secara manual.', true);
    document.querySelectorAll('.aksi-bawah button').forEach(b => b.disabled = true);
    let id = f && f.id;
    try {
      kepala.diperbarui_pada = new Date().toISOString();
      if (id) await q(sb.from('formulir').update(kepala).eq('id', id));
      else id = (await q(sb.from('formulir').insert({ ...kepala, pemohon_id: S.saya.id }).select('id')))[0].id;
      const lama = item0.map(i => i.id), tetap = baris.filter(b => b.id).map(b => b.id);
      const hapus = lama.filter(x => !tetap.includes(x));
      if (hapus.length) await q(sb.from('formulir_item').delete().in('id', hapus));
      for (const b of baris) {
        const { id: bid, ...data } = b;
        if (bid) await q(sb.from('formulir_item').update(data).eq('id', bid));
        else await q(sb.from('formulir_item').insert({ ...data, formulir_id: id }));
      }
      kotor = false; window.onbeforeunload = null; simpanLokal(kunciLokal, null);
    } catch (e) { document.querySelectorAll('.aksi-bawah button').forEach(b => b.disabled = false); return; }
    if (lanjutAjukan) {
      try {
        const st = await rpc('ajukan_formulir', { p_id: id, p_alasan_di_luar_rencana: null });
        const g = (await q(sb.from('formulir').select('nomor').eq('id', id)))[0];
        setNotis(`✓ Formulir <b>${esc(g?.nomor || '')}</b> berhasil diajukan. Sekarang ${esc((NAMA_STATUS[st] || st).toLowerCase())}.`);
      } catch (e) {
        setNotis(`Formulir <b>tersimpan sebagai draf</b>, tetapi <b>belum bisa diajukan</b>: ${esc(bersihkanGalat(e))}. Perbaiki lalu tekan Ajukan di bagian bawah halaman.`, 'merah');
      }
    } else setNotis('Tersimpan sebagai <b>draf</b>. Formulir <b>belum diajukan</b>: periksa isinya, lalu tekan <b>Ajukan</b> di bagian bawah halaman.', 'kuning');
    if (location.hash === '#/f/' + id) arahkan(); else location.hash = '#/f/' + id;
  };
  $('#simpan').onclick = () => simpan(false);
  $('#ajukan-langsung').onclick = () => simpan(true);
}

// ---------- jejak langkah formulir ----------
const NAMA_LANGKAH = { draf: 'Pemohon', menunggu_pj_gudang: 'PJ Gudang', menunggu_pengurus_barang: 'Pengurus Barang', menunggu_perencana: 'Perencana',
  menunggu_atasan_unit: 'Atasan unit/PJ Klaster', menunggu_pptk: 'PPTK', menunggu_ka_tu: 'Ka TU', menunggu_kapus: 'Kapus', disetujui: 'Pengajuan disetujui' };
function jejakFormulir(f, log) {
  const urut = ['draf', 'menunggu_pj_gudang', ...(f.perlu_pengurus_barang ? ['menunggu_pengurus_barang'] : []), 'menunggu_perencana',
    'menunggu_atasan_unit', 'menunggu_pptk', 'menunggu_ka_tu', 'menunggu_kapus', 'disetujui'];
  const kini = f.status === 'disetujui' ? urut.length : f.status === 'dikembalikan' ? 0 : f.status === 'ditahan' ? urut.indexOf('menunggu_perencana') : urut.indexOf(f.status);
  const terakhir = {}; log.filter(l => l.versi === f.versi).forEach(l => terakhir[l.langkah] = l);
  const tglPendek = d => d ? new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' }) : '';
  const langkah = urut.map((s, i) => {
    const l = terakhir[s];
    let ket = '';
    if (s === 'disetujui') ket = '';
    else if (i < kini && l) ket = l.tindakan === 'dilewati' ? 'dilewati' : (s === 'draf' ? 'diajukan ' : 'sudah paraf ') + tglPendek(l.waktu);
    else if (i === kini && f.status === 'ditahan') ket = f.harga_diminta_pada ? 'menunggu harga dari PP' : 'ditahan, menunggu anggaran';
    else if (i === kini) ket = s === 'draf' ? (f.status === 'dikembalikan' ? 'dikembalikan, perlu diajukan ulang' : 'belum diajukan') : 'menunggu paraf';
    return { nm: NAMA_LANGKAH[s], ket, siapa: l?.pegawai?.nama };
  });
  return { html: jejakHtml(langkah, kini, f.status === 'batal') };
}

// ---------- detail formulir & tombol alur ----------
async function detailFormulir(id) {
  const isi = $('#isi'); isi.innerHTML = '<p>Memuat…</p>';
  const f = (await q(sb.from('formulir').select('*, unit(nama), pemohon:pegawai!formulir_pemohon_id_fkey(nama,nip)').eq('id', id)))[0];
  if (!f) { isi.innerHTML = judulHalaman('Formulir') + '<p>Formulir tidak ditemukan atau Anda tidak berhak melihatnya.</p>'; return; }
  const ubah = new URLSearchParams(location.hash.split('?')[1] || '').get('ubah');
  if (ubah && f.pemohon_id === S.saya.id && ['draf', 'dikembalikan'].includes(f.status)) return editorFormulir(f);
  const [item, log, progres, surat, antrean] = await Promise.all([
    q(sb.from('formulir_item').select('*, mata_anggaran(kode,pekerjaan,no_rba)').eq('formulir_id', id).order('urut')),
    q(sb.from('paraf_log').select('*, pegawai(nama)').eq('formulir_id', id).is('paket_id', null).order('id')),
    ambilProgres([id]),
    q(sb.from('surat').select('id,jenis,nomor,tanggal,status,sumber,ttd_basah_pada,batas_ttd_basah').eq('formulir_id', id).order('nomor_urut')),
    rpc('antrean_formulir_saya')]);
  const daftarUlang = f.status === 'disetujui' ? await rpc('lihat_ulang', { p_formulir: id }) : [];
  // Barang yang paketnya digabung atau dipecah sudah diikuti basis data sampai paketnya sekarang
  const paketJalan = progres.filter(p => p.paket_id && p.status !== 'batal').sort((a, b) => a.nomor_paket.localeCompare(b.nomor_paket));
  const tahap = pejabat() ? await ambilTahap(paketJalan.map(p => p.paket_id)) : new Map();
  const labelF = f.status === 'ditahan' && f.harga_diminta_pada ? '<span class="label kuning">Menunggu harga dari PP</span>' : f.status === 'disetujui' && paketJalan.length ? `<span class="label ${paketJalan.every(p => p.status === 'selesai') ? 'hijau">Pengadaan selesai' : 'kuning">Dalam pengadaan'}</span>` : label(f.status);
  const peranLangkah = PERAN_STATUS[f.status];
  const giliran = antrean.some(a => a.id === id) && punya(peranLangkah);
  const pemohonBisa = f.pemohon_id === S.saya.id && ['draf', 'dikembalikan'].includes(f.status);
  let mataAnggaran = [];
  if (giliran && peranLangkah === 'perencana') mataAnggaran = await q(sb.from('mata_anggaran').select('*').eq('tahun', f.tahun).eq('aktif', true).order('grup').order('kode'));
  const total = item.reduce((t, i) => t + (i.jumlah_disetujui ?? i.jumlah_diminta) * i.harga_satuan, 0);
  const sudahDiajukan = !['draf'].includes(f.status);
  const jj = jejakFormulir(f, log);
  // Kalimat status
  let kalimat = '';
  if (f.status === 'draf') kalimat = 'Formulir ini masih <b>draf</b> dan <b>belum diajukan</b>.';
  else if (f.status === 'dikembalikan') kalimat = 'Formulir ini <b>dikembalikan</b> ke pemohon dan perlu diajukan ulang.';
  else if (f.status === 'disetujui') kalimat = 'Formulir ini sudah <b>disetujui Kepala Puskesmas</b>' + (!paketJalan.length ? '.'
    : paketJalan.every(p => p.status === 'selesai') ? ' dan pengadaannya sudah selesai.' : ' dan sekarang masuk proses pengadaan.');
  else if (f.status === 'batal') kalimat = 'Formulir ini <b>dibatalkan</b>.';
  else if (f.status === 'ditahan' && f.harga_diminta_pada) kalimat = `Formulir ini <b>menunggu harga penawaran dari Pejabat Pengadaan</b> sejak ${waktu(f.harga_diminta_pada)}. Setelah harganya terisi, formulir kembali ke Perencana.`;
  else if (f.status === 'ditahan') kalimat = `Formulir ini <b>ditahan Perencana</b> sejak ${waktu(f.ditahan_pada)} karena menunggu ketersediaan anggaran. Alasan: ${esc(f.alasan_tahan)}`;
  else kalimat = `Sekarang <b>menunggu paraf ${esc(NAMA_LANGKAH[f.status])}</b>.`;
  const ajakan = giliran ? `<div class="ajakan">Ini giliran Anda sebagai <b>${esc(NAMA_PERAN[peranLangkah])}</b>. Periksa isi di bawah, lalu ${peranLangkah === 'kapus' ? 'setujui' : 'paraf'} di bagian akhir halaman. <a class="tombol kecil-tombol" href="javascript:void(0)" id="ke-aksi">Ke kotak tindakan ↓</a></div>`
    : pemohonBisa ? `<div class="ajakan">Periksa isinya, lalu tekan <b>Ajukan</b> di bagian akhir halaman. <a class="tombol kecil-tombol" href="javascript:void(0)" id="ke-aksi">Ke tombol Ajukan ↓</a></div>` : '';
  // Baris barang ringkas (masukan No. 14): kolom utama + baris keterangan di bawahnya
  const kontrolMa = i => `<select class="ma" data-item="${i.id}"><option value="">(pilih mata anggaran)</option>${mataAnggaran.map(m => `<option value="${m.id}" ${m.id === i.mata_anggaran_id ? 'selected' : ''}>${esc(m.kode)} · ${esc(m.pekerjaan)}</option>`).join('')}</select>`;
  const kontrolModal = i => `<select class="modal" data-item="${i.id}"><option value="">(modal/non-modal?)</option><option value="true" ${i.modal === true ? 'selected' : ''}>Modal</option><option value="false" ${i.modal === false ? 'selected' : ''}>Non-modal</option></select>`;
  const jumlahTeks = i => {
    const st = i.jumlah_disetujui != null && Number(i.jumlah_disetujui) !== Number(i.jumlah_diminta)
      ? `<s>${angka(i.jumlah_diminta)}</s> → <b>${angka(i.jumlah_disetujui)}</b>` : angka(i.jumlah_diminta);
    return `<span>${st} ${esc(i.satuan)}</span>`;
  };
  const barisBarang = item.map((i, n) => {
    const info = [];
    if (i.stok_pj != null) info.push('stok akhir gudang (PJ) ' + angka(i.stok_pj));
    else if (i.stok_gudang != null) info.push('stok gudang menurut pemohon ' + angka(i.stok_gudang));
    if (i.usulan_modal && i.modal == null) info.push('<span class="label kuning">usulan modal</span>');
    if (i.keterangan) info.push(esc(i.keterangan));
    if (i.di_luar_rencana) info.push('<span class="label merah">di luar rencana</span>');
    if (sudahDiajukan && !(giliran && peranLangkah === 'pengurus_barang') && i.modal != null) info.push(i.modal ? 'Modal' : 'Non-modal');
    if (sudahDiajukan && !(giliran && peranLangkah === 'perencana') && i.mata_anggaran) info.push('Mata anggaran: ' + esc(i.mata_anggaran.pekerjaan) + (i.mata_anggaran.no_rba ? ' (RBA ' + esc(i.mata_anggaran.no_rba) + ')' : ''));
    const kontrol = giliran && peranLangkah === 'perencana' ? `<label>Mata anggaran ${kontrolMa(i)}</label>`
      : giliran && peranLangkah === 'pengurus_barang' ? `<label>Modal/non-modal ${kontrolModal(i)}</label>`
      : giliran && peranLangkah === 'pj_gudang' ? `<label>Stok akhir gudang <span class="wajib">*</span> <input class="stok-pj" data-item="${i.id}" type="number" min="0" step="any" value="${esc(i.stok_pj)}" placeholder="${i.stok_gudang != null ? 'pemohon: ' + esc(i.stok_gudang) : 'isi 0 bila kosong'}" style="max-width:160px"></label>`
      : giliran && peranLangkah === 'atasan_unit' ? `<label>Jumlah disetujui <input class="ubah-jml" data-item="${i.id}" type="number" step="any" value="${esc(i.jumlah_disetujui)}" style="max-width:140px"></label>` : '';
    return `<tr class="baris-utama"><td data-label="No">${n + 1}</td><td data-label="Barang"><b>${esc(i.nama)}</b>${i.spesifikasi ? `<div class="kecil">${esc(i.spesifikasi)}</div>` : ''}
        ${info.length || kontrol ? `<div class="info-barang kecil">${info.join(' · ')}</div>${kontrol ? `<div class="kontrol-barang">${kontrol}</div>` : ''}` : ''}</td>
      <td class="angka" data-label="Jumlah">${jumlahTeks(i)}</td><td class="angka" data-label="Harga satuan">${Number(i.harga_satuan) ? rp(i.harga_satuan) : '<span class="kecil">menunggu penawaran</span>'}</td>
      <td class="angka" data-label="Jumlah (Rp)">${rp((i.jumlah_disetujui ?? i.jumlah_diminta) * i.harga_satuan)}</td></tr>`;
  }).join('');
  const namaKlaster = f.klaster ? NAMA_KLASTER[f.klaster] : (f.program || '').startsWith('Pustu') ? 'Pustu' : '-';
  isi.innerHTML = `${judulHalaman('Formulir ' + esc(f.nomor || '(draf)'), [['', 'Formulir ' + (f.nomor || '(draf)')]], labelF + tandaMendesak(mendesakSah(f)))}
   ${ambilNotis()}
   <section class="kartu pita"><p class="kalimat-status">${kalimat}</p>${f.mendesak ? alasanMendesak(f) : ''}${jj.html}${ajakan}</section>
   <div id="ulang"></div>
   ${paketJalan.length ? kotak('Proses pengadaan', (paketJalan.length > 1 ? `<p class="kecil">Permintaan ini diproses dalam ${paketJalan.length} paket, jadi kemajuannya bisa berbeda.</p>` : '') + paketJalan.map(p => { const t = tahap.get(p.paket_id); return `<div class="paket-jalan">
     <p><b>${esc(posisiPaket(p))}</b>${lamaPaket(p) ? ` <span class="${p.mandek ? 'teks-merah' : 'kecil'}">${esc(lamaPaket(p))}</span>` : ''}<br><span class="kecil">${esc(p.nomor_paket)} · ${esc(p.barang)}</span></p>${jejakJalan(p)}
     ${t?.tugas.length ? `<div class="langkah-berikut"><b>Langkah berikutnya</b>${tugasHtml(t)}</div>` : ''}${pejabat() ? `<a class="tombol kecil-tombol" href="#/p/${p.paket_id}">Buka paket</a>` : ''}</div>`; }).join('')) : ''}
   ${f.status === 'dikembalikan' && f.catatan_pengembalian ? `<div class="kartu peringatan"><b>Catatan pengembalian:</b> ${esc(f.catatan_pengembalian)}</div>` : ''}
   ${kotak('Data permintaan', `<dl class="data">
     <div><dt>Unit/ruangan</dt><dd>${esc(f.program || f.unit?.nama)}</dd></div><div><dt>Klaster</dt><dd>${esc(namaKlaster)}</dd></div>
     <div><dt>Pemohon</dt><dd>${esc(f.pemohon?.nama)}</dd></div><div><dt>Tanggal diajukan</dt><dd>${tgl(f.tanggal) || 'belum diajukan'}</dd></div>
     <div><dt>Gudang tujuan</dt><dd>${esc(NAMA_GUDANG[f.gudang] || 'belum terisi')}</dd></div><div><dt>Jenis</dt><dd>${f.jenis_rutin === 'rutin' ? 'Rutin' : 'Non-rutin'} · ${esc({ medis: 'Medis', non_medis: 'Non-medis', gedung: 'Gedung' }[f.jenis_kategori] || '')}</dd></div>
     <div><dt>Tahun anggaran</dt><dd>${esc(f.tahun)}</dd></div>${f.kegiatan ? `<div><dt>Kegiatan</dt><dd>${esc(f.kegiatan)}</dd></div>` : ''}
     <div class="penuh"><dt>Keperluan</dt><dd>${esc(f.keperluan)}</dd></div>
     ${f.alasan_di_luar_rencana ? `<div class="penuh"><dt>Alasan di luar rencana</dt><dd>${esc(f.alasan_di_luar_rencana)}</dd></div>` : ''}
     ${f.catatan_keberatan_pptk ? `<div class="penuh"><dt>Catatan keberatan PPTK</dt><dd>${esc(f.catatan_keberatan_pptk)}</dd></div>` : ''}</dl>`)}
   ${kotak(`Daftar barang/jasa <span class="kecil">(${item.length} barang)</span>`, `<table class="tabel-barang"><thead><tr><th>No</th><th>Barang/jasa & spesifikasi</th><th class="angka">Jumlah</th><th class="angka">Harga satuan<br><span class="kecil">(termasuk pajak)</span></th><th class="angka">Jumlah (Rp)</th></tr></thead>
     <tbody>${barisBarang}</tbody><tfoot><tr class="baris-total"><td colspan="4" class="angka">Total</td><td class="angka">${rp(total)}</td></tr></tfoot></table>`)}
   ${surat.length ? kotak('Surat', tabelSurat(surat)) : ''}
   <div id="survei"></div><div id="anggaran"></div><div id="aksi-lain"></div><div id="aksi"></div>
   <details class="kartu lipat"><summary><b>Riwayat</b> <span class="kecil">(${log.length} catatan)</span></summary>${log.length ? riwayat(log) : '<p class="kecil">Belum ada.</p>'}</details>`;
  if ($('#ke-aksi')) $('#ke-aksi').onclick = () => $('#aksi').scrollIntoView({ behavior: 'smooth' });
  const aksi = $('#aksi'); const ulang = () => detailFormulir(id);
  pasangCatatTtd(ulang);
  await gambarUlang($('#ulang'), daftarUlang, ulang);
  await bagianTambahanFormulir({ f, item, giliran, peranLangkah, ulang });
  if (pemohonBisa) {
    aksi.innerHTML = kotak('Tindakan Anda sebagai Pemohon', `
      <label>Alasan bila ada barang di luar rencana kebutuhan (boleh kosong)<textarea id="alasan">${esc(f.alasan_di_luar_rencana)}</textarea></label>
      <div class="baris-tombol"><button id="ajukan" class="besar">Ajukan</button> <a class="tombol kedua" href="#/f/${id}?ubah=1">Ubah isi</a> <button class="kedua-bahaya" id="batalkan">Batalkan formulir</button></div>`, 'Pemohon');
    aksi.firstElementChild.classList.add('sorot');
    $('#ajukan').onclick = async () => {
      try {
        const s = await rpc('ajukan_formulir', { p_id: id, p_alasan_di_luar_rencana: $('#alasan').value.trim() || null });
        const g = (await q(sb.from('formulir').select('nomor').eq('id', id)))[0];
        setNotis(`✓ Formulir <b>${esc(g?.nomor || '')}</b> berhasil diajukan. Sekarang ${esc((NAMA_STATUS[s] || s).toLowerCase())}.`);
      } catch (e) { setNotis(`Formulir <b>belum bisa diajukan</b>: ${esc(bersihkanGalat(e))}`, 'merah'); }
      ulang();
    };
    $('#batalkan').onclick = async () => { const a = prompt('Alasan pembatalan (jangan tulis data pasien):'); if (!a) return; await rpc('batalkan_formulir', { p_id: id, p_alasan: a }); setNotis('Formulir dibatalkan.', 'kuning'); ulang(); };
    return;
  }
  if (f.status === 'ditahan' && punya('perencana')) {
    aksi.innerHTML = kotak('Tindakan Anda sebagai Perencana', `${f.harga_diminta_pada ? '<p>Harga penawaran sedang diisi PP. Bila formulir dilanjutkan sekarang, permintaan harga ke PP dibatalkan.</p>' : ''}<p>Formulir ditahan sejak ${waktu(f.ditahan_pada)}. Alasan: ${esc(f.alasan_tahan)}</p>
      <label>Catatan (boleh kosong)<textarea id="cat-lanjut" placeholder="mis. anggaran sudah tersedia setelah pergeseran"></textarea></label>
      <button id="lanjutkan" class="besar">Lanjutkan proses</button>`, 'Perencana');
    if (!f.harga_diminta_pada) aksi.firstElementChild.classList.add('sorot');
    if (f.tanpa_harga && !f.harga_diminta_pada && item.some(i => !Number(i.harga_satuan))) pasangMintaHarga(id, $('#lanjutkan'), ulang);
    $('#lanjutkan').onclick = async () => { await rpc('perencana_lanjutkan', { p_id: id, p_catatan: $('#cat-lanjut').value.trim() || null }); setNotis('Formulir dilanjutkan dan kembali menunggu paraf Perencana.'); ulang(); };
    return;
  }
  if (!giliran) return;
  let tambahan = '';
  if (peranLangkah === 'pj_gudang') tambahan = `<p class="kecil">Isi <b>stok akhir gudang</b> untuk setiap barang pada daftar di atas (isi 0 bila tidak ada stok). Wajib sebelum paraf.${item.some(i => i.usulan_modal) ? ' Ada barang yang diusulkan sebagai <b>barang modal</b>, jadi formulir otomatis diteruskan ke Pengurus Barang.' : ''}</p><label class="centang"><input type="checkbox" id="perlu-pb" ${f.perlu_pengurus_barang ? 'checked' : ''}> Ragu modal/non-modal: teruskan ke Pengurus Barang</label>`;
  if (peranLangkah === 'pengurus_barang') tambahan = `<p class="kecil">Tetapkan modal/non-modal untuk setiap barang pada daftar barang di atas.</p>`;
  if (peranLangkah === 'perencana') {
    const belumHarga = item.some(i => !Number(i.harga_satuan));
    tambahan = (belumHarga ? '<div class="notis kuning"><b>Harga belum ada.</b> Formulir ini diajukan untuk perbaikan atau pemeliharaan tanpa harga. Kirim dulu ke PP untuk diisi harga penawarannya.</div>' : '') + `<p class="kecil">Pilih mata anggaran untuk setiap barang pada daftar barang di atas.</p><details class="jelas"><summary>Penjelasan</summary><div>Barang dengan mata anggaran sama akan menjadi satu paket. Nomor RBA terisi sendiri.</div></details>`;
  }
  if (peranLangkah === 'atasan_unit') tambahan = `<p class="kecil">Anda boleh mengurangi jumlah pada daftar barang di atas. Menambah jumlah akan mengembalikan formulir ke Perencana.</p>`;
  if (peranLangkah === 'pptk') tambahan = `<label>Catatan keberatan PPTK (bila ada)<textarea id="keberatan"></textarea></label>`;
  aksi.innerHTML = kotak(`Tindakan Anda sebagai ${esc(NAMA_PERAN[peranLangkah])}`, `${tambahan}
    <label>Catatan (boleh kosong)<textarea id="catatan" placeholder="catatan untuk langkah berikutnya"></textarea></label>
    <div class="baris-tombol">${peranLangkah === 'kapus' ? '<button id="setuju" class="besar">Setujui (terbitkan Nota Dinas & Surat KPA per paket)</button>' : '<button id="paraf" class="besar">Paraf</button>'}
    ${peranLangkah === 'perencana' ? '<button class="kedua" id="buka-tahan">Tahan (menunggu anggaran)…</button>' : ''}
    <button class="kedua-bahaya" id="buka-kembalikan">Kembalikan ke pemohon…</button></div>
    <div id="wadah-tahan" class="kotak-kembalikan" hidden><label>Alasan penahanan <span class="wajib">*</span><textarea id="alasan-tahan" placeholder="mis. usulan penting, menunggu pergeseran anggaran triwulan II"></textarea></label>
    <button id="tahan">Tahan formulir</button> <button class="kedua" id="tutup-tahan">Batal</button></div>
    <div id="wadah-kembalikan" class="kotak-kembalikan" hidden><label>Alasan pengembalian <span class="wajib">*</span><textarea id="alasan-kembali" placeholder="tulis apa yang perlu diperbaiki pemohon"></textarea></label>
    <button class="bahaya" id="kembalikan">Kirim pengembalian</button> <button class="kedua" id="tutup-kembalikan">Batal</button></div>`, NAMA_PERAN[peranLangkah]);
  aksi.firstElementChild.classList.add('sorot');
  if (peranLangkah === 'perencana' && f.tanpa_harga && item.some(i => !Number(i.harga_satuan))) { pasangMintaHarga(id, $('#paraf'), ulang); $('#paraf').hidden = true; }
  $('#buka-kembalikan').onclick = () => { $('#wadah-kembalikan').hidden = false; $('#alasan-kembali').focus(); };
  $('#tutup-kembalikan').onclick = () => { $('#wadah-kembalikan').hidden = true; };
  if ($('#buka-tahan')) {
    $('#buka-tahan').onclick = () => { $('#wadah-tahan').hidden = false; $('#alasan-tahan').focus(); };
    $('#tutup-tahan').onclick = () => { $('#wadah-tahan').hidden = true; };
    $('#tahan').onclick = async () => { const a = $('#alasan-tahan').value.trim(); if (!a) return pesan('Tulis alasan penahanan.', true); await rpc('perencana_tahan', { p_id: id, p_alasan: a }); setNotis('Formulir ditahan. Lanjutkan dari Beranda saat anggaran tersedia.', 'kuning'); ulang(); };
  }
  isi.querySelectorAll('input.stok-pj').forEach(inp => inp.onchange = async () => { if (inp.value === '') return; await rpc('pj_isi_stok', { p_item: inp.dataset.item, p_stok: +inp.value }); pesan('Stok tersimpan.'); });
  // Disimpan tanpa memuat ulang halaman, supaya catatan dan posisi layar tidak hilang
  const simpanMa = async (s, nilai) => { const i = item.find(x => x.id === s.dataset.item);
    try { await rpc('perencana_tetapkan_anggaran', { p_item: s.dataset.item, p_mata_anggaran: nilai }); } catch (x) { s.value = i.mata_anggaran_id || ''; throw x; }
    s.value = nilai; i.mata_anggaran_id = nilai; };
  const hitungAnggaran = () => panelAnggaranFormulir(f, item, ulang), pilihanMa = [...isi.querySelectorAll('select.ma')];
  const tawarkanSemua = asal => {
    $('#ma-semua')?.remove(); const kosong = pilihanMa.filter(s => !s.value); if (!kosong.length) return;
    asal.closest('.kontrol-barang').insertAdjacentHTML('beforeend', `<button type="button" class="kedua kecil-tombol" id="ma-semua">Pakai juga untuk ${kosong.length} barang yang belum dipilih</button>`);
    tekan($('#ma-semua'), async () => { const v = asal.value; let n = 0; try { for (const s of kosong) { await simpanMa(s, v); n++; } } finally { $('#ma-semua')?.remove(); await hitungAnggaran(); } pesan(`Mata anggaran tersimpan untuk ${n} barang.`); });
  };
  pilihanMa.forEach(s => s.onchange = async () => { if (!s.value) { s.value = item.find(x => x.id === s.dataset.item).mata_anggaran_id || ''; return; } try { await simpanMa(s, s.value); } catch (x) { return; } pesan('Mata anggaran tersimpan.'); tawarkanSemua(s); hitungAnggaran(); });
  isi.querySelectorAll('select.modal').forEach(s => s.onchange = async () => { if (!s.value) return; await rpc('pengurus_tetapkan_modal', { p_item: s.dataset.item, p_modal: s.value === 'true' }); pesan('Tersimpan.'); });
  isi.querySelectorAll('input.ubah-jml').forEach(inp => inp.onchange = async () => {
    const semula = inp.defaultValue, kembali = () => { inp.value = semula; };
    if (!(+inp.value > 0)) { kembali(); return pesan('Jumlah harus lebih dari 0. Untuk menghapus barang, kembalikan formulir.', true); }
    if (+inp.value === +semula) return;
    const tambah = +inp.value > +semula;
    const c = prompt(tambah ? 'Alasan penambahan jumlah (wajib; jangan tulis data pasien). Formulir akan kembali ke Perencana:' : 'Alasan pengurangan jumlah (boleh kosong; jangan tulis data pasien):');
    if (c === null) { kembali(); return pesan('Jumlah tidak diubah.'); }
    if (tambah && !c.trim()) { kembali(); return pesan('Jumlah tidak diubah karena alasan penambahan belum ditulis.', true); }
    let s; try { s = await rpc('atasan_ubah_jumlah', { p_item: inp.dataset.item, p_jumlah: +inp.value, p_catatan: c.trim() || null }); } catch (x) { kembali(); return; }
    // Catatan yang sedang ditulis dan posisi layar dipertahankan
    const cat = $('#catatan')?.value || '', y = scrollY;
    await ulang(); if ($('#catatan')) $('#catatan').value = cat; window.scrollTo(0, y);
    pesan(s === 'menunggu_perencana' ? 'Jumlah bertambah: formulir kembali ke Perencana.' : 'Jumlah diubah.');
  });
  $('#kembalikan').onclick = async () => { const c = $('#alasan-kembali').value.trim(); if (!c) return pesan('Tulis alasan pengembalian.', true); await rpc('kembalikan_formulir', { p_id: id, p_catatan: c }); setNotis('Formulir dikembalikan ke pemohon.', 'kuning'); ulang(); };
  if ($('#paraf')) $('#paraf').onclick = async () => {
    const s = await rpc('paraf_formulir', { p_id: id, p_catatan: $('#catatan').value.trim() || null,
      p_perlu_pengurus_barang: $('#perlu-pb') ? $('#perlu-pb').checked : null, p_keberatan_pptk: $('#keberatan') ? $('#keberatan').value : null });
    setNotis(`✓ Sudah diparaf. Sekarang ${esc((NAMA_STATUS[s] || s).toLowerCase())}.`); ulang();
  };
  if ($('#setuju')) $('#setuju').onclick = async () => { if (!confirm('Setujui formulir ini? Surat akan langsung bernomor dan bertanggal hari ini.')) return; const n = await rpc('kapus_setujui', { p_id: id, p_catatan: $('#catatan').value.trim() || null }); setNotis(`✓ Disetujui. ${n} paket terbentuk dan surat sudah terbit.`); ulang(); };
}
function riwayat(log) {
  return `<ul class="riwayat">${log.map(l => `<li><span class="kecil">${waktu(l.waktu)}</span> <b>${esc(NAMA_TINDAKAN[l.tindakan] || l.tindakan)}</b>
    ${l.langkah && NAMA_STATUS[l.langkah] && l.tindakan !== 'ajukan' ? '· ' + esc(NAMA_STATUS[l.langkah].replace('Menunggu ', '')) : ''} · ${esc(l.pegawai?.nama)}${l.catatan ? `<br><span class="kecil">${esc(l.catatan)}</span>` : ''}</li>`).join('')}</ul>`;
}
// Tanda tangan basah: 5 hari kerja hanya pengingat; yang mengunci adalah syarat sebelum BAST (basis data)
const bisaCatatTtd = () => punya('pengadministrasi') || punya('admin');
const isianTtd = s => `<span class="isian-ttd"><input type="date" data-s="${s.id}" min="${s.tanggal}" max="${isoHariIni()}" aria-label="Tanggal tanda tangan basah ${esc(s.nomor)}"> <button class="kecil-tombol" data-catat="${s.id}" data-nomor="${esc(s.nomor)}">Catat</button></span>`;
function pasangCatatTtd(ulang) {
  document.querySelectorAll('#isi [data-catat]').forEach(b => b.onclick = async () => {
    const isian = $('input', b.closest('.isian-ttd')), t = isian.value;
    if (!t) return pesan('Isi tanggal tanda tangan.', true);
    if (!isian.checkValidity()) return pesan('Tanggal tanda tangan harus antara tanggal surat dan hari ini.', true);
    if (!confirm(`Catat surat ${b.dataset.nomor} sudah bertanda tangan basah pada ${tgl(t)}? Setelah dicatat, surat ini tidak bisa dibatalkan.`)) return;
    b.disabled = true;
    try { await rpc('catat_ttd_basah', { p_surat: b.dataset.catat, p_tanggal: t }); } catch (e) { b.disabled = false; return; }
    pesan('Tercatat.'); ulang();
  });
}
function tabelSurat(surat) {
  return `<div class="tabel-gulir"><table><tr><th>Jenis</th><th>Nomor</th><th>Tanggal</th><th>TTD basah</th><th></th></tr>${surat.map(s => `<tr><td>${esc(NAMA_SURAT[s.jenis])}</td><td>${esc(s.nomor)}</td><td>${tgl(s.tanggal)}</td>
    <td>${s.status === 'batal' ? '<span class="label merah">nomor batal</span>' : s.ttd_basah_pada ? '<span class="label hijau">sudah, ' + tgl(s.ttd_basah_pada) + '</span>' : `<span class="label kuning">belum · ${s.batas_ttd_basah < isoHariIni() ? 'lewat target' : 'target'} ${tgl(s.batas_ttd_basah)}</span>${bisaCatatTtd() ? isianTtd(s) : ''}`}</td>
    <td>${s.sumber === 'luar' ? '<span class="kecil">hanya nomornya dari SAPI, naskahnya dibuat sendiri</span>' : `<a class="tombol kecil-tombol" href="#/s/${s.id}">Lihat & cetak</a>`}</td></tr>`).join('')}</table></div>`;
}

// Isian yang sudah disimpan tampil sebagai ringkasan (masukan No. 50); formulirnya muncul lagi lewat tombol "Ubah".
// Unsur berkelas "aksi-tetap" (misalnya Kirim ke PP) tidak ikut disembunyikan.
function tampilTersimpan(wadah, ringkasan, jejak, ulang, judul = 'Sudah disimpan') {
  const kartu = wadah.firstElementChild, form = document.createElement('div'); form.className = 'isian';
  [...kartu.childNodes].forEach(x => { if (!(x.classList && (x.classList.contains('kartu-judul') || x.classList.contains('aksi-tetap')))) form.append(x); });
  const r = document.createElement('div'); r.className = 'tersimpan';
  r.innerHTML = `<p class="tanda-simpan">✓ ${esc(judul)}${jejak ? ` <span class="kecil">oleh ${esc(jejak.pegawai?.nama)}, ${waktu(jejak.waktu)}</span>` : ''}</p>${ringkasan}<button class="kedua kecil-tombol" data-ubah>Ubah</button>`;
  const batal = document.createElement('button'); batal.className = 'kedua'; batal.textContent = 'Batal ubah'; batal.onclick = ulang; form.append(' ', batal);
  kartu.querySelector('.kartu-judul').after(r, form); form.hidden = true;
  $('[data-ubah]', r).onclick = () => { form.hidden = false; r.hidden = true; };
}

const bukaTautan = (u, teks) => /^https?:/i.test(u || '') ? `<a href="${esc(u)}" target="_blank" rel="noopener">${teks}</a>` : '';
// ---------- paket: cek katalog → PPK → kirim ke PP → reviu ----------
// Data paket lewat basis data: rincian HPS hanya ikut bila perannya memang memakainya (keputusan 30 Des)
async function ambilPaket(id) {
  const { data, error } = await sb.rpc('lihat_paket', { p_paket: id });
  if (!error) return data;
  if (error.code !== 'PGRST202') return q(Promise.resolve({ error }));
  // Basis data belum diperbarui
  const k = (await q(sb.from('paket').select('*, formulir(id,nomor,alasan_mendesak,mendesak,mendesak_putusan,mendesak_pada,keperluan), mata_anggaran(kode,pekerjaan,kode_rekening,no_rba,pagu,tahun)').eq('id', id)))[0];
  return k && { ...k, lihat_hps: pejabat(), asal: await q(sb.from('paket').select('id,nomor_paket,nama_paket,gabungan_ke').in('gabungan_ke', [id, k.induk_paket_id].filter(Boolean))) };
}
async function detailPaket(id) {
  const isi = $('#isi'); isi.innerHTML = '<p>Memuat…</p>';
  const k = await ambilPaket(id);
  if (!k) { isi.innerHTML = '<p>Paket tidak ditemukan.</p>'; return; }
  // Pemohon memantau lewat halaman formulirnya; halaman paket memuat survei harga, HPS, dan penilaian
  if (!pejabat()) { const u = await rpc('lihat_ulang', { p_paket: id }); location.replace('#/f/' + (u[0]?.item?.[0]?.formulir_id || k.formulir.id)); return; }
  // Nota Dinas dan Surat KPA tersimpan pada paket induk (pecahan) dan paket asal (gabungan)
  const induk = [id, k.induk_paket_id].filter(Boolean);
  const asal = k.asal, lihatHps = k.lihat_hps;
  const [item, surat, log, spj, nilaiDokumen, daftarUlang, usulan] = await Promise.all([
    q(sb.from('formulir_item').select('*, formulir(nomor,gudang,unit(nama))').eq('paket_id', id).order('urut')),
    q(sb.from('surat').select('id,jenis,nomor,tanggal,status,sumber,ttd_basah_pada,batas_ttd_basah,kontrak_id').in('paket_id', [...induk, ...asal.map(a => a.id)]).order('nomor_urut')),
    q(sb.from('paraf_log').select('*, pegawai(nama)').eq('paket_id', id).order('id')),
    rpc('checklist_pembayaran', { p_paket: id }), rpc('nilai_dokumen', { p_paket: id }), rpc('lihat_ulang', { p_paket: id }), rpc('usulan_harga', { p_paket: id }), ambilPpn()]);
  // Selama persetujuan ulang berjalan, isian paket dikunci (dijaga juga di basis data)
  const ulangJalan = daftarUlang.some(u => !['disetujui', 'dikembalikan_ppk'].includes(u.status));
  const bisaUbah = ['cek_katalog', 'persiapan', 'dikembalikan_ke_ppk'].includes(k.status) && !ulangJalan;
  const pilih = (arr, v) => arr.map(([a, b]) => `<option value="${a}" ${a === (v ?? '') ? 'selected' : ''}>${esc(b)}</option>`).join('');
  const tahap = (await ambilTahap([id])).get(id);
  // Satu giliran (masukan No. 48): paket di PPK, kecuali selama PPK meminta PP mengecek. Dijaga juga di basis data.
  const diPp = bisaUbah && !!k.bantuan_pp_diminta_pada, orangPp = punya('pp') || punya('tenaga_pendukung_pp');
  const giliranPpk = bisaUbah && !diPp && punya('ppk'), giliranPp = diPp && orangPp;
  const bisaPecah = giliranPpk && ['cek_katalog', 'persiapan'].includes(k.status) && item.length > 1; // masukan No. 49
  const dariGabungan = k.gabungan || item.some(i => i.paket_asal_id);
  const lanjut = STATUS_BOLEH_NOMOR.includes(k.status);
  // Tab halaman paket (masukan No. 57)
  const bisaCentang = punya('pptk') || punya('ppk') || punya('pengadministrasi') || punya('admin');
  const adaPesanan = ['kontrak', 'diterima', 'selesai'].includes(k.status);
  const wajib = spj.filter(s => s.pihak === 'bendahara' && s.berlaku !== false), arsip = spj.filter(s => s.pihak !== 'bendahara');
  // Berita acara yang terbit di SAPI terbaca sendiri; dianggap lengkap bila semuanya sudah bertanda tangan basah dan barang sudah diterima semua
  spj.forEach(x => {
    x.ba = baTerbit(x.uraian, surat);
    x.otomatis = x.ba.length > 0 && ['diterima', 'selesai'].includes(k.status) && x.ba.every(s => s.ttd_basah_pada);
    x.lengkap = x.sudah || x.otomatis;
  });
  const belumTtd = surat.filter(s => s.status === 'terbit' && !s.ttd_basah_pada).length, belumBerkas = wajib.filter(s => !s.lengkap).length;
  const adaTugas = daftarUlang.some(u => u.giliran) || giliranPpk || giliranPp || !!tahap?.tugas.some(t => t.peran.some(punya));
  const tabPaket = [['proses', 'Proses', adaTugas ? ['!', 'giliran Anda'] : null], ...(lihatHps ? [['dokumen', 'HPS & spesifikasi']] : []), ['barang', 'Barang'], ['surat', 'Dokumen', belumTtd && bisaCatatTtd() ? [belumTtd, 'belum bertanda tangan basah'] : null],
    ['bayar', 'Pembayaran', belumBerkas && k.status === 'diterima' && bisaCentang ? [belumBerkas, 'berkas belum lengkap'] : null], ['riwayat', 'Riwayat']];
  const diminta = new URLSearchParams(location.hash.split('?')[1] || '').get('tab'), tabKini = tabPaket.some(t => t[0] === diminta) ? diminta : 'proses';
  const bagianTab = (a, h) => `<div id="isi-${a}" role="tabpanel" aria-labelledby="tab-${a}" ${a === tabKini ? '' : 'hidden'}>${h}</div>`;
  isi.innerHTML = `${judulHalaman('Paket ' + esc(k.nomor_paket), [...(dariGabungan ? [] : [['#/f/' + k.formulir.id, 'Formulir ' + k.formulir.nomor]]), ['', 'Paket ' + k.nomor_paket]], (['batal', 'digabung'].includes(k.status) ? label(k.status) : '') + tandaMendesak(k.keadaan_mendesak))}
   <p class="sub-judul">${esc(k.nama_paket)} · dari formulir ${dariGabungan ? [...new Map(item.map(i => [i.formulir_id, i.formulir?.nomor])).entries()].map(([f, n]) => `<a href="#/f/${f}">${esc(n)}</a>`).join(', ') : `<a href="#/f/${k.formulir.id}">${esc(k.formulir.nomor)}</a>`}</p>
   ${ambilNotis()}${k.formulir.mendesak ? alasanMendesak(k.formulir) : ''}
   <div id="langkah-kini"></div>
   <div class="tab" role="tablist">${tabPaket.map(([a, t, n]) => `<button role="tab" type="button" id="tab-${a}" data-tab="${a}" aria-controls="isi-${a}" aria-selected="${a === tabKini}">${t}${n ? ` <span class="angka-tab" title="${n[1]}">${n[0]}<span class="sr"> ${n[1]}</span></span>` : ''}</button>`).join('')}</div>
   ${bagianTab('proses', `<div id="ulang"></div><div id="langkah-aktif"></div>${lanjut ? '<div id="pesanan"></div>' : ''}<div id="gabungan"></div><div id="langkah-lain"></div>
     <div id="gudang-langkah" hidden><div data-tahap="1"><div id="bantuan"></div><div id="cek"></div></div><div data-tahap="2"><div id="harga"></div></div><div data-tahap="3"><div id="ppk"></div></div><div data-tahap="4"><div id="reviu"></div></div></div>`)}
   ${bagianTab('dokumen', '<div id="dokumen"></div>')}
   ${bagianTab('barang', `<div id="anggaran-paket"></div>${kotak('Barang dan anggaran', `<dl class="data"><div><dt>Mata anggaran</dt><dd>${esc(k.mata_anggaran.pekerjaan)}</dd></div><div><dt>Kode rekening</dt><dd>${esc(k.mata_anggaran.kode_rekening)}</dd></div>
     <div><dt>No. RBA</dt><dd>${esc(k.mata_anggaran.no_rba)}</dd></div><div><dt>Nilai perkiraan</dt><dd>${rp(k.nilai_perkiraan)}</dd></div>
     <div><dt>Jenis belanja</dt><dd>${esc(NAMA_JENIS_BELANJA[k.jenis_belanja])}</dd></div>${k.nilai_hps ? `<div><dt>${LABEL_HPS(hpsWajib(k.metode, k.nilai_hps))} ditetapkan</dt><dd>${rp(k.nilai_hps)}</dd></div>` : ''}</dl>
   <div class="tabel-gulir"><table><tr>${bisaPecah ? '<th style="width:44px">Pisah</th>' : ''}<th class="lebar">Barang/jasa</th><th class="angka">Jumlah</th><th>Satuan</th><th class="angka">Harga</th><th class="angka">Total</th></tr>
   ${item.map(i => `<tr>${bisaPecah ? `<td><input type="checkbox" class="pilih-item" value="${i.id}" aria-label="Pisahkan ${esc(i.nama)}"></td>` : ''}<td>${esc(i.nama)}<br><span class="kecil">${esc(i.spesifikasi)}${dariGabungan ? ' · ' + esc(i.formulir?.unit?.nama) : ''}</span></td><td class="angka">${angka(i.jumlah_disetujui)}</td><td>${esc(i.satuan)}</td><td class="angka">${rp(i.harga_satuan)}</td><td class="angka">${rp(i.jumlah_disetujui * i.harga_satuan)}</td></tr>`).join('')}</table></div>${bisaPecah ? `<div class="baris-tombol"><button class="kedua" id="pecah">Pisahkan barang tercentang ke paket lain</button>
     <span class="kecil">Dipakai bila sebagian barang perlu diproses sendiri, misalnya penyedia atau metodenya berbeda. Tidak perlu dicentang bila semua barang diproses bersama.</span></div>` : ''}
     ${giliranPpk && !k.gabungan ? '<details class="jelas"><summary>Menyatukan barang dari beberapa formulir</summary><div>Untuk menyatukan barang sejenis dari beberapa formulir menjadi satu surat ke PP, pakai menu <a href="#/gabung">Gabung mingguan</a>.</div></details>' : ''}`)}`)}
   ${bagianTab('surat', '<div id="cetak-semua"></div>' + kotak('Daftar dokumen', (surat.length ? tabelSurat(surat) : '<p class="kecil">Belum ada.</p>') + (bisaAmbilNomor() && k.metode !== 'e_purchasing' && STATUS_BOLEH_NOMOR.includes(k.status) ? `<p><a class="tombol kedua" href="#/nomor/${k.id}">Ambil nomor dokumen</a> <span class="kecil">Hanya untuk BA Hasil Pengadaan Langsung dan surat lain yang Anda ketik sendiri. Surat Pesanan, BAHP, BAST, dan BAPP bernomor otomatis.</span></p>` : '')))}
   ${bagianTab('bayar', '<div id="spj"></div>')}
   ${bagianTab('riwayat', kotak('Riwayat paket', log.length ? riwayat(log) : '<p class="kecil">Belum ada.</p>'))}`;
  // Pindah tab hanya menyembunyikan, jadi isian yang belum disimpan tidak hilang. Alamat ikut berubah supaya tab tetap sama setelah halaman dimuat ulang.
  isi.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => {
    isi.querySelectorAll('[data-tab]').forEach(x => { x.setAttribute('aria-selected', x === b); $('#isi-' + x.dataset.tab).hidden = x !== b; });
    history.replaceState(null, '', `#/p/${id}` + (b.dataset.tab === 'proses' ? '' : '?tab=' + b.dataset.tab));
  });
  const [temuan, harga, bobot, pos] = await Promise.all([item.length ? q(sb.from('temuan_katalog').select('*').in('item_id', item.map(i => i.id)).order('urut')) : [], item.length ? q(sb.from('harga_item').select('item_id,harga').in('item_id', item.map(i => i.id))) : [],
    q(sb.from('pengaturan').select('nilai').eq('kunci', 'bobot_harga_tertinggi')), rpc('anggaran_pos', { p_ma: [k.mata_anggaran_id], p_paket: id })]);
  // Harga dianggap ditetapkan bila jumlahnya masih sama dengan nilai yang tersimpan
  const hargaTetap = k.nilai_hps != null && item.length > 0 && item.every(i => harga.some(h => h.item_id === i.id)) && Math.abs(item.reduce((t, i) => t + i.jumlah_disetujui * Number(harga.find(h => h.item_id === i.id).harga), 0) - Number(k.nilai_hps)) < 0.01;
  const urutTemuan = item.flatMap(i => temuan.filter(t => t.item_id === i.id));
  // Setelah menyimpan, layar kembali ke atas supaya langkah berikutnya langsung terlihat
  const ulang = async () => { await detailPaket(id); window.scrollTo(0, 0); };
  const jejakSimpan = t => log.filter(l => l.tindakan === t).pop();
  const NAMA_HASIL = { tersedia: 'Tersedia di katalog', sebagian: 'Sebagian tersedia', tidak_tersedia: 'Tidak tersedia' };
  const tautan = u => /^https?:/i.test(u || '') ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u)}</a>` : esc(u);
  const [, langkahPesanan] = await Promise.all([gambarGabungan(k, ulang), lanjut ? gambarPesanan(k, item, ulang, surat, harga) : null, gambarUlang($('#ulang'), daftarUlang, ulang),
    ulangJalan ? null : panelAnggaran($('#anggaran-paket'), new Map([[k.mata_anggaran_id, Number(k.nilai_perkiraan)]]), { paket: id, label: 'Paket ini', ulang }),
    !lihatHps ? null : gambarDokumen($('#dokumen'), { k: hargaTetap ? k : { ...k, nilai_hps: null }, item, temuan, harga, keperluan: dariGabungan ? '' : k.formulir.keperluan, ulang })]);
  pasangCatatTtd(ulang);
  const langkah = lanjut ? langkahPesanan : ['digabung', 'batal'].includes(k.status) ? null : [langkahAwal(k, { daftarUlang, diPp, hargaTetap, surat, lihatHps })];
  const pemilikCek = diPp ? 'PP / Tenaga Pendukung PP' : 'PPK';
  const pengecek = jejakSimpan('cek_katalog')?.sebagai_peran;
  const judulCek = `Sudah dicek${pengecek ? ' ' + NAMA_PERAN[pengecek] : ''}: ${(NAMA_HASIL[k.hasil_cek_katalog] || '').toLowerCase()}`;
  let simpanCekBilaBerubah = async () => true;
  // 1. Cek katalog (pemegang giliran)
  if (giliranPpk || giliranPp) {
    // Saat diminta PPK, PP mengisi cek katalog, survei harga, metode, dan HPS dalam satu kotak (masukan No. 55)
    $('#cek').innerHTML = kotak('1. Cek katalog dan survei harga', `
      <div class="grid"><label>Hasil cek INAPROC<select id="hasil">${pilih([['', '(pilih)'], ['tersedia', 'Tersedia di katalog'], ['sebagian', 'Sebagian tersedia'], ['tidak_tersedia', 'Tidak tersedia']], k.hasil_cek_katalog)}</select></label>
      <label class="penuh">Catatan<textarea id="cat-cek" placeholder="mis. stok cukup, pengiriman 3 hari">${esc(k.catatan_cek_katalog)}</textarea></label></div>${isianTemuan(item, temuan)}
      <label id="wadah-pembanding" hidden>Alasan harga pembanding kurang dari tiga <span class="wajib">*</span><textarea id="alasan-pembanding" maxlength="1000" placeholder="mis. hanya satu penyedia resmi yang menangani merek ini">${esc(k.alasan_pembanding)}</textarea></label>
      <div id="ringkas-survei"></div>
      ${giliranPp ? `<h4>Usulan untuk PPK</h4><div class="grid"><label>Usulan metode <span class="wajib">*</span><select id="u-metode">${pilih([['', '(pilih)'], ...Object.entries(NAMA_METODE)], k.usulan_metode)}</select></label>
      <label class="penuh">Catatan untuk PPK<textarea id="u-catatan">${esc(k.usulan_catatan_pp)}</textarea></label></div>
      <button class="kedua" id="u-simpan">Simpan dulu</button><span class="kecil">Boleh belum lengkap, belum dikirim ke PPK.</span><div class="aksi-tetap"><button id="u-kembali" class="besar">Simpan & kirim hasil</button><div class="sebab-simpan kecil"></div></div>`
      : `<div class="aksi-utama"><button id="simpan-cek" class="besar">Simpan hasil cek</button><div class="sebab-simpan kecil"></div></div>`}`, pemilikCek);
    if (giliranPp || !k.hasil_cek_katalog) $('#cek').firstElementChild.classList.add('sorot');
    // Isian kotak 1 ikut tersimpan saat tombol utama ditekan, supaya tidak ada yang tertinggal
    const ringkasSurvei = () => {
      const baris = [...$('#cek').querySelectorAll('.baris-temuan')].map(bacaBaris).filter(t => Number(t.harga) > 0), h = pratinjauUsulan(item, baris, { disetujui: Number(k.nilai_perkiraan), sisa: Number(pos[0]?.sisa || 0), bobot: Number(bobot[0]?.nilai ?? 0.5) });
      h.h.forEach(x => { $(`.temuan-barang[data-item="${x.i.id}"] .ringkas-harga`, $('#cek')).innerHTML = x.n ? `${x.n} harga dihitung · rata-rata ${rp(Math.round(x.rata))} · tertinggi ${rp(Math.round(x.hi))} · <b>usulan ${rp(x.usulan)}</b>` : ''; });
      $('#wadah-pembanding').hidden = !h.kurang.length;
      // Kurang dari tiga harga hanya boleh disimpan bila ada alasannya (masukan No. 67)
      const kurang = h.kurang.length && !$('#alasan-pembanding').value.trim(), tb = $('#simpan-cek') || $('#u-kembali');
      tb.disabled = !!kurang; $('.sebab-simpan', $('#cek')).innerHTML = kurang ? `Tombol ini aktif setelah setiap barang punya 3 harga, atau alasannya ditulis. Yang masih kurang: ${esc(h.kurang.join(', '))}.` : '';
      const lewat = h.total - Number(k.nilai_perkiraan);
      $('#ringkas-survei').innerHTML = !baris.length ? '' : `<div class="notis ${h.lengkap && lewat > 0 ? 'kuning' : 'hijau'}"><b>Usulan ${rp(h.total)}</b> dari nilai yang disetujui ${rp(k.nilai_perkiraan)}.${h.lengkap ? '' : ' Barang tanpa survei masih memakai harga formulir.'} ${h.lengkap && lewat > 0 ? `Lebih tinggi ${rp(lewat)}, jadi ${giliranPp ? 'setelah dikirim, paket ditelaah Perencana lalu disetujui ulang PPTK dan KPA. KPA dan PPK mendapat pemberitahuan.' : 'perlu persetujuan ulang bila ditetapkan sebesar ini.'}` : JELAS_USULAN}</div>`;
    };
    pasangTemuan($('#cek'), ringkasSurvei); $('#alasan-pembanding').oninput = ringkasSurvei;
    const simpanCek = async paksa => {
      const h = $('#hasil').value, c = $('#cat-cek').value, t = bacaTemuan($('#cek'));
      if (!t) return false;
      if (!h && (paksa || !samaTemuan(t, urutTemuan) || c.trim() !== (k.catatan_cek_katalog || ''))) { pesan('Pilih hasil cek INAPROC.', true); return false; }
      const a = $('#wadah-pembanding').hidden ? '' : $('#alasan-pembanding').value.trim();
      if (h && (paksa || h !== k.hasil_cek_katalog || c !== (k.catatan_cek_katalog || '') || a !== (k.alasan_pembanding || '') || !samaTemuan(t, urutTemuan))) await rpc('simpan_survei', { p_paket: id, p_hasil: h, p_catatan: c, p_temuan: t, p_alasan_pembanding: a || null });
      return true;
    };
    simpanCekBilaBerubah = () => simpanCek(false);
    if (giliranPpk) $('#simpan-cek').onclick = async () => { if (!await simpanCek(true)) return; setNotis('✓ Survei harga tersimpan. Berikutnya, tetapkan harganya.'); ulang(); };
    else {
      const kirimUsulan = async kembali => {
        if (kembali && !$('#hasil').value && $('.isian', $('#cek'))?.hidden) $('[data-ubah]', $('#cek')).click();
        if (kembali && !$('#u-metode').value) return pesan('Pilih usulan metode.', true);
        if (kembali && !$('#wadah-pembanding').hidden && !$('#alasan-pembanding').value.trim()) return pesan('Tulis alasan harga pembanding kurang dari tiga.', true);
        // saat dikirim selalu disimpan, karena basis data mencatat bahwa hasilnya diperiksa setelah diminta PPK
        if (!await simpanCek(kembali)) return;
        const metode = $('#u-metode').value || null, catatan = $('#u-catatan').value.trim() || null;
        if (!kembali) { await rpc('isi_usulan_pp', { p_paket: id, p_metode: metode, p_nilai_hps: null, p_tanggal_hps: null, p_tautan_hps: null, p_catatan: catatan, p_kembalikan: false }); setNotis('Tersimpan, tetapi belum dikirim ke PPK.', 'kuning'); return ulang(); }
        const st = await rpc('pp_kirim_hasil', { p_paket: id, p_metode: metode, p_catatan: catatan });
        setNotis(st === 'persetujuan_ulang' ? 'Hasil survei melebihi nilai yang disetujui KPA. Paket sekarang ditelaah Perencana untuk persetujuan ulang.' : '✓ Hasil survei sudah dikirim ke PPK.', st === 'persetujuan_ulang' ? 'kuning' : 'hijau'); ulang();
      };
      $('#u-simpan').onclick = () => kirimUsulan(false);
      $('#u-kembali').onclick = () => kirimUsulan(true);
    }
    const isiCek = isiTabel([['Catatan', esc(k.catatan_cek_katalog), true], ['Alasan pembanding kurang dari tiga', esc(k.alasan_pembanding), true]]) + tabelTemuan(item, temuan);
    if (giliranPp && k.usulan_pada && k.usulan_pada > k.bantuan_pp_diminta_pada) tampilTersimpan($('#cek'), isiCek + isiTabel([['Usulan metode', esc(NAMA_METODE[k.usulan_metode])], ['Catatan untuk PPK', esc(k.usulan_catatan_pp), true]]) +
      '<p class="kecil">Belum dikirim. PPK baru bisa melanjutkan setelah Anda menekan tombol di bawah.</p>', jejakSimpan('cek_katalog'), ulang, k.hasil_cek_katalog ? judulCek : 'Sudah disimpan');
    else if (giliranPpk && k.hasil_cek_katalog) tampilTersimpan($('#cek'), isiCek, jejakSimpan('cek_katalog'), ulang, judulCek);
  } else {
    const jj = jejakSimpan('cek_katalog');
    $('#cek').innerHTML = kotak('1. Cek katalog dan survei harga', k.hasil_cek_katalog ? `<p class="tanda-simpan">✓ ${esc(judulCek)}${jj ? ` <span class="kecil">oleh ${esc(jj.pegawai?.nama)}, ${waktu(jj.waktu)}</span>` : ''}</p>${isiTabel([['Catatan', esc(k.catatan_cek_katalog), true], ['Alasan pembanding kurang dari tiga', esc(k.alasan_pembanding), true]])}${tabelTemuan(item, temuan)}` : '<p>Belum dicek.</p>', bisaUbah ? pemilikCek : '');
  }
  // 2. Penetapan harga oleh PPK
  const surveiTampil = item.flatMap(i => temuan.filter(t => t.item_id === i.id));
  await gambarPenetapan($('#harga'), { k: hargaTetap || !giliranPpk ? k : { ...k, nilai_hps: null }, item, temuan: surveiTampil, usulan, harga, bisa: giliranPpk, ulang, sebelum: () => simpanCekBilaBerubah() });
  // 3. Penilaian & persiapan PPK
  if (giliranPpk) {
    const spekIsian = item.filter(i => i.spesifikasi_ppk || !(i.spesifikasi || '').trim());
    $('#ppk').innerHTML = kotak('3. Metode, kode RUP, dan penilaian PPK', `<div class="grid">
      <label>Jenis belanja (menentukan checklist SPJ)<select id="jenis-belanja">${pilih(Object.entries(NAMA_JENIS_BELANJA), k.jenis_belanja)}</select></label>
      <label>Metode <span class="wajib">*</span><select id="metode">${pilih([['', '(pilih)'], ...Object.entries(NAMA_METODE)], k.metode || k.usulan_metode)}</select>${!k.metode && k.usulan_metode ? '<span class="kecil">diisi dari usulan PP</span>' : ''}</label>
      <label>Kode RUP <span class="wajib">*</span><input id="rup" value="${esc(k.kode_rup)}"></label>
      <label class="penuh">Penilaian tertulis PPK <span class="wajib">*</span><textarea id="penilaian" placeholder="mis. Barang tersedia di katalog elektronik dengan harga wajar; metode E-Purchasing">${esc(k.penilaian_ppk)}</textarea></label>
      <div class="penuh bukan-ep">
        <label id="wadah-alasan-ep">Alasan tidak memakai E-Purchasing <span class="wajib">*</span> <span class="kecil">(wajib karena barang tersedia di katalog)</span><textarea id="alasan-ep">${esc(k.alasan_pengecualian_epurch)}</textarea></label>
        <div class="grid"><label>Fitur SPSE (bila ada)<input id="spse" value="${esc(k.fitur_spse)}"></label><label>Alasan fitur SPSE<input id="alasan-spse" value="${esc(k.alasan_fitur_spse)}"></label></div>
      </div>
      <label class="penuh">Spesifikasi ringkas<textarea id="spek">${esc(k.spesifikasi_ringkas)}</textarea></label></div>
      ${spekIsian.length ? `<h4>Spesifikasi barang <span class="wajib">*</span></h4><p class="kecil">Belum diisi di formulir. Wajib sebelum dikirim ke PP, karena tercetak di Spesifikasi, Surat Pesanan, dan BAST.</p>${spekIsian.map(i => `<label class="penuh">${esc(i.nama)} <span class="kecil">${angka(i.jumlah_disetujui)} ${esc(i.satuan)}</span><input class="spek-item" data-item="${i.id}" maxlength="1000" value="${esc(i.spesifikasi)}" placeholder="mis. ukuran, bahan, kapasitas, isi per kemasan"></label>`).join('')}` : ''}
      ${temuan.length ? '<p><button type="button" class="kedua kecil-tombol" id="isi-penilaian">Isi penilaian dari survei harga</button> <span class="kecil">Masih bisa diubah sebelum disimpan.</span></p>' : ''}
      <details class="jelas"><summary>Yang wajib sebelum dikirim</summary><div>Yang wajib sebelum Kirim ke PP: hasil cek katalog, penetapan harga, metode, kode RUP, penilaian tertulis, dan spesifikasi setiap barang.</div></details>
      <button id="simpan-ppk" class="kedua">Simpan</button>
      <div class="aksi-tetap"><button id="kirim" class="besar">Simpan & kirim ke PP</button></div>`, 'PPK');
    if (hargaTetap) $('#ppk').firstElementChild.classList.add('sorot');
    // Pilihan pertama PPK: minta PP menyurvei, atau mengisi sendiri
    const awalSurvei = !k.hasil_cek_katalog && S.isiSendiri !== id && !temuan.length;
    $('#bantuan').innerHTML = kotak(k.hasil_cek_katalog ? 'Minta PP menyurvei lagi' : awalSurvei ? 'Siapa yang menyurvei harga?' : 'Atau minta PP yang menyurvei', `<label>Pesan untuk PP <span class="wajib">*</span><textarea id="cat-bantuan">Mohon cek ketersediaan di katalog INAPROC dan survei 3 sampai 5 harga, lalu usulkan metodenya.</textarea></label>
      <div class="baris-tombol"><button id="kirim-bantuan" class="${awalSurvei ? 'besar' : 'kedua'}">Minta PP survei harga</button>${awalSurvei ? '<button class="kedua" id="isi-sendiri">Saya isi sendiri</button>' : ''}</div>
      <p class="kecil">Selama di PP, paket ini hanya bisa Anda lihat. Permintaan ini tidak menerbitkan surat.</p>`, 'PPK');
    if (k.hasil_cek_katalog || !awalSurvei) $('#bantuan').before($('#cek')); else $('#cek').hidden = true;
    if ($('#isi-sendiri')) $('#isi-sendiri').onclick = () => { S.isiSendiri = id; ulang(); };
    const aturTampil = () => {
      const ep = $('#metode').value === 'e_purchasing' || !$('#metode').value;
      $('.bukan-ep').hidden = ep;
      $('#wadah-alasan-ep').hidden = $('#hasil').value !== 'tersedia';
    };
    $('#metode').onchange = aturTampil; $('#hasil').onchange = aturTampil; aturTampil();
    if ($('#isi-penilaian')) $('#isi-penilaian').onclick = () => {
      if ($('#penilaian').value.trim() && !confirm('Ganti penilaian yang sudah tertulis?')) return;
      $('#penilaian').value = 'Hasil survei harga: ' + item.map(i => { const v = temuan.filter(t => t.item_id === i.id && t.harga && t.layak !== false), n = v.map(t => hargaBanding(t, i.jumlah_disetujui)), h = harga.find(x => x.item_id === i.id);
        return `${i.nama} memiliki ${v.length} harga pembanding${v.length ? `, terendah ${rp(Math.round(Math.min(...n)))} dan tertinggi ${rp(Math.round(Math.max(...n)))}` : ''}${hargaTetap && h ? `, ditetapkan ${rp(h.harga)}` : ''}`; }).join('; ') + `. ${hargaTetap ? `Nilai seluruhnya ${rp(k.nilai_hps)}, tidak melebihi nilai yang disetujui KPA sebesar ${rp(k.nilai_perkiraan)}.` : ''}`;
    };
    const simpanPpk = async () => {
      const ep = $('#metode').value === 'e_purchasing';
      const d = { jenis_belanja: $('#jenis-belanja').value, metode: $('#metode').value || undefined, kode_rup: $('#rup').value.trim() || undefined,
        penilaian_ppk: $('#penilaian').value.trim() || undefined, alasan_pengecualian_epurch: ep ? undefined : $('#alasan-ep').value.trim() || undefined,
        fitur_spse: ep ? undefined : $('#spse').value.trim() || undefined, alasan_fitur_spse: ep ? undefined : $('#alasan-spse').value.trim() || undefined,
        spesifikasi_ringkas: $('#spek').value.trim() || undefined };
      const spek = Object.fromEntries([...document.querySelectorAll('.spek-item')].filter(x => x.value.trim() !== (x.defaultValue || '').trim()).map(x => [x.dataset.item, x.value.trim()]));
      if (Object.keys(spek).length) await rpc('lengkapi_spesifikasi', { p_paket: id, p_data: spek });
      await rpc('ppk_isi_paket', { p_paket: id, p_data: d });
    };
    $('#simpan-ppk').onclick = async () => { if (!await simpanCekBilaBerubah()) return; await simpanPpk(); setNotis('✓ Tersimpan. Kalau sudah lengkap, tekan Simpan & kirim ke PP.'); ulang(); };
    // Kirim ke PP selalu menyimpan isian dulu, supaya yang diperiksa sama dengan yang tampil di layar
    $('#kirim').onclick = async () => {
      const kurang = [];
      if (!$('#hasil').value) kurang.push('hasil cek katalog (langkah 1)');
      if (!hargaTetap || $('#harga .isian')?.hidden === false) kurang.push('penetapan harga (langkah 2, tekan Tetapkan harga)');
      if (!$('#metode').value) kurang.push('metode');
      if (!$('#rup').value.trim()) kurang.push('kode RUP');
      if (!$('#penilaian').value.trim()) kurang.push('penilaian tertulis PPK');
      const spekKosong = [...document.querySelectorAll('.spek-item')].filter(x => !x.value.trim()).length; if (spekKosong) kurang.push(`spesifikasi ${spekKosong} barang`);
      if (kurang.length) { document.querySelectorAll('#cek [data-ubah], #ppk [data-ubah]').forEach(b => b.offsetParent && b.closest('.kartu').contains($('#metode')) && b.click()); }
      if (kurang.length) return pesan('Belum bisa dikirim ke PP. Lengkapi dulu: ' + kurang.join(', ') + '.', true);
      if (!confirm('Simpan isian dan kirim ke Pejabat Pengadaan? Surat PPK kepada PP akan terbit dengan nomor dan tanggal hari ini.')) return;
      if (!await simpanCekBilaBerubah()) return;
      await simpanPpk();
      await rpc('kirim_ke_pp_lengkap', { p_paket: id }); setNotis('✓ Dikirim ke PP. Surat PPK kepada PP sudah terbit dan bisa dicetak di tab Dokumen.'); ulang();
    };
    if (k.metode || k.penilaian_ppk) {
      const belum = [[k.metode, 'metode'], [k.kode_rup, 'kode RUP'], [k.penilaian_ppk, 'penilaian tertulis'], [k.hasil_cek_katalog, 'hasil cek katalog (langkah 1)'], [hargaTetap, 'penetapan harga (langkah 2)'], [!item.some(i => !(i.spesifikasi || '').trim()), 'spesifikasi barang']].filter(x => !x[0]).map(x => x[1]);
      tampilTersimpan($('#ppk'), isiTabel([['Jenis belanja', esc(NAMA_JENIS_BELANJA[k.jenis_belanja])], ['Metode', esc(NAMA_METODE[k.metode])], ['Kode RUP', esc(k.kode_rup)],
        ['Berkas HPS lama', tautan(k.tautan_hps)],
        ['Penilaian tertulis', esc(k.penilaian_ppk), true], ['Alasan tidak memakai E-Purchasing', esc(k.alasan_pengecualian_epurch), true], ['Fitur SPSE', esc([k.fitur_spse, k.alasan_fitur_spse].filter(Boolean).join(': ')), true], ['Spesifikasi ringkas', esc(k.spesifikasi_ringkas), true]]) +
        `<p class="kecil">${belum.length ? `Yang masih perlu diisi sebelum dikirim: <b>${belum.join(', ')}</b>.` : 'Syarat sudah lengkap. Berikutnya, kirim ke PP.'}</p>`, jejakSimpan('penilaian_ppk'), ulang);
    }
    $('#kirim-bantuan').onclick = async () => {
      const cat = $('#cat-bantuan').value.trim(); if (!cat) return pesan('Tulis apa yang perlu dicek PP.', true);
      if (!await simpanCekBilaBerubah()) return;
      if (hargaTetap) await simpanPpk();
      await rpc('minta_bantuan_pp', { p_paket: id, p_catatan: cat });
      setNotis('✓ Permintaan terkirim. Paket sekarang di PP dan kembali ke Anda setelah mereka selesai.'); ulang();
    };
    if ($('#pecah')) $('#pecah').onclick = async () => {
      const ids = [...isi.querySelectorAll('.pilih-item:checked')].map(c => c.value); if (!ids.length) return pesan('Centang dulu barang yang ingin dipisahkan.', true);
      const nama = prompt('Nama paket baru untuk barang yang dipisahkan:'); if (!nama) return;
      const baru = await rpc('pecah_paket', { p_paket: id, p_item_ids: ids, p_nama: nama }); location.hash = '#/p/' + baru;
    };
  } else if (!k.metode && !k.penilaian_ppk) $('#ppk').innerHTML = kotak('3. Metode, kode RUP, dan penilaian PPK', '<p class="kecil">Belum diisi PPK.</p>');
  else $('#ppk').innerHTML = kotak('3. Metode, kode RUP, dan penilaian PPK', `<dl class="data"><div><dt>Metode</dt><dd>${esc(NAMA_METODE[k.metode] || '-')}</dd></div><div><dt>Kode RUP</dt><dd>${esc(k.kode_rup || '-')}</dd></div>
    <div class="penuh"><dt>Penilaian</dt><dd>${esc(k.penilaian_ppk || '-')}</dd></div></dl>`, 'PPK');
  if (diPp && !giliranPp || diPp && punya('ppk')) {
    $('#bantuan').insertAdjacentHTML('afterbegin', `<div class="kartu peringatan"><b>Paket sedang di PP</b> sejak ${waktu(k.bantuan_pp_diminta_pada)}. Permintaan PPK: ${esc(k.bantuan_pp_catatan)}
      ${punya('ppk') ? '<div class="baris-tombol"><button class="kedua" id="tarik-bantuan">Tarik kembali ke PPK</button> <span class="kecil">Bila PP belum sempat mengerjakan. Isian PP yang sudah tersimpan tidak hilang.</span></div>' : ''}</div>`);
    if ($('#tarik-bantuan')) $('#tarik-bantuan').onclick = async () => {
      if (!confirm('Tarik kembali paket ini ke PPK? PP tidak bisa mengisi lagi sampai diminta ulang.')) return;
      await rpc('tarik_bantuan_pp', { p_paket: id }); setNotis('Paket ditarik kembali. Sekarang giliran PPK.', 'hijau'); ulang();
    };
  } else if (bisaUbah && !diPp && k.usulan_pada) {
    $('#ppk').insertAdjacentHTML('beforebegin', kotak('Usulan dari PP', isiTabel([['Usulan metode', esc(NAMA_METODE[k.usulan_metode])], ['Usulan nilai', k.usulan_nilai_hps ? rp(k.usulan_nilai_hps) : ''], ['Berkas HPS', tautan(k.usulan_tautan_hps)], ['Catatan PP', esc(k.usulan_catatan_pp), true]]) +
      `<p class="kecil">Dikirim ${waktu(k.usulan_pada)}. PPK yang menetapkan harga dan metodenya.</p>`));
  }
  // 3. Reviu PP
  if (k.status === 'dikirim_ke_pp' && punya('pp')) {
    $('#reviu').innerHTML = kotak('4. Periksa kiriman PPK', `${isiTabel([['Metode', esc(NAMA_METODE[k.metode])], ['Kode RUP', esc(k.kode_rup)], [LABEL_HPS(hpsWajib(k.metode, k.nilai_hps)), rp(k.nilai_hps)], ['Penilaian PPK', esc(k.penilaian_ppk), true]])}
      <div class="tabel-gulir"><table><tr><th>Barang/jasa</th><th class="angka">Jumlah</th><th class="angka">Harga ditetapkan</th><th class="angka">Total</th></tr>${item.map(i => { const h = Number(harga.find(x => x.item_id === i.id)?.harga || 0); return `<tr><td>${esc(i.nama)}<br><span class="kecil">${esc(i.spesifikasi)}</span></td><td class="angka">${angka(i.jumlah_disetujui)} ${esc(i.satuan)}</td><td class="angka">${h ? rp(h) : '-'}</td><td class="angka">${h ? rp(h * i.jumlah_disetujui) : '-'}</td></tr>`; }).join('')}</table></div><label>Catatan (wajib bila dikembalikan)<textarea id="cat-reviu"></textarea></label>
      <div class="aksi-utama"><button id="sesuai" class="besar">Sesuai, lanjut ke pesanan</button> <button class="bahaya" id="tolak">Kembalikan ke PPK</button></div>`, 'Pejabat Pengadaan');
    $('#reviu').firstElementChild.classList.add('sorot');
    $('#sesuai').onclick = async () => { await rpc('reviu_pp', { p_paket: id, p_sesuai: true, p_catatan: $('#cat-reviu').value || null }); setNotis(k.metode === 'e_purchasing' ? `✓ Kiriman PPK sesuai. Berikutnya, ${await rpc('pemesan', { p_paket: id }) === 'pp' ? 'pesan barangnya di INAPROC dengan akun PP' : 'PPK memesan di INAPROC karena nilainya di atas Rp200 juta'}.` : '✓ Kiriman PPK sesuai. Berikutnya, buat pesanannya.'); ulang(); };
    $('#tolak').onclick = async () => { await rpc('reviu_pp', { p_paket: id, p_sesuai: false, p_catatan: $('#cat-reviu').value }); setNotis('Paket dikembalikan ke PPK dengan catatan Anda.', 'kuning'); ulang(); };
  }
  if (langkah) {
    const kini = langkah[0]?.no ?? 8, milik = langkah.some(giliranSaya);
    $('#langkah-kini').innerHTML = kartuLangkah(langkah);
    susunLangkah(lanjut ? 5 : kini, milik && !langkah[0]?.ulang, lihatHps);
  }
  // Checklist kelengkapan pembayaran (hanya berkas wajib ke Bendahara yang dicetak)
  const sudah = wajib.length - belumBerkas;
  const nd = surat.find(x => x.jenis === 'nota_dinas_pptk');
  const pilihYT = (idx, v) => `<select id="${idx}" ${bisaCentang ? '' : 'disabled'}><option value="" ${v == null ? 'selected' : ''}>(belum diketahui)</option><option value="true" ${v === true ? 'selected' : ''}>Ya</option><option value="false" ${v === false ? 'selected' : ''}>Tidak</option></select>`;
  const barisCentang = x => `<li><label class="centang"><input type="checkbox" data-spj="${x.syarat_id}" ${x.lengkap ? 'checked' : ''} ${bisaCentang && !x.otomatis ? '' : 'disabled'}> <span>${esc(x.uraian)}${x.berlaku == null && x.keterangan ? ` <i class="kecil">(${esc(x.keterangan.charAt(0).toLowerCase() + x.keterangan.slice(1))})</i>` : ''}<br>${x.ba.length ? `<span class="kecil">Terbit di SAPI: ${x.ba.map(s => `${esc(s.nomor)} (${s.ttd_basah_pada ? 'sudah' : 'belum'} bertanda tangan basah)`).join(', ')}</span><br>` : ''}<span class="kecil dasar">Dasar: ${esc(x.dasar)}</span></span></label></li>`;
  // Sebelum pesanan dibuat belum ada yang bisa diisi (masukan No. 56); lembar cetaknya tetap tersedia
  const cetakSpj = nd ? `<a class="tombol kedua" href="#/s/${nd.id}?lampiran=1">Cetak checklist kelengkapan pembayaran</a>` : '<p class="kecil">Tombol cetak muncul setelah Nota Dinas terbit.</p>';
  if (!adaPesanan) { $('#spj').innerHTML = kotak('Checklist kelengkapan pembayaran', `<p>Mulai diisi setelah pesanan dibuat. Untuk paket ini ada ${wajib.length} berkas yang nanti diperlukan Bendahara.</p>${cetakSpj}`); return; }
  $('#spj').innerHTML = kotak(`Checklist kelengkapan pembayaran <span class="kecil">${sudah}/${wajib.length} lengkap</span>`, `
    <details class="jelas"><summary>Dasar daftar ini</summary><div>Berkas paling sedikit yang wajib untuk pengajuan pembayaran kepada Bendahara, menurut jenis belanja <b>${esc(NAMA_JENIS_BELANJA[k.jenis_belanja])}</b> dan nilai ${rp(nilaiDokumen)} (angka ${spj[0]?.butir ?? '-'} Lampiran I SE Sekda 84/SE/2019). Daftar ini dicetak sebagai lampiran Nota Dinas.</div></details>
    <div class="grid"><label>Penyedia PKP dan dikenakan PPN? <span class="kecil">(terisi dari data penyedia)</span>${pilihYT('pkp', k.penyedia_pkp)}</label><label>Pembayaran bertahap?${pilihYT('bertahap', k.bayar_bertahap)}</label></div>
    <ul class="ceklis">${wajib.map(barisCentang).join('')}</ul>
    ${arsip.length ? `<details class="lipat"><summary class="kecil">Arsip PPTK/PPK (${arsip.length} berkas, tidak dilampirkan ke Bendahara)</summary><ul class="ceklis">${arsip.map(barisCentang).join('')}</ul></details>` : ''}
    ${cetakSpj}`, 'PPTK / PPK / Pengadministrasi');
  $('#spj').querySelectorAll('[data-spj]').forEach(c => c.onchange = async () => { await rpc('centang_spj', { p_paket: id, p_syarat: +c.dataset.spj, p_sudah: c.checked }); pesan('Checklist tersimpan.'); });
  const aturBayar = async () => { const v = x => $(x).value === '' ? null : $(x).value === 'true'; await rpc('atur_syarat_bayar', { p_paket: id, p_pkp: v('#pkp'), p_bertahap: v('#bertahap') }); pesan('Tersimpan.'); ulang(); };
  if ($('#pkp')) { $('#pkp').onchange = aturBayar; $('#bertahap').onchange = aturBayar; }
}

// ---------- cetak surat (format surat dinas Puskesmas Menteng) ----------
const KOP = `<table class="kop"><tr><td class="kop-logo"><img src="logo-jaya-raya.png" alt="Logo Jaya Raya"></td><td class="kop-teks">
  PEMERINTAH PROVINSI DAERAH KHUSUS IBUKOTA JAKARTA<br>DINAS KESEHATAN<br>SUKU DINAS KESEHATAN KOTA ADMINISTRASI JAKARTA PUSAT<br>
  <b class="kop-besar">PUSAT KESEHATAN MASYARAKAT MENTENG</b><br>
  <span class="kop-kecil">Jalan Pegangsaan Barat Nomor 14, Kecamatan Menteng, Jakarta Pusat, DKI Jakarta<br>Telepon (021) 3103439, Faksimile (021) 3103439<br>
  Email puskesmas.menteng@jakarta.go.id &nbsp;|&nbsp; Laman https://puskesmasmenteng.jakarta.go.id</span></td><td class="kop-logo"></td></tr></table>`;
// Isi satu surat, dipakai halaman surat dan halaman cetak semua dokumen
async function naskahSurat(s, { hanyaLampiran = false, checklist = false } = {}) {
  const d = s.isi;
  const plt = p => (p?.plt && /plt/i.test(p.plt) ? 'Plt. ' : '');
  const total = (d.item || []).reduce((t, i) => t + (i.jumlah_harga || 0), 0);
  const perihal = 'Permintaan ' + (d.anggaran?.pekerjaan || '');
  const identitas = `<table class="tanpa-garis identitas">
    ${d.formulir?.klaster ? `<tr><td>Klaster</td><td>: ${esc(NAMA_KLASTER[d.formulir.klaster])}</td></tr>` : ''}
    ${d.formulir?.program ? `<tr><td>Program/Unit Pelayanan</td><td>: ${esc(d.formulir.program)}</td></tr>` : ''}
    ${d.formulir?.kegiatan ? `<tr><td>Kegiatan</td><td>: ${esc(d.formulir.kegiatan)}</td></tr>` : ''}
    <tr><td>Rincian Kegiatan</td><td>: ${esc(d.anggaran?.pekerjaan)}</td></tr>
    <tr><td>Paket</td><td>: ${esc(d.paket?.nomor_paket)}</td></tr>
    <tr><td>Nomor RBA</td><td>: ${esc(d.anggaran?.no_rba)}</td></tr>
    <tr><td>Kode Rekening</td><td>: ${esc(d.anggaran?.kode_rekening)}</td></tr>
    ${d.paket?.gabungan ? `<tr><td>Gabungan formulir</td><td>: ${esc(d.formulir?.nomor)} (${esc(d.formulir?.unit)})</td></tr>` : ''}
    ${d.paket?.kode_rup ? `<tr><td>Kode RUP</td><td>: ${esc(d.paket.kode_rup)}</td></tr>` : ''}
    <tr><td>Tahun Anggaran</td><td>: ${esc(d.anggaran?.tahun)}</td></tr>
    <tr><td>Lokasi</td><td>: Puskesmas Menteng</td></tr></table>`;
  const tabel = `<table class="rincian"><tr><th>No</th><th>Nama Barang</th><th>Spesifikasi</th><th>Vol</th><th>Satuan</th><th>Harga Satuan (Rp)</th><th>Jumlah (Rp)</th></tr>
    ${(d.item || []).map((i, n) => `<tr><td class="tengah">${n + 1}</td><td>${esc(i.nama)}</td><td>${esc(i.spesifikasi)}</td><td class="angka">${angka(i.jumlah)}</td><td>${esc(i.satuan)}</td><td class="angka">${angka(i.harga_satuan)}</td><td class="angka">${angka(i.jumlah_harga)}</td></tr>`).join('')}
    <tr><td colspan="5"><i>Terbilang : ${esc(terbilang(total))}</i></td><td class="angka"><b>Total</b></td><td class="angka"><b>${angka(total)}</b></td></tr></table>`;
  const ttd = (jabatan, p) => `<div class="ttd">${jabatan}<br><br><br><br><br><b><u>${esc(p?.nama || '……………………')}</u></b><br>NIP ${esc(p?.nip || '……………………')}</div>`;
  const pengganti = alineaPengganti(s), adaSpek = !!d.spesifikasi?.item?.length;
  const kepalaKanan = (kepada) => `<table class="tanpa-garis kepala-surat"><tr><td style="width:55%"><table class="tanpa-garis">
      <tr><td>Nomor</td><td>: ${esc(s.nomor)}</td></tr><tr><td>Sifat</td><td>: Biasa</td></tr><tr><td>Lampiran</td><td>: ${adaSpek && s.jenis === 'surat_ppk_pp' ? '1 (satu) berkas' : '-'}</td></tr><tr><td>Hal</td><td>: ${esc(perihal)}</td></tr></table></td>
      <td>Jakarta, ${tgl(s.tanggal)}<br><br>Kepada<br>Yth. ${kepada}<br>Puskesmas Menteng<br>Jl. Pegangsaan Barat No. 14<br>di<br>&nbsp;&nbsp;&nbsp;&nbsp;Jakarta Pusat</td></tr></table>`;
  let badan = '';
  if (s.jenis === 'nota_dinas_pptk') {
    badan = `<p class="tengah"><b><u>NOTA DINAS</u></b></p>
     <table class="tanpa-garis identitas"><tr><td>Kepada Yth.</td><td>: ${plt(d.kapus)}Kepala Puskesmas Kecamatan Menteng selaku Kuasa Pengguna Anggaran</td></tr>
     <tr><td>Dari</td><td>: Pejabat Pelaksana Teknis Kegiatan (PPTK)</td></tr>
     <tr><td>Tanggal</td><td>: ${tgl(s.tanggal)}</td></tr><tr><td>Nomor</td><td>: ${esc(s.nomor)}</td></tr><tr><td>Sifat</td><td>: Biasa</td></tr>
     <tr><td>Lampiran</td><td>: 1 (satu) berkas</td></tr><tr><td>Hal</td><td>: ${esc(perihal)}</td></tr></table><hr>
     <p>Dengan hormat, berdasarkan Rencana Umum Pengadaan Puskesmas Menteng dan Formulir Permintaan Belanja Nomor ${esc(d.formulir?.nomor)} tanggal ${tgl(d.formulir?.tanggal)} dari ${esc(d.formulir?.unit)}, untuk pelaksanaan :</p>
     ${identitas}${pengganti}<p>Bersama ini kami ajukan kebutuhan barang/jasa sebagai berikut :</p>${tabel}
     ${d.catatan_keberatan_pptk ? `<p>Catatan PPTK: ${esc(d.catatan_keberatan_pptk)}</p>` : ''}
     <p>Demikian kami sampaikan, atas perkenannya kami ucapkan terima kasih.</p>${ttd('Pejabat Pelaksana Teknis Kegiatan', d.pptk)}`;
  } else if (s.jenis === 'surat_kpa_ppk') {
    badan = `${kepalaKanan('Pejabat Pembuat Komitmen')}
     <p>Sehubungan dengan Nota Dinas dari Pejabat Pelaksana Teknis Kegiatan, perihal sebagaimana tersebut di atas, bersama ini kami minta Saudara segera melaksanakan proses pengadaan barang/jasa tersebut sesuai ketentuan peraturan perundangan yang berlaku untuk pelaksanaan :</p>
     ${identitas}${pengganti}<p>Adapun kebutuhan barang/jasa sebagaimana dimaksud adalah sebagai berikut :</p>${tabel}
     <p>Demikian disampaikan, atas perhatiannya diucapkan terima kasih.</p>${ttd(`${plt(d.kapus)}Kepala Puskesmas Menteng<br>Selaku Kuasa Pengguna Anggaran`, d.kapus)}`;
  } else if (s.jenis === 'surat_ppk_pp') {
    badan = `${kepalaKanan('Pejabat Pengadaan')}
     <p>Sehubungan dengan akan dilaksanakannya pengadaan barang/jasa pada Puskesmas Menteng, dengan ini saya mengajukan permohonan pengadaan barang/jasa untuk kegiatan berikut ini:</p>
     ${identitas}${d.paket?.metode ? `<p>Metode pengadaan: ${esc(NAMA_METODE[d.paket.metode])}.</p>` : ''}<p>Dengan rincian sebagai berikut :</p>${tabel}
     <p>Sebagai dasar pelaksanaan, terlampir ${adaSpek ? 'Spesifikasi yang memuat rincian harga' : 'Spesifikasi Teknis'}.</p>
     <p>Demikian kiranya menjadi maklum dan atas kerjasamanya yang baik diucapkan terima kasih.</p>${ttd('Pejabat Pembuat Komitmen', d.ppk)}`;
  }
  const naskah = naskahPesanan(s, ttd);
  if (naskah) badan = naskah.badan;
  // Lampiran: checklist kelengkapan pembayaran, dibaca langsung dari paket (bukan salinan saat terbit)
  let lampiran = naskah?.lampiran || '';
  if (checklist && s.jenis === 'nota_dinas_pptk' && s.paket_id) {
    const daftar = (await rpc('checklist_pembayaran', { p_paket: s.paket_id })).filter(x => x.pihak === 'bendahara' && x.berlaku !== false);
    lampiran = lembarChecklist(s.nomor, s.tanggal, daftar, await ambilPaket(s.paket_id) || {}, await rpc('nilai_dokumen', { p_paket: s.paket_id }), () => false, hanyaLampiran ? '' : 'halaman-baru');
  }
  if (s.jenis === 'surat_ppk_pp' && adaSpek) lampiran = lampiranSpesifikasi(s, ttd, KOP).replace(hanyaLampiran ? ' halaman-baru' : '\0', '');
  return { naskah, lampiran, utama: `<div class="surat${naskah || pengganti || adaSpek ? ' padat' : ''}">${KOP}${badan}
   <div class="sistem">Disetujui di sistem pada ${waktu(d.disetujui_di_sistem?.pada)} oleh ${esc(d.disetujui_di_sistem?.oleh)}.</div></div>` };
}
// Baris persetujuan disatukan dengan tanda tangan supaya tidak pernah terlempar sendirian ke halaman berikutnya
const satukanPenutup = () => document.querySelectorAll('#isi .sistem').forEach(baris => { const p = document.createElement('div'); p.className = 'penutup'; const t = baris.previousElementSibling; t.before(p); p.append(t, baris); });
async function cetakSurat(id) {
  const s = (await q(sb.from('surat').select('*').eq('id', id)))[0];
  if (!s) { $('#isi').innerHTML = judulHalaman('Surat') + '<p>Surat tidak ditemukan.</p>'; return; }
  document.title = (NAMA_SURAT[s.jenis] || 'Surat') + ' ' + (s.nomor || '') + ' · SAPI';
  if (s.sumber === 'luar') {
    $('#isi').innerHTML = `${judulHalaman(esc(NAMA_SURAT[s.jenis]) + ' ' + esc(s.nomor), [['', NAMA_SURAT[s.jenis]]])}
      <p>SAPI hanya memberi nomor untuk dokumen ini. Naskahnya diketik sendiri, tidak dibuatkan SAPI. Perihalnya: ${esc(s.perihal)}.</p>`;
    return;
  }
  const hanyaLampiran = !!new URLSearchParams(location.hash.split('?')[1] || '').get('lampiran');
  const { naskah, lampiran, utama } = await naskahSurat(s, { hanyaLampiran, checklist: true });
  $('#isi').innerHTML = `<div class="jangan-cetak">${judulHalaman(esc(NAMA_SURAT[s.jenis] || 'Surat') + ' ' + esc(s.nomor || ''), [['', NAMA_SURAT[s.jenis] || 'Surat']])}<p><button onclick="print()" class="besar">Cetak / simpan PDF</button> ${lampiran && !naskah ? (hanyaLampiran ? `<a class="tombol kedua" href="#/s/${s.id}">Lihat surat lengkap</a>` : `<a class="tombol kedua" href="#/s/${s.id}?lampiran=1">Cetak lampiran saja</a>`) : ''} <a class="tombol kedua" href="javascript:history.back()">Kembali</a></p></div>
   ${hanyaLampiran ? '' : utama}${lampiran}`;
  satukanPenutup();
}

// ---------- ambil nomor dokumen & buku nomor ----------
async function halamanNomor(paketId) {
  const isi = $('#isi');
  if (!bisaAmbilNomor()) { isi.innerHTML = judulHalaman('Ambil nomor dokumen', [['', 'Ambil nomor']]) + '<p>Halaman ini untuk Pengadministrasi, PP, dan PPK.</p>'; return; }
  isi.innerHTML = '<p>Memuat…</p>';
  const [paket, buku] = await Promise.all([
    q(sb.from('paket').select('id,nomor_paket,nama_paket,status,metode').in('status', STATUS_BOLEH_NOMOR).order('dibuat_pada', { ascending: false }).limit(200)),
    q(sb.from('surat').select('id,tahun,jenis,nomor_urut,akhiran,nomor,tanggal,status,alasan_batal,sumber,sumber_dana,perihal,paket_id,ttd_basah_pada,disetujui_oleh,pengambil:pegawai!surat_disetujui_oleh_fkey(nama),paket(nomor_paket,nama_paket)')
      .order('tahun', { ascending: false }).order('nomor_urut', { ascending: false }).order('akhiran').limit(300))]);
  const opsi = (arr, v) => arr.map(([a, b]) => `<option value="${esc(a)}" ${a === (v ?? '') ? 'selected' : ''}>${esc(b)}</option>`).join('');
  isi.innerHTML = `${judulHalaman('Ambil nomor dokumen', [['', 'Ambil nomor']])}${ambilNotis()}
   ${kotak('Ambil nomor', `<p class="kecil">Untuk dokumen yang naskahnya Anda ketik sendiri.</p><details class="jelas"><summary>Penjelasan</summary><div>Yang dibuatkan SAPI (Surat Pesanan, BAHP, BAST, BAPP) sudah bernomor otomatis, jadi tidak perlu ke sini. Tanggal selalu hari ini, jadi ambil nomor pada hari kejadiannya.</div></details>
    <div class="grid"><label>Untuk <span class="wajib">*</span><select id="n-paket">${opsi([['', '(pilih)'], ['APBD', 'Pengadaan APBD (di luar formulir BLUD)'], ...paket.map(p => [p.id, p.nomor_paket + ' · ' + p.nama_paket])], paket.some(p => p.id === paketId) ? paketId : '')}</select></label>
    <label>Jenis dokumen <span class="wajib">*</span><select id="n-jenis"></select></label>
    <label id="wadah-transaksi">Transaksi berita acara<select id="n-transaksi"></select></label>
    <label id="wadah-kode">Kode klasifikasi <span class="wajib">*</span><select id="n-kode">${opsi([['', '(pilih)'], ['PN.01.00', 'PN.01.00 · Rencana dan kebutuhan'], ['PN.01.01', 'PN.01.01 · Persiapan dan pemilihan'], ['PN.01.02', 'PN.01.02 · Kontrak dan serah terima']])}</select></label>
    <label class="penuh">Perihal <span class="wajib">*</span><input id="n-perihal" maxlength="300" placeholder="mis. Belanja ATK, CV Contoh"></label></div>
    <p class="kecil" id="ket-transaksi">Berita acara satu transaksi memakai satu nomor dasar: a = BAHP, b = BAST penyedia ke PPK, c = BAST PPK ke KPA, d = BAST KPA ke Pengurus Barang, e = BAPP.</p>
    <button id="n-ambil" class="besar">Ambil nomor</button>`, 'Pengadministrasi / PP / PPK')}
   ${kotak('Buku nomor', `<label>Cari<input id="n-cari" placeholder="nomor, perihal, paket, atau nama pengambil"></label><div id="n-buku"></div>`)}`;

  const JENIS_BLUD = ['ba_hasil_pl', 'lainnya'];      // pesanan dan berita acara paket BLUD terbit dari halaman paket
  const JENIS_APBD = ['nota_dinas_pptk', 'surat_kpa_ppk', 'surat_ppk_pp', 'surat_pesanan', 'bahp', 'bast', 'bast_kpa', 'bast_pengurus_barang', 'bapp', 'spk', 'surat_perjanjian', ...JENIS_BLUD];
  const untuk = () => $('#n-paket').value;
  const aturTransaksi = () => {
    const ba = !!HURUF_BA[$('#n-jenis').value];
    $('#wadah-transaksi').hidden = $('#ket-transaksi').hidden = !ba;
    $('#wadah-kode').hidden = $('#n-jenis').value !== 'lainnya';
    if (!ba) return;
    // Satu pilihan per nomor dasar pada paket (atau APBD) yang dipilih
    const dasar = new Map();
    buku.filter(s => s.akhiran && (untuk() === 'APBD' ? s.sumber_dana === 'APBD' : s.paket_id === untuk())).forEach(s => {
      const kunci = s.tahun + '/' + s.nomor_urut;
      if (!dasar.has(kunci)) dasar.set(kunci, { id: s.id, urut: s.nomor_urut, perihal: s.perihal, akhiran: [] });
      dasar.get(kunci).akhiran.push(s.akhiran + (s.status === 'batal' ? ' (batal)' : ''));
    });
    const daftar = [...dasar.values()].map(d => [d.id, `${d.urut} · ${d.perihal} · sudah ada: ${d.akhiran.join(', ')}`]);
    // Paket BLUD: bawaan melanjutkan transaksi terakhir. APBD: harus dipilih sendiri, karena transaksinya tidak terikat paket.
    $('#n-transaksi').innerHTML = opsi([...(untuk() === 'APBD' && daftar.length ? [['', '(pilih)']] : []), ...daftar, ['baru', 'Transaksi baru (nomor dasar baru)']], untuk() === 'APBD' && daftar.length ? '' : daftar.length ? daftar[0][0] : 'baru');
  };
  const isiPerihal = () => { const p = paket.find(x => x.id === untuk()); if (p && !$('#n-perihal').dataset.diubah) $('#n-perihal').value = p.nama_paket; };
  const aturJenis = () => {
    const lama = $('#n-jenis').value;
    const daftar = untuk() === 'APBD' ? JENIS_APBD : paket.find(p => p.id === untuk())?.metode === 'e_purchasing' ? ['lainnya'] : JENIS_BLUD;
    $('#n-jenis').innerHTML = opsi([['', '(pilih)'], ...daftar.map(j => [j, NAMA_SURAT[j] + (HURUF_BA[j] ? ` (akhiran ${HURUF_BA[j]})` : '')])], daftar.includes(lama) ? lama : '');
    isiPerihal(); aturTransaksi();
  };
  $('#n-perihal').oninput = () => { $('#n-perihal').dataset.diubah = '1'; };
  $('#n-paket').onchange = aturJenis; $('#n-jenis').onchange = aturTransaksi; aturJenis();

  $('#n-ambil').onclick = async () => {
    const jenis = $('#n-jenis').value, perihal = $('#n-perihal').value.trim(), tr = $('#n-transaksi').value;
    if (!untuk()) return pesan('Pilih paket atau APBD.', true);
    if (!jenis) return pesan('Pilih jenis dokumen.', true);
    if (HURUF_BA[jenis] && !tr) return pesan('Pilih transaksi yang ada atau transaksi baru.', true);
    if (jenis === 'lainnya' && !$('#n-kode').value) return pesan('Pilih kode klasifikasi.', true);
    if (!perihal) return pesan('Isi perihal.', true);
    if (!confirm(`Ambil nomor ${NAMA_SURAT[jenis]} bertanggal hari ini?\n\n${perihal}`)) return;
    $('#n-ambil').disabled = true;       // mencegah nomor terambil dua kali karena klik ganda
    try {
      const hasil = (await rpc('ambil_nomor_dokumen', { p_jenis: jenis, p_perihal: perihal, p_paket: untuk() === 'APBD' ? null : untuk(),
        p_transaksi: HURUF_BA[jenis] && tr !== 'baru' ? tr : null, p_transaksi_baru: !!HURUF_BA[jenis] && tr === 'baru',
        p_kode: jenis === 'lainnya' ? $('#n-kode').value : null }))[0];
      const dasar = HURUF_BA[jenis] ? hasil.nomor.match(/^\d+/)[0] : '';
      setNotis(`Nomor ${esc(NAMA_SURAT[jenis])}: <b class="nomor-besar">${esc(hasil.nomor)}</b> tanggal <b>${tgl(hasil.tanggal)}</b>.${dasar ? `<br><span class="kecil">Di generator BAST, isi "Nomor dasar berita acara" dengan <b>${dasar}</b>.</span>` : ''}`);
      halamanNomor(paketId);
    } catch (e) { $('#n-ambil').disabled = false; }
  };

  const gambarBuku = () => {
    const c = $('#n-cari').value.trim().toLowerCase();
    const baris = buku.filter(s => !c || [s.nomor, s.perihal, s.paket?.nomor_paket, s.paket?.nama_paket, s.pengambil?.nama, NAMA_SURAT[s.jenis]].join(' ').toLowerCase().includes(c));
    $('#n-buku').innerHTML = baris.length ? `<table class="tabel-kartu"><thead><tr><th>Nomor</th><th>Tanggal</th><th>Dokumen</th><th>Perihal</th><th>Diambil</th><th></th></tr></thead><tbody>${baris.map(s => {
      const bolehBatal = s.sumber === 'luar' && s.status !== 'batal' && !s.ttd_basah_pada && (punya('pengadministrasi') || punya('admin') || s.disetujui_oleh === S.saya.id);
      return `<tr><td data-label="Nomor"><b>${esc(s.nomor)}</b></td><td data-label="Tanggal">${tgl(s.tanggal)}</td><td data-label="Dokumen">${esc(NAMA_SURAT[s.jenis])}<br><span class="kecil">${esc(s.sumber_dana)}${s.paket ? ` · <a href="#/p/${s.paket_id}">${esc(s.paket.nomor_paket)}</a>` : ''}</span></td>
        <td data-label="Perihal">${esc(s.perihal || s.paket?.nama_paket)}${s.status === 'batal' ? `<br><span class="label merah">batal</span> <span class="kecil">${esc(s.alasan_batal)}</span>` : ''}</td>
        <td data-label="Diambil">${s.sumber === 'sistem' ? 'otomatis' : esc(s.pengambil?.nama)}</td><td>${bolehBatal ? `<button class="kedua kecil-tombol" data-batal="${s.id}" data-nomor="${esc(s.nomor)}">Batalkan</button>` : ''}</td></tr>`; }).join('')}</tbody></table>
      ${buku.length === 300 ? '<p class="kecil">Menampilkan 300 nomor terbaru.</p>' : ''}` : '<p class="kecil">Tidak ada nomor yang cocok.</p>';
    $('#n-buku').querySelectorAll('[data-batal]').forEach(b => b.onclick = async () => {
      const alasan = prompt(`Alasan membatalkan nomor ${b.dataset.nomor}? Nomor tetap tercatat dan tidak dipakai lagi.`);
      if (alasan === null) return;
      if (!alasan.trim()) return pesan('Alasan wajib diisi.', true);
      await rpc('batalkan_nomor_dokumen', { p_surat: b.dataset.batal, p_alasan: alasan });
      setNotis(`Nomor ${esc(b.dataset.nomor)} dibatalkan.`, 'kuning'); halamanNomor(paketId);
    });
  };
  $('#n-cari').oninput = gambarBuku; gambarBuku();
}

// ---------- tanda tangan basah ----------
async function halamanTtd() {
  const data = await q(sb.from('surat_ttd_tertunda').select('*').order('batas_ttd_basah'));
  const bisa = bisaCatatTtd();
  $('#isi').innerHTML = `${judulHalaman('Tanda tangan basah', [['', 'Tanda tangan basah']])}
   <p class="kecil">Surat yang sudah disetujui di sistem tetapi kertasnya belum ditandatangani.</p><details class="jelas"><summary>Penjelasan</summary><div>Target 5 hari kerja hanya pengingat dan tidak menghentikan proses. Namun, BAST atau serah terima baru bisa dicatat setelah Nota Dinas, Surat KPA, Surat PPK, dan surat pesanan atau kontraknya bertanda tangan.
   ${bisa ? 'Setelah kertas kembali bertanda tangan, isi tanggalnya lalu tekan <b>Catat</b>. Tombol yang sama ada di tabel Surat pada halaman formulir dan paket.' : 'Pencatatan dilakukan Pengadministrasi; halaman ini untuk memantau.'}</div></details>
   ${kotak(`Belum ditandatangani (${data.length})`, data.length ? `<div class="tabel-gulir"><table><tr><th>Nomor</th><th>Jenis</th><th>Tanggal</th><th>Target</th>${bisa ? '<th>Tanggal TTD</th>' : ''}</tr>${data.map(s => `<tr><td>${s.sumber === 'luar' ? esc(s.nomor) : `<a href="#/s/${s.id}">${esc(s.nomor)}</a>`}</td><td>${esc(NAMA_SURAT[s.jenis])}</td><td>${tgl(s.tanggal)}</td>
   <td>${s.terlambat ? '<span class="label kuning">lewat target</span> ' : ''}${tgl(s.batas_ttd_basah)}</td>${bisa ? `<td>${isianTtd(s)}</td>` : ''}</tr>`).join('')}</table></div>` : '<p class="kecil">Tidak ada. Semua surat sudah ditandatangani.</p>')}`;
  pasangCatatTtd(halamanTtd);
}

// ---------- admin: pegawai & peran (v8: pegawai baru, pilihan dari daftar, jejak perubahan) ----------
const DAFTAR_PERAN = Object.keys(NAMA_PERAN);
async function hitungPendaftaran() {
  const { count } = await sb.from('pendaftaran_akun').select('id', { count: 'exact', head: true }).eq('status', 'menunggu');
  S.jumlahDaftar = count || 0;
}
// Nama tanpa gelar, untuk mengusulkan pasangan di daftar pegawai (usulan saja; admin yang memutuskan).
const namaDasar = t => { let s = String(t || '').toLowerCase().split(',')[0].replace(/[.'`]/g, ' ').replace(/\s+/g, ' ').trim(), lama; do { lama = s; s = s.replace(/^(ns|bdn|apt|drg|dr|rd|rr|hj|h) /, ''); } while (s !== lama); return s; };
function usulPegawai(nama, pegawai) {
  const n = namaDasar(nama), kata = n.split(' '), urut = d => d.sort((a, b) => !!b.email - !!a.email);
  const persis = urut(pegawai.filter(p => p.aktif && namaDasar(p.nama) === n));
  if (persis.length) return { id: persis[0].id, persis: true };
  if (kata.length < 2) return null;
  const mirip = urut(pegawai.filter(p => { const k = namaDasar(p.nama).split(' '); return p.aktif && k.length > 1 && (kata.every(x => k.includes(x)) || k.every(x => kata.includes(x))); }));
  return mirip.length ? { id: mirip[0].id, persis: false } : null;
}
function kotakPendaftaran(daftar, pegawai, unit) {
  if (!daftar.length) return '';
  const opsi = id => pegawai.filter(p => p.aktif).map(p => `<option value="${p.id}" ${p.id === id ? 'selected' : ''}>${esc(p.nama)}${p.email ? ' · ' + esc(p.email) : ''}</option>`).join('');
  return `<div class="kartu sorot" id="kotak-daftar"><h2>Pendaftaran menunggu persetujuan (${daftar.length})</h2>
    <p class="kecil">Pastikan orangnya benar pegawai dan Gmail-nya benar miliknya.</p><details class="jelas"><summary>Penjelasan</summary><div>Siapa pun yang punya tautan web bisa mengisi nama orang lain. Persetujuan hanya memberi peran Pemohon.</div></details>
    <div class="tabel-gulir"><table><tr><th>Nama yang diisi</th><th>Gmail</th><th>Unit</th><th>Pasangkan dengan</th><th></th></tr>
    ${daftar.map(d => { const u = usulPegawai(d.nama, pegawai); return `<tr data-d="${d.id}"><td>${esc(d.nama)}<br><span class="kecil">${waktu(d.dibuat_pada)}</span></td><td>${esc(d.email)}</td><td>${esc(unit.find(x => x.id === d.unit_id)?.nama || '')}</td>
      <td><select class="d-pasang"><option value="">(pilih)</option><option value="baru">+ Pegawai baru: ${esc(d.nama)}</option>${opsi(u?.id)}</select>
        <br><span class="kecil">${u ? (u.persis ? 'Nama sama ditemukan.' : 'Hanya mirip, mohon diperiksa.') : 'Nama tidak ditemukan. Pilih dari daftar atau buat pegawai baru.'}</span></td>
      <td><button class="d-setuju">Setujui</button> <button class="d-tolak kedua">Tolak</button></td></tr>`; }).join('')}</table></div></div>`;
}
function pasangPendaftaran(daftar, pegawai, aktif) {
  document.querySelectorAll('#kotak-daftar tr[data-d]').forEach(tr => {
    const d = daftar.find(x => x.id === tr.dataset.d), sel = tr.querySelector('.d-pasang');
    const selesai = async t => { setNotis(t); await hitungPendaftaran(); gambarMenu(); halamanAdmin(); };
    tr.querySelector('.d-setuju').onclick = async () => {
      if (!sel.value) return pesan('Pilih nama pegawainya, atau "+ Pegawai baru".', true);
      const p = pegawai.find(x => x.id === sel.value);
      const ganti = !!(p && p.email && p.email !== d.email);
      const lain = p ? [...new Set(aktif.filter(r => r.pegawai_id === p.id && r.peran !== 'pemohon').map(r => NAMA_PERAN[r.peran] || r.peran))] : [];
      if (ganti && lain.length) return pesan(`${p.nama} memegang peran ${lain.join(', ')}. Ganti Gmail-nya langsung di tabel bawah setelah memastikan orangnya.`, true);
      if (ganti && !confirm(`${p.nama} sudah punya Gmail ${p.email}.\nGanti menjadi ${d.email}? Gmail lama tidak bisa dipakai masuk lagi.`)) return;
      if (!ganti && lain.length && !confirm(`PERHATIAN: ${p.nama} memegang peran ${lain.join(', ')}.\n${d.email} akan langsung mendapat wewenang itu. Sudah dipastikan orangnya?`)) return;
      tr.querySelector('.d-setuju').disabled = true;
      try { const nama = await rpc('setujui_pendaftaran', { p_id: d.id, p_pegawai: p ? p.id : null, p_ganti: ganti }); await selesai(`Pendaftaran <b>${esc(nama)}</b> (${esc(d.email)}) disetujui sebagai Pemohon.`); }
      catch (e) { tr.querySelector('.d-setuju').disabled = false; }
    };
    tr.querySelector('.d-tolak').onclick = async () => {
      const c = prompt('Alasan penolakan (dibaca pendaftar):', 'Nama atau unit tidak sesuai data pegawai.');
      if (c == null) return; if (!c.trim()) return pesan('Alasan wajib diisi.', true);
      await rpc('tolak_pendaftaran', { p_id: d.id, p_catatan: c }); await selesai(`Pendaftaran ${esc(d.nama)} ditolak.`);
    };
  });
}
async function halamanAdmin() {
  if (!punya('admin')) { $('#isi').innerHTML = judulHalaman('Pegawai & peran', [['', 'Pegawai & peran']]) + '<p>Hanya admin.</p>'; return; }
  const [pegawai, unit, peran, daftar] = await Promise.all([
    q(sb.from('pegawai').select('*').order('nama')), q(sb.from('unit').select('id,nama,klaster,keterangan').eq('aktif', true).order('nama')), q(sb.from('peran_pegawai').select('*').order('peran')), q(sb.from('pendaftaran_akun').select('*').eq('status', 'menunggu').order('dibuat_pada'))]);
  const hariIni = new Date().toISOString().slice(0, 10);
  const aktif = peran.filter(r => !r.selesai || r.selesai >= hariIni);
  const namaPeg = id => pegawai.find(p => p.id === id)?.nama || '';
  const opsiUnit = v => `<option value="">-</option>` + unit.map(u => `<option value="${u.id}" ${u.id === v ? 'selected' : ''}>${esc(u.nama)}</option>`).join('');
  const grupUnit = [1, 2, 3, 4, 5].map(k => [NAMA_KLASTER[k], unit.filter(u => u.klaster === k)]).concat([['Pustu', unit.filter(u => u.klaster == null)]]).filter(([, d]) => d.length);
  const opsiLingkupUnit = `<option value="">(pilih)</option>` + [1, 2, 3, 4, 5].filter(k => unit.some(u => u.klaster === k)).map(k => `<option value="k${k}">Semua unit ${esc(NAMA_KLASTER[k])}</option>`).join('')
    + grupUnit.map(([g, d]) => `<optgroup label="${esc(g)}">${d.map(u => `<option value="${u.id}">${esc(u.nama)}</option>`).join('')}</optgroup>`).join('');
  const chip = r => {
    const lingkup = r.lingkup_gudang ? ': ' + (NAMA_GUDANG[r.lingkup_gudang] || r.lingkup_gudang) : r.lingkup_unit_id ? ': ' + (unit.find(u => u.id === r.lingkup_unit_id)?.nama || '') : '';
    const jejak = `Mulai ${tgl(r.mulai)}${r.dibuat_oleh ? ', ditambahkan oleh ' + namaPeg(r.dibuat_oleh) : ''}${r.keterangan ? ' · ' + r.keterangan : ''}`;
    return `<span class="label" title="${esc(jejak)}">${esc(NAMA_PERAN[r.peran] || r.peran)}${esc(lingkup)} <a href="#" data-hapus="${r.id}" title="akhiri peran">×</a></span>`;
  };
  $('#isi').innerHTML = `${judulHalaman('Pegawai & peran', [['', 'Pegawai & peran']])}${ambilNotis()}${kotakPendaftaran(daftar, pegawai, unit)}
   <details class="kartu lipat" id="kotak-baru"><summary><b>+ Pegawai baru</b> <span class="kecil">(untuk orang yang belum ada di daftar, mis. tenaga kontrak)</span></summary>
     <div class="grid"><label>Nama lengkap dan gelar <span class="wajib">*</span><input id="b-nama"></label><label>NIP/NRK (boleh kosong)<input id="b-nip"></label>
     <label>Gmail <span class="wajib">*</span><input id="b-email" type="email" placeholder="nama@gmail.com"></label><label>Unit<select id="b-unit">${opsiUnit('')}</select></label>
     <label>Jabatan<input id="b-jab"></label></div>
     <button id="b-simpan">Tambah pegawai</button> <span class="kecil">Setelah ditambahkan, beri peran pada baris namanya di tabel bawah (minimal Pemohon agar bisa mengajukan formulir).</span></details>
   <input id="saring" placeholder="Cari nama atau Gmail…">
   <details class="jelas"><summary>Tentang label peran</summary><div>Arahkan kursor ke label peran untuk melihat siapa yang menambahkannya dan kapan. Peran yang diakhiri tetap tersimpan sebagai riwayat.</div></details>
   <div class="tabel-gulir"><table id="tp"><tr><th>Nama</th><th>NIP/NRK</th><th>Gmail</th><th>Unit</th><th>Jabatan</th><th>Peran</th><th></th></tr>
   ${pegawai.map(p => `<tr data-p="${p.id}" data-cari="${esc((p.nama + ' ' + (p.email || '')).toLowerCase())}"><td>${esc(p.nama)}</td><td>${esc(p.nip)}</td>
     <td><input class="em" value="${esc(p.email)}" style="min-width:180px"></td><td><select class="un">${opsiUnit(p.unit_id)}</select></td><td><input class="jb" value="${esc(p.jabatan)}"></td>
     <td>${aktif.filter(r => r.pegawai_id === p.id).map(chip).join(' ')}
       <div class="tambah-peran"><select class="pr"><option value="">+ peran</option>${DAFTAR_PERAN.map(r => `<option value="${r}">${esc(NAMA_PERAN[r])}</option>`).join('')}</select>
       <select class="pr-gudang" hidden><option value="">(pilih gudang)</option>${Object.entries(NAMA_GUDANG).map(([k, t]) => `<option value="${k}">${esc(t)}</option>`).join('')}</select>
       <select class="pr-unit" hidden>${opsiLingkupUnit}</select>
       <input class="pr-ket" placeholder="keterangan, mis. Plt. selama cuti" hidden>
       <button class="pr-ok kecil-tombol" hidden>Tambah</button></div></td>
     <td><button class="simpan">Simpan</button></td></tr>`).join('')}</table></div>`;
  pasangPendaftaran(daftar, pegawai, aktif);
  $('#saring').oninput = e => { const k = e.target.value.toLowerCase(); $('#tp').querySelectorAll('tr[data-p]').forEach(tr => tr.hidden = !tr.dataset.cari.includes(k)); };
  $('#b-simpan').onclick = async () => {
    const nama = $('#b-nama').value.trim(), email = $('#b-email').value.trim().toLowerCase();
    if (!nama || !email) return pesan('Nama dan Gmail wajib diisi.', true);
    if (pegawai.some(p => (p.email || '').toLowerCase() === email)) return pesan('Gmail ini sudah dipakai pegawai lain.', true);
    await q(sb.from('pegawai').insert({ nama, nip: $('#b-nip').value.trim() || null, email, unit_id: $('#b-unit').value || null, jabatan: $('#b-jab').value.trim() || null, aktif: true }));
    setNotis(`Pegawai <b>${esc(nama)}</b> ditambahkan. Sekarang beri perannya di tabel.`); halamanAdmin();
  };
  $('#tp').querySelectorAll('tr[data-p]').forEach(tr => {
    tr.querySelector('.simpan').onclick = async () => {
      await q(sb.from('pegawai').update({ email: tr.querySelector('.em').value.trim().toLowerCase() || null, unit_id: tr.querySelector('.un').value || null, jabatan: tr.querySelector('.jb').value.trim() || null }).eq('id', tr.dataset.p));
      pesan('Tersimpan.');
    };
    const pr = tr.querySelector('.pr'), gd = tr.querySelector('.pr-gudang'), un = tr.querySelector('.pr-unit'), ket = tr.querySelector('.pr-ket'), ok = tr.querySelector('.pr-ok');
    pr.onchange = () => { const r = pr.value; gd.hidden = r !== 'pj_gudang'; un.hidden = r !== 'atasan_unit'; ket.hidden = ok.hidden = !r; };
    ok.onclick = async () => {
      const r = pr.value; if (!r) return;
      const dasar = { pegawai_id: tr.dataset.p, peran: r, keterangan: ket.value.trim() || null };
      let data = [dasar];
      if (r === 'pj_gudang') { if (!gd.value) return pesan('Pilih gudangnya.', true); dasar.lingkup_gudang = gd.value; }
      if (r === 'atasan_unit') {
        if (!un.value) return pesan('Pilih klaster atau unitnya.', true);
        const ids = un.value.startsWith('k') ? unit.filter(u => u.klaster === +un.value.slice(1)).map(u => u.id) : [un.value];
        data = ids.map(id => ({ ...dasar, lingkup_unit_id: id }));
      }
      await q(sb.from('peran_pegawai').insert(data)); setNotis(`Peran ${esc(NAMA_PERAN[r])} ditambahkan${data.length > 1 ? ` untuk ${data.length} unit` : ''}.`); halamanAdmin();
    };
  });
  $('#tp').querySelectorAll('[data-hapus]').forEach(a => a.onclick = async e => {
    e.preventDefault(); if (!confirm('Akhiri peran ini per hari ini? (riwayat tetap tersimpan)')) return;
    const kemarin = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    await q(sb.from('peran_pegawai').update({ selesai: kemarin }).eq('id', a.dataset.hapus)); halamanAdmin();
  });
}

mulai();
