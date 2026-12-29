/* SAPI (Sistem Administrasi Pengadaan Internal) - halaman web (versi 17, 29 Des 2026: nama SAPI; v16: pendaftaran Gmail pegawai; pesanan sampai BAPP di pesanan.js).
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
  disetujui: 'Disetujui Kapus', dikembalikan: 'Dikembalikan', batal: 'Batal', ditahan: 'Ditahan Perencana (menunggu anggaran)',
  cek_katalog: 'Cek katalog', persiapan: 'Persiapan PPK', dikirim_ke_pp: 'Dikirim ke PP',
  dikembalikan_ke_ppk: 'Dikembalikan ke PPK', pemilihan: 'Pemilihan penyedia', kontrak: 'Kontrak',
  diterima: 'Diterima', selesai: 'Selesai', digabung: 'Digabung'
};
const NAMA_TINDAKAN = { ajukan: 'Diajukan', paraf: 'Diparaf', dilewati: 'Dilewati', kembalikan: 'Dikembalikan', setuju: 'Disetujui',
  cek_katalog: 'Cek katalog', penilaian_ppk: 'Penilaian PPK', kirim_ke_pp: 'Dikirim ke PP', reviu_sesuai: 'Reviu PP: sesuai',
  reviu_kembalikan: 'Reviu PP: dikembalikan', pecah_paket: 'Paket dipecah', batal: 'Dibatalkan',
  tahan: 'Ditahan (menunggu anggaran)', lanjutkan: 'Dilanjutkan Perencana',
  buat_pesanan: 'Pesanan dibuat', batal_dokumen: 'Dokumen dibatalkan', permohonan_serah_terima: 'Permohonan serah terima dari penyedia', periksa: 'Barang diperiksa',
  bahp: 'Hasil pemeriksaan ditetapkan', bast: 'BAST', bapp: 'BAPP', bast_pengurus_barang: 'BAST ke Pengurus Barang', terima_sederhana: 'Serah terima dicatat',
  penilaian_kinerja: 'Kinerja penyedia dinilai', tutup_sisa: 'Sisa barang ditutup', gabung: 'Digabung', batal_gabung: 'Penggabungan dibatalkan', susulkan: 'Permintaan susulan',
  minta_bantuan_pp: 'PPK minta bantuan PP', usulan_pp: 'Usulan PP dikirim ke PPK', pakai_usulan_pp: 'PPK memakai usulan PP' };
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
const PERAN_TUGAS_PAKET = { 'Reviu PP': ['pp'], 'Cek katalog INAPROC': ['pp', 'tenaga_pendukung_pp', 'ppk'], 'Penilaian & persiapan PPK': ['ppk'],
  'Buat Surat Pesanan': ['pp'], 'Catat pesanan/kontrak': ['ppk'], 'Catat permohonan serah terima': ['pengadministrasi'], 'Periksa barang': ['pemeriksa'],
  'Tetapkan hasil pemeriksaan': ['ppk'], 'Terbitkan BAST': ['ppk'], 'Catat serah terima': ['ppk'], 'Terbitkan BAPP': ['ppk'], 'Isi penilaian kinerja': ['ppk'],
  'Terbitkan BAST ke Pengurus Barang': ['pengurus_barang', 'pengadministrasi'] };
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
    <div class="kemajuan"><span style="width:${Math.round((batal ? 0 : kini) / (langkah.length - 1) * 100)}%"></span></div></div>`;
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
  const peta = { '': beranda, baru: formulirBaru, f: detailFormulir, p: detailPaket, s: cetakSurat, ttd: halamanTtd, nomor: halamanNomor, gabung: halamanGabung, penyedia: halamanPenyedia, contoh: cetakContohPermohonan, nilai: cetakPenilaian, bagi: cetakPembagian, admin: halamanAdmin };
  window.onbeforeunload = null; $('#isi').oninput = null; $('#isi').onchange = null;
  document.body.classList.remove('menu-buka');
  const kini = '#/' + (hal || '');
  document.querySelectorAll('#menu a').forEach(a => a.classList.toggle('aktif', a.dataset.hal === kini || (kini === '#/' && a.dataset.hal === '#/')));
  window.scrollTo(0, 0);
  (peta[hal] || beranda)(idMentah).catch(e => console.error(e));
}

// ---------- beranda ----------
async function beranda() {
  const isi = $('#isi'); isi.innerHTML = '<p>Memuat…</p>';
  const [antreanMentah, antreanPaketMentah, milik] = await Promise.all([
    rpc('antrean_formulir_saya'), rpc('antrean_paket_saya'),
    q(sb.from('formulir').select('id,nomor,status,keperluan,tanggal,dibuat_pada,diperbarui_pada,unit(nama)').eq('pemohon_id', S.saya.id).order('dibuat_pada', { ascending: false }).limit(50))]);
  // Saring tugas sesuai peran yang sedang dipakai ("Coba sebagai")
  const antrean = antreanMentah.filter(r => r.status === 'ditahan' ? punya('perencana') : punya(PERAN_STATUS[r.status]));
  const antreanPaket = antreanPaketMentah.filter(p => (PERAN_TUGAS_PAKET[p.tugas] || []).some(punya));
  let paket = [];
  if (punya('ppk') || punya('pp') || punya('tenaga_pendukung_pp') || punya('pptk') || punya('kapus') || punya('pemeriksa') || punya('pengurus_barang') || punya('pengadministrasi'))
    paket = await q(sb.from('paket').select('id,nomor_paket,nama_paket,status,nilai_perkiraan').not('status', 'in', '(selesai,batal,digabung)').order('dibuat_pada', { ascending: false }).limit(50));
  let semua = [];
  if (pejabat()) semua = await q(sb.from('formulir').select('id,nomor,status,keperluan,tanggal,unit(nama),pemohon:pegawai!formulir_pemohon_id_fkey(nama)').neq('status', 'draf').order('diperbarui_pada', { ascending: false }).limit(30));
  const belumAjukan = milik.filter(r => ['draf', 'dikembalikan'].includes(r.status));
  const jumlahTugas = antrean.length + antreanPaket.length;
  const barisF = (r, pem) => `<tr><td data-label="Nomor"><a href="#/f/${r.id}">${esc(r.nomor || '(draf)')}</a></td><td data-label="Unit">${esc(r.unit?.nama)}</td>${pem ? `<td data-label="Pemohon">${esc(r.pemohon?.nama)}</td>` : ''}<td data-label="Keperluan">${esc(r.keperluan)}</td><td data-label="Status">${label(r.status)}</td></tr>`;
  isi.innerHTML = `${judulHalaman('Beranda')}${ambilNotis()}
    <p class="kecil">Selamat datang, <b>${esc(S.saya.nama)}</b> · ${esc(S.saya.unit?.nama || 'Unit belum diisi')}${S.sebagai ? ` · sedang mencoba sebagai <b>${esc(NAMA_PERAN[S.sebagai])}</b>` : ''}</p>
    ${belumAjukan.length ? `<section class="kartu peringatan"><div class="kartu-judul"><h3>Draf belum diajukan (${belumAjukan.length})</h3></div>
      <p class="kecil">Formulir di bawah ini <b>belum masuk</b> ke alur paraf. Buka, periksa, lalu tekan <b>Ajukan</b>.</p>
      <ul class="daftar-draf">${belumAjukan.map(r => `<li><a href="#/f/${r.id}">${esc(r.nomor || 'Draf tanpa nomor')}</a> · ${esc(r.keperluan || '(keperluan belum diisi)')} ${label(r.status)} <a class="tombol kecil-tombol" href="#/f/${r.id}">Buka & ajukan</a></li>`).join('')}</ul></section>` : ''}
    <section class="kartu sorot"><div class="kartu-judul"><h3>Menunggu tindakan saya</h3><span class="angka-besar">${jumlahTugas}</span></div>
    ${jumlahTugas ? `<table class="tabel-kartu"><thead><tr><th>Nomor</th><th>Uraian</th><th>Yang perlu dilakukan</th></tr></thead><tbody>
      ${antrean.map(r => `<tr><td data-label="Nomor"><a href="#/f/${r.id}">${esc(r.nomor)}</a></td><td data-label="Uraian">${esc(r.keperluan)}</td><td data-label="Tindakan"><span class="label kuning">${r.status === 'ditahan' ? 'Ditahan: lanjutkan bila anggaran tersedia' : 'Paraf sebagai ' + esc(NAMA_PERAN[PERAN_STATUS[r.status]] || '')}</span></td></tr>`).join('')}
      ${antreanPaket.map(p => `<tr><td data-label="Nomor"><a href="#/p/${p.id}">${esc(p.nomor_paket)}</a></td><td data-label="Uraian">${esc(p.nama_paket)} · ${rp(p.nilai_perkiraan)}</td><td data-label="Tindakan"><span class="label kuning">${esc(p.tugas)}</span></td></tr>`).join('')}
      </tbody></table>` : '<p class="kecil">Tidak ada. Semua beres.</p>'}</section>
    <section class="kartu"><div class="kartu-judul"><h3>Formulir saya</h3><a class="tombol" href="#/baru">+ Formulir baru</a></div>
    ${milik.length ? `<table class="tabel-kartu"><thead><tr><th>Nomor</th><th>Unit</th><th>Keperluan</th><th>Status</th></tr></thead><tbody>${milik.map(r => barisF(r)).join('')}</tbody></table>` : '<p class="kecil">Belum ada formulir.</p>'}</section>
    ${paket.length ? `<section class="kartu"><div class="kartu-judul"><h3>Paket pengadaan berjalan</h3></div><table class="tabel-kartu"><thead><tr><th>Nomor paket</th><th>Nama</th><th class="angka">Nilai</th><th>Status</th></tr></thead><tbody>${paket.map(p => `<tr><td data-label="Nomor"><a href="#/p/${p.id}">${esc(p.nomor_paket)}</a></td><td data-label="Nama">${esc(p.nama_paket)}</td><td class="angka" data-label="Nilai">${rp(p.nilai_perkiraan)}</td><td data-label="Status">${label(p.status)}</td></tr>`).join('')}</tbody></table></section>` : ''}
    ${semua.length ? `<section class="kartu"><div class="kartu-judul"><h3>Formulir terbaru (semua unit)</h3></div><table class="tabel-kartu"><thead><tr><th>Nomor</th><th>Unit</th><th>Pemohon</th><th>Keperluan</th><th>Status</th></tr></thead><tbody>${semua.map(r => barisF(r, true)).join('')}</tbody></table></section>` : ''}`;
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
   </div></section>
   <section class="kartu"><div class="kartu-judul"><h3>2. Daftar barang/jasa</h3></div>
   <p class="kecil">Ketik minimal 2 huruf untuk mencari di daftar barang gudang. Bila dipilih dari daftar, satuan, harga gudang, stok, dan gudang tujuan terisi otomatis (harga tetap boleh diubah). Bila tidak ada, ketik nama barang baru dan pilih gudang tujuan sendiri. Harga yang diisi adalah harga <b>sudah termasuk pajak</b>. Untuk barang modal/aset (mis. AC, meja, alat kesehatan), centang "Usulan barang modal/aset"; keputusan akhir ada di Pengurus Barang.</p>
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
      <label>Harga satuan (Rp, sudah termasuk pajak) <span class="wajib">*</span><input class="harga" type="number" min="0" step="any" value="${esc(it.harga_satuan)}"><span class="kecil sumber-harga"></span></label>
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
      kegiatan: $('#kegiatan').value, keperluan: $('#keperluan').value },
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
      const kurang = [!(b.jumlah > 0) && 'jumlah', !(b.satuan || (m && m.satuan)) && 'satuan', !(b.harga > 0 || (m && m.harga_satuan > 0)) && 'harga'].filter(Boolean);
      if (kurang.length) catatan = (catatan ? catatan + ' ' : '') + 'Lengkapi: ' + kurang.join(', ') + '.';
      if (catatan) { kuning++; d.classList.add('tanda-kuning'); d.insertAdjacentHTML('beforeend', `<div class="catatan-kuning">${esc(catatan)}</div>`);
        d.querySelector('.nama').addEventListener('input', () => { d.classList.remove('tanda-kuning'); d.querySelector('.catatan-kuning')?.remove(); }, { once: true }); }
    }
    hitung(); tandai();
    pesan(`${baris.length} barang dari Excel ditambahkan.` + (kuning ? ` ${kuning} baris berwarna kuning perlu dicek.` : ' Semua cocok dengan daftar gudang.'));
  };
  const simpan = async (lanjutAjukan) => {
    const { kepala, baris: semuaBaris } = kumpulkan();
    const baris = semuaBaris.filter(b => b.nama).map(({ gudang_barang, ...b }) => b);
    if (!kepala.unit_id) return pesan('Pilih unit/ruangan dulu.', true);
    if (!kepala.keperluan.trim()) return pesan('Isi keperluan (uraian singkat) dulu.', true);
    if (!baris.length) return pesan('Isi minimal satu barang/jasa.', true);
    const kurang = baris.find(b => !(b.jumlah_diminta > 0) || !b.satuan || !(b.harga_satuan > 0));
    if (kurang) return pesan(`Barang "${kurang.nama}": jumlah, satuan, dan harga satuan wajib diisi.`, true);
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
  menunggu_atasan_unit: 'Atasan unit/PJ Klaster', menunggu_pptk: 'PPTK', menunggu_ka_tu: 'Ka TU', menunggu_kapus: 'Kapus', disetujui: 'Selesai' };
function jejakFormulir(f, log) {
  const urut = ['draf', 'menunggu_pj_gudang', ...(f.perlu_pengurus_barang ? ['menunggu_pengurus_barang'] : []), 'menunggu_perencana',
    'menunggu_atasan_unit', 'menunggu_pptk', 'menunggu_ka_tu', 'menunggu_kapus', 'disetujui'];
  const kini = f.status === 'dikembalikan' ? 0 : f.status === 'ditahan' ? urut.indexOf('menunggu_perencana') : urut.indexOf(f.status);
  const terakhir = {}; log.filter(l => l.versi === f.versi).forEach(l => terakhir[l.langkah] = l);
  const tglPendek = d => d ? new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' }) : '';
  const langkah = urut.map((s, i) => {
    const l = terakhir[s];
    let ket = '';
    if (s === 'disetujui') ket = f.status === 'disetujui' ? 'disetujui' : '';
    else if (i < kini && l) ket = l.tindakan === 'dilewati' ? 'dilewati' : (s === 'draf' ? 'diajukan ' : 'sudah paraf ') + tglPendek(l.waktu);
    else if (i === kini && f.status === 'ditahan') ket = 'ditahan, menunggu anggaran';
    else if (i === kini) ket = s === 'draf' ? (f.status === 'dikembalikan' ? 'dikembalikan, perlu diajukan ulang' : 'belum diajukan') : 'menunggu paraf';
    return { nm: NAMA_LANGKAH[s], ket, siapa: l?.pegawai?.nama };
  });
  return { html: jejakHtml(langkah, kini, f.status === 'batal'), kini: urut[kini] };
}

// ---------- detail formulir & tombol alur ----------
async function detailFormulir(id) {
  const isi = $('#isi'); isi.innerHTML = '<p>Memuat…</p>';
  const f = (await q(sb.from('formulir').select('*, unit(nama), pemohon:pegawai!formulir_pemohon_id_fkey(nama,nip)').eq('id', id)))[0];
  if (!f) { isi.innerHTML = judulHalaman('Formulir') + '<p>Formulir tidak ditemukan atau Anda tidak berhak melihatnya.</p>'; return; }
  const ubah = new URLSearchParams(location.hash.split('?')[1] || '').get('ubah');
  if (ubah && f.pemohon_id === S.saya.id && ['draf', 'dikembalikan'].includes(f.status)) return editorFormulir(f);
  const [item, log, paket, surat, antrean] = await Promise.all([
    q(sb.from('formulir_item').select('*, mata_anggaran(kode,pekerjaan,no_rba)').eq('formulir_id', id).order('urut')),
    q(sb.from('paraf_log').select('*, pegawai(nama)').eq('formulir_id', id).is('paket_id', null).order('id')),
    q(sb.from('paket').select('id,nomor_paket,nama_paket,status,nilai_perkiraan').eq('formulir_id', id).order('nomor_paket')),
    q(sb.from('surat').select('id,jenis,nomor,tanggal,status,sumber,ttd_basah_pada,batas_ttd_basah').eq('formulir_id', id).order('nomor_urut')),
    rpc('antrean_formulir_saya')]);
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
  else if (f.status === 'disetujui') kalimat = 'Formulir ini sudah <b>disetujui Kepala Puskesmas</b>.';
  else if (f.status === 'batal') kalimat = 'Formulir ini <b>dibatalkan</b>.';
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
      <td class="angka" data-label="Jumlah">${jumlahTeks(i)}</td><td class="angka" data-label="Harga satuan">${rp(i.harga_satuan)}</td>
      <td class="angka" data-label="Jumlah (Rp)">${rp((i.jumlah_disetujui ?? i.jumlah_diminta) * i.harga_satuan)}</td></tr>`;
  }).join('');
  const namaKlaster = f.klaster ? NAMA_KLASTER[f.klaster] : (f.program || '').startsWith('Pustu') ? 'Pustu' : '-';
  isi.innerHTML = `${judulHalaman('Formulir ' + esc(f.nomor || '(draf)'), [['', 'Formulir ' + (f.nomor || '(draf)')]], label(f.status))}
   ${ambilNotis()}
   <section class="kartu pita"><p class="kalimat-status">${kalimat}</p>${jj.html}${ajakan}</section>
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
   ${paket.length ? kotak('Paket pengadaan', `<p class="kecil">Barang dengan mata anggaran yang sama digabung menjadi satu paket. Klik nomor paket untuk tahap berikutnya.</p><table class="tabel-kartu"><thead><tr><th>Nomor</th><th>Nama paket</th><th class="angka">Nilai</th><th>Status</th></tr></thead><tbody>${paket.map(p => `<tr><td data-label="Nomor"><a href="#/p/${p.id}">${esc(p.nomor_paket)}</a></td><td data-label="Nama">${esc(p.nama_paket)}</td><td class="angka" data-label="Nilai">${rp(p.nilai_perkiraan)}</td><td data-label="Status">${label(p.status)}</td></tr>`).join('')}</tbody></table>`) : ''}
   ${surat.length ? kotak('Surat', tabelSurat(surat)) : ''}
   <div id="aksi"></div>
   <details class="kartu lipat"><summary><b>Riwayat</b> <span class="kecil">(${log.length} catatan)</span></summary>${log.length ? riwayat(log) : '<p class="kecil">Belum ada.</p>'}</details>`;
  if ($('#ke-aksi')) $('#ke-aksi').onclick = () => $('#aksi').scrollIntoView({ behavior: 'smooth' });
  const aksi = $('#aksi'); const ulang = () => detailFormulir(id);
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
    aksi.innerHTML = kotak('Tindakan Anda sebagai Perencana', `<p>Formulir ditahan sejak ${waktu(f.ditahan_pada)}. Alasan: ${esc(f.alasan_tahan)}</p>
      <label>Catatan (boleh kosong)<textarea id="cat-lanjut" placeholder="mis. anggaran sudah tersedia setelah pergeseran"></textarea></label>
      <button id="lanjutkan" class="besar">Lanjutkan proses</button>`, 'Perencana');
    aksi.firstElementChild.classList.add('sorot');
    $('#lanjutkan').onclick = async () => { await rpc('perencana_lanjutkan', { p_id: id, p_catatan: $('#cat-lanjut').value.trim() || null }); setNotis('Formulir dilanjutkan dan kembali menunggu paraf Perencana.'); ulang(); };
    return;
  }
  if (!giliran) return;
  let tambahan = '';
  if (peranLangkah === 'pj_gudang') tambahan = `<p class="kecil">Isi <b>stok akhir gudang</b> untuk setiap barang pada daftar di atas (isi 0 bila tidak ada stok). Wajib sebelum paraf.${item.some(i => i.usulan_modal) ? ' Ada barang yang diusulkan sebagai <b>barang modal</b>, jadi formulir otomatis diteruskan ke Pengurus Barang.' : ''}</p><label class="centang"><input type="checkbox" id="perlu-pb" ${f.perlu_pengurus_barang ? 'checked' : ''}> Ragu modal/non-modal: teruskan ke Pengurus Barang</label>`;
  if (peranLangkah === 'pengurus_barang') tambahan = `<p class="kecil">Tetapkan modal/non-modal untuk setiap barang pada daftar barang di atas.</p>`;
  if (peranLangkah === 'perencana') {
    const dipakai = [...new Set(item.map(i => i.mata_anggaran_id).filter(Boolean))];
    tambahan = `<p class="kecil">Pilih mata anggaran untuk setiap barang pada daftar barang di atas. Barang dengan mata anggaran sama akan menjadi satu paket.</p>
      <div id="no-rba">${mataAnggaran.filter(m => dipakai.includes(m.id)).map(m => `<label>Nomor RBA untuk ${esc(m.pekerjaan)} ${Number(m.pagu) > 0 ? `<span class="kecil">(pagu ${rp(m.pagu)})</span>` : '<span class="label kuning">pagu belum diisi</span>'}
        <input data-ma="${m.id}" value="${esc(m.no_rba)}" placeholder="isi nomor RBA"></label>`).join('')}</div>`;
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
  $('#buka-kembalikan').onclick = () => { $('#wadah-kembalikan').hidden = false; $('#alasan-kembali').focus(); };
  $('#tutup-kembalikan').onclick = () => { $('#wadah-kembalikan').hidden = true; };
  if ($('#buka-tahan')) {
    $('#buka-tahan').onclick = () => { $('#wadah-tahan').hidden = false; $('#alasan-tahan').focus(); };
    $('#tutup-tahan').onclick = () => { $('#wadah-tahan').hidden = true; };
    $('#tahan').onclick = async () => { const a = $('#alasan-tahan').value.trim(); if (!a) return pesan('Tulis alasan penahanan.', true); await rpc('perencana_tahan', { p_id: id, p_alasan: a }); setNotis('Formulir ditahan. Lanjutkan dari Beranda saat anggaran tersedia.', 'kuning'); ulang(); };
  }
  isi.querySelectorAll('input.stok-pj').forEach(inp => inp.onchange = async () => { if (inp.value === '') return; await rpc('pj_isi_stok', { p_item: inp.dataset.item, p_stok: +inp.value }); pesan('Stok tersimpan.'); });
  aksi.querySelectorAll('[data-ma]').forEach(inp => inp.onchange = async () => { await q(sb.from('mata_anggaran').update({ no_rba: inp.value.trim() || null }).eq('id', inp.dataset.ma)); pesan('Nomor RBA tersimpan.'); });
  isi.querySelectorAll('select.ma').forEach(s => s.onchange = async () => { if (!s.value) return; await rpc('perencana_tetapkan_anggaran', { p_item: s.dataset.item, p_mata_anggaran: s.value }); pesan('Mata anggaran tersimpan.'); ulang(); });
  isi.querySelectorAll('select.modal').forEach(s => s.onchange = async () => { if (!s.value) return; await rpc('pengurus_tetapkan_modal', { p_item: s.dataset.item, p_modal: s.value === 'true' }); pesan('Tersimpan.'); });
  isi.querySelectorAll('input.ubah-jml').forEach(inp => inp.onchange = async () => {
    const c = prompt('Alasan perubahan jumlah (wajib bila menambah; jangan tulis data pasien):') || null;
    const s = await rpc('atasan_ubah_jumlah', { p_item: inp.dataset.item, p_jumlah: +inp.value, p_catatan: c });
    pesan(s === 'menunggu_perencana' ? 'Jumlah bertambah: formulir kembali ke Perencana.' : 'Jumlah diubah.'); ulang();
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
function tabelSurat(surat) {
  return `<div class="tabel-gulir"><table><tr><th>Jenis</th><th>Nomor</th><th>Tanggal</th><th>TTD basah</th><th></th></tr>${surat.map(s => `<tr><td>${esc(NAMA_SURAT[s.jenis])}</td><td>${esc(s.nomor)}</td><td>${tgl(s.tanggal)}</td>
    <td>${s.status === 'batal' ? '<span class="label merah">nomor batal</span>' : s.ttd_basah_pada ? '<span class="label hijau">sudah, ' + tgl(s.ttd_basah_pada) + '</span>' : `<span class="label ${new Date(s.batas_ttd_basah) < new Date() ? 'merah' : 'kuning'}">belum · batas ${tgl(s.batas_ttd_basah)}</span>`}</td>
    <td>${s.sumber === 'luar' ? '<span class="kecil">dibuat di luar sistem</span>' : `<a class="tombol kecil-tombol" href="#/s/${s.id}">Lihat & cetak</a>`}</td></tr>`).join('')}</table></div>`;
}

// ---------- paket: cek katalog → PPK → kirim ke PP → reviu ----------
async function detailPaket(id) {
  const isi = $('#isi'); isi.innerHTML = '<p>Memuat…</p>';
  const k = (await q(sb.from('paket').select('*, formulir(id,nomor), mata_anggaran(pekerjaan,kode_rekening,no_rba,pagu)').eq('id', id)))[0];
  if (!k) { isi.innerHTML = '<p>Paket tidak ditemukan.</p>'; return; }
  // Nota Dinas dan Surat KPA tersimpan pada paket induk (pecahan) dan paket asal (gabungan)
  const induk = [id, k.induk_paket_id].filter(Boolean);
  const asal = await q(sb.from('paket').select('id').in('gabungan_ke', induk));
  const [item, surat, log, spj, nilaiDokumen] = await Promise.all([
    q(sb.from('formulir_item').select('*, formulir(nomor,unit(nama))').eq('paket_id', id).order('urut')),
    q(sb.from('surat').select('id,jenis,nomor,tanggal,status,sumber,ttd_basah_pada,batas_ttd_basah,kontrak_id').in('paket_id', [...induk, ...asal.map(a => a.id)]).order('nomor_urut')),
    q(sb.from('paraf_log').select('*, pegawai(nama)').eq('paket_id', id).order('id')),
    rpc('checklist_pembayaran', { p_paket: id }), rpc('nilai_dokumen', { p_paket: id })]);
  const bisaUbah = ['cek_katalog', 'persiapan', 'dikembalikan_ke_ppk'].includes(k.status);
  const pilih = (arr, v) => arr.map(([a, b]) => `<option value="${a}" ${a === (v ?? '') ? 'selected' : ''}>${esc(b)}</option>`).join('');
  const tahap = ['cek_katalog', 'persiapan', 'dikirim_ke_pp', 'pemilihan', 'kontrak', 'diterima', 'selesai'];
  const namaTahap = ['Cek katalog', 'Penilaian PPK', 'Reviu PP', 'Pesanan', 'Barang datang & BAST', 'BAPP', 'Selesai'];
  let kini = k.status === 'dikembalikan_ke_ppk' ? 1 : k.status === 'cek_katalog' && k.hasil_cek_katalog ? 1 : tahap.indexOf(k.status);
  const dariGabungan = k.gabungan || item.some(i => i.paket_asal_id);
  const lanjut = STATUS_BOLEH_NOMOR.includes(k.status);
  const langkahPaket = namaTahap.map((n, i) => ({ nm: n, ket: i < kini || k.status === 'selesai' ? 'selesai' : i === kini ? 'sedang berjalan' : '' }));
  isi.innerHTML = `${judulHalaman('Paket ' + esc(k.nomor_paket), [...(dariGabungan ? [] : [['#/f/' + k.formulir.id, 'Formulir ' + k.formulir.nomor]]), ['', 'Paket ' + k.nomor_paket]], label(k.status))}
   ${ambilNotis()}
   <section class="kartu pita"><p class="kalimat-status">${esc(k.nama_paket)} · dari formulir ${dariGabungan ? [...new Map(item.map(i => [i.formulir_id, i.formulir?.nomor])).entries()].map(([f, n]) => `<a href="#/f/${f}">${esc(n)}</a>`).join(', ') : `<a href="#/f/${k.formulir.id}">${esc(k.formulir.nomor)}</a>`}</p>${jejakHtml(langkahPaket, kini < 0 ? 0 : kini, kini < 0)}</section>
   ${kotak('Ringkasan', `<dl class="data"><div><dt>Mata anggaran</dt><dd>${esc(k.mata_anggaran.pekerjaan)}</dd></div><div><dt>Kode rekening</dt><dd>${esc(k.mata_anggaran.kode_rekening)}</dd></div>
     <div><dt>No. RBA</dt><dd>${esc(k.mata_anggaran.no_rba)}</dd></div><div><dt>Nilai perkiraan</dt><dd>${rp(k.nilai_perkiraan)}</dd></div>
     <div><dt>Jenis belanja</dt><dd>${esc(NAMA_JENIS_BELANJA[k.jenis_belanja])}</dd></div>${k.nilai_hps ? `<div><dt>Nilai HPS</dt><dd>${rp(k.nilai_hps)}</dd></div>` : ''}</dl>
   <div class="tabel-gulir"><table><tr><th></th><th class="lebar">Barang/jasa</th><th class="angka">Jumlah</th><th>Satuan</th><th class="angka">Harga</th><th class="angka">Total</th></tr>
   ${item.map(i => `<tr><td><input type="checkbox" class="pilih-item" value="${i.id}"></td><td>${esc(i.nama)}<br><span class="kecil">${esc(i.spesifikasi)}${dariGabungan ? ' · ' + esc(i.formulir?.unit?.nama) : ''}</span></td><td class="angka">${angka(i.jumlah_disetujui)}</td><td>${esc(i.satuan)}</td><td class="angka">${rp(i.harga_satuan)}</td><td class="angka">${rp(i.jumlah_disetujui * i.harga_satuan)}</td></tr>`).join('')}</table></div>`)}
   <div id="gabungan"></div>${lanjut ? '<div id="pesanan"></div>' : ''}<div id="cek"></div><div id="bantuan"></div><div id="ppk"></div><div id="reviu"></div>
   ${k.catatan_reviu_pp ? `<div class="kartu peringatan"><b>Catatan reviu PP:</b> ${esc(k.catatan_reviu_pp)}</div>` : ''}
   <div id="spj"></div>
   ${kotak('Surat', (surat.length ? tabelSurat(surat) : '<p class="kecil">Belum ada.</p>') + (bisaAmbilNomor() && STATUS_BOLEH_NOMOR.includes(k.status) ? `<p><a class="tombol kedua" href="#/nomor/${k.id}">Ambil nomor dokumen</a> <span class="kecil">Hanya untuk BA hasil pengadaan langsung dan surat lain. Surat Pesanan dan berita acara bernomor otomatis di halaman ini.</span></p>` : ''))}
   ${kotak('Riwayat paket', log.length ? riwayat(log) : '<p class="kecil">Belum ada.</p>')}`;
  const ulang = () => detailPaket(id);
  await Promise.all([gambarGabungan(k, ulang), lanjut ? gambarPesanan(k, item, ulang) : null]);
  // 1. Cek katalog (PP / tenaga pendukung PP / PPK)
  if (bisaUbah && (punya('pp') || punya('tenaga_pendukung_pp') || punya('ppk'))) {
    $('#cek').innerHTML = kotak('1. Cek katalog INAPROC', `<div class="grid"><label>Hasil<select id="hasil">${pilih([['', '(pilih)'], ['tersedia', 'Tersedia di katalog'], ['sebagian', 'Sebagian tersedia'], ['tidak_tersedia', 'Tidak tersedia']], k.hasil_cek_katalog)}</select></label>
      <label class="penuh">Catatan (nama produk, tautan, tanggal cek)<textarea id="cat-cek">${esc(k.catatan_cek_katalog)}</textarea></label></div><button id="simpan-cek">Simpan hasil cek</button>`, 'PP / Tenaga Pendukung PP');
    if (!k.hasil_cek_katalog) $('#cek').firstElementChild.classList.add('sorot');
    $('#simpan-cek').onclick = async () => { if (!$('#hasil').value) return pesan('Pilih hasil cek.', true); await rpc('catat_cek_katalog', { p_paket: id, p_hasil: $('#hasil').value, p_catatan: $('#cat-cek').value }); pesan('Hasil cek tersimpan.'); ulang(); };
  } else $('#cek').innerHTML = kotak('1. Cek katalog INAPROC', `<p>${esc({ tersedia: 'Tersedia di katalog', sebagian: 'Sebagian tersedia', tidak_tersedia: 'Tidak tersedia' }[k.hasil_cek_katalog] || 'Belum dicek')}${k.catatan_cek_katalog ? ' · ' + esc(k.catatan_cek_katalog) : ''}</p>`, 'PP / Tenaga Pendukung PP');
  // 2. Penilaian & persiapan PPK
  if (bisaUbah && punya('ppk')) {
    $('#ppk').innerHTML = kotak('2. Penilaian & persiapan PPK', `<div class="grid">
      <label>Jenis belanja (menentukan checklist SPJ)<select id="jenis-belanja">${pilih(Object.entries(NAMA_JENIS_BELANJA), k.jenis_belanja)}</select></label>
      <label>Metode <span class="wajib">*</span><select id="metode">${pilih([['', '(pilih)'], ...Object.entries(NAMA_METODE)], k.metode)}</select></label>
      <label>Kode RUP <span class="wajib">*</span><input id="rup" value="${esc(k.kode_rup)}"></label>
      <label class="centang"><input type="checkbox" id="rup-rev" ${k.rup_direvisi ? 'checked' : ''}> RUP direvisi</label>
      <label class="centang"><input type="checkbox" id="mendesak" ${k.keadaan_mendesak ? 'checked' : ''}> Keadaan mendesak</label>
      <label class="penuh">Penilaian tertulis PPK <span class="wajib">*</span><textarea id="penilaian" placeholder="mis. Barang tersedia di katalog elektronik dengan harga wajar; metode E-Purchasing">${esc(k.penilaian_ppk)}</textarea></label>
      <div class="penuh bukan-ep">
        <label id="wadah-alasan-ep">Alasan tidak memakai E-Purchasing <span class="wajib">*</span> <span class="kecil">(wajib karena barang tersedia di katalog)</span><textarea id="alasan-ep">${esc(k.alasan_pengecualian_epurch)}</textarea></label>
        <div class="grid"><label>Fitur SPSE (bila ada)<input id="spse" value="${esc(k.fitur_spse)}"></label><label>Alasan fitur SPSE<input id="alasan-spse" value="${esc(k.alasan_fitur_spse)}"></label></div>
      </div>
      <label class="penuh">Spesifikasi ringkas<textarea id="spek">${esc(k.spesifikasi_ringkas)}</textarea></label>
      <label>Nilai HPS<input id="hps" type="number" step="any" value="${esc(k.nilai_hps)}"></label><label>Tanggal HPS<input id="tgl-hps" type="date" value="${esc(k.tanggal_hps)}"></label>
      <label>Tautan berkas HPS<input id="tautan-hps" value="${esc(k.tautan_hps)}" placeholder="tautan Google Drive"></label></div>
      <p class="kecil">Yang wajib sebelum Kirim ke PP: hasil cek katalog, metode, kode RUP, dan penilaian tertulis.</p>
      <button id="simpan-ppk">Simpan</button> <button id="kirim" class="besar">Kirim ke PP</button> <button class="kedua" id="pecah">Pecah paket (barang tercentang)</button>
      ${k.bantuan_pp_diminta_pada ? '' : `<div class="baris-tombol"><button class="kedua" id="minta-bantuan" ${k.hasil_cek_katalog ? '' : 'disabled title="Isi hasil cek katalog dulu"'}>Minta bantuan PP (sementara)</button>
      <span class="kecil">PP/Tenaga Pendukung PP membantu menyusun usulan metode dan HPS. Tidak menerbitkan surat.</span></div>
      <div class="kotak-kembalikan" id="kotak-bantuan" hidden><label>Apa yang perlu dibantu PP? <span class="wajib">*</span><textarea id="cat-bantuan" placeholder="mis. tolong bantu tentukan metode dan susun HPS dari harga katalog"></textarea></label>
      <button id="kirim-bantuan">Kirim permintaan ke PP</button> <button class="kedua" id="batal-bantuan">Batal</button></div>`}`, 'PPK');
    if (k.hasil_cek_katalog) $('#ppk').firstElementChild.classList.add('sorot');
    const aturTampil = () => {
      const ep = $('#metode').value === 'e_purchasing' || !$('#metode').value;
      $('.bukan-ep').hidden = ep;
      $('#wadah-alasan-ep').hidden = k.hasil_cek_katalog !== 'tersedia';
    };
    $('#metode').onchange = aturTampil; aturTampil();
    const simpanPpk = async () => {
      const ep = $('#metode').value === 'e_purchasing';
      const d = { jenis_belanja: $('#jenis-belanja').value, metode: $('#metode').value || undefined, kode_rup: $('#rup').value.trim() || undefined, rup_direvisi: $('#rup-rev').checked, keadaan_mendesak: $('#mendesak').checked,
        penilaian_ppk: $('#penilaian').value.trim() || undefined, alasan_pengecualian_epurch: ep ? undefined : $('#alasan-ep').value.trim() || undefined,
        fitur_spse: ep ? undefined : $('#spse').value.trim() || undefined, alasan_fitur_spse: ep ? undefined : $('#alasan-spse').value.trim() || undefined,
        spesifikasi_ringkas: $('#spek').value.trim() || undefined,
        nilai_hps: $('#hps').value || undefined, tanggal_hps: $('#tgl-hps').value || undefined, tautan_hps: $('#tautan-hps').value.trim() || undefined };
      await rpc('ppk_isi_paket', { p_paket: id, p_data: d });
    };
    $('#simpan-ppk').onclick = async () => { await simpanPpk(); pesan('Tersimpan.'); ulang(); };
    // Kirim ke PP selalu menyimpan isian dulu, supaya yang diperiksa sama dengan yang tampil di layar
    $('#kirim').onclick = async () => {
      const kurang = [];
      if (!k.hasil_cek_katalog) kurang.push('hasil cek katalog (kotak 1)');
      if (!$('#metode').value) kurang.push('metode');
      if (!$('#rup').value.trim()) kurang.push('kode RUP');
      if (!$('#penilaian').value.trim()) kurang.push('penilaian tertulis PPK');
      if (kurang.length) return pesan('Belum bisa dikirim ke PP. Lengkapi dulu: ' + kurang.join(', ') + '.', true);
      if (!confirm('Simpan isian dan kirim ke Pejabat Pengadaan? Surat PPK kepada PP akan terbit dengan nomor dan tanggal hari ini.')) return;
      await simpanPpk();
      await rpc('kirim_ke_pp', { p_paket: id }); pesan('Dikirim ke PP. Surat PPK kepada PP terbit.'); ulang();
    };
    if ($('#minta-bantuan')) {
      $('#minta-bantuan').onclick = () => { $('#kotak-bantuan').hidden = false; $('#cat-bantuan').focus(); };
      $('#batal-bantuan').onclick = () => { $('#kotak-bantuan').hidden = true; };
      $('#kirim-bantuan').onclick = async () => {
        const cat = $('#cat-bantuan').value.trim(); if (!cat) return pesan('Tulis apa yang perlu dibantu PP.', true);
        await simpanPpk();
        await rpc('minta_bantuan_pp', { p_paket: id, p_catatan: cat });
        setNotis('Permintaan bantuan terkirim ke PP dan Tenaga Pendukung PP. Paket kembali ke Anda setelah mereka mengirim usulan.', 'hijau'); ulang();
      };
    }
    $('#pecah').onclick = async () => {
      const ids = [...isi.querySelectorAll('.pilih-item:checked')].map(c => c.value); if (!ids.length) return pesan('Centang barang yang dipisahkan pada tabel ringkasan.', true);
      const nama = prompt('Nama paket pecahan:'); if (!nama) return;
      const baru = await rpc('pecah_paket', { p_paket: id, p_item_ids: ids, p_nama: nama }); location.hash = '#/p/' + baru;
    };
  } else $('#ppk').innerHTML = kotak('2. Penilaian & persiapan PPK', `<dl class="data"><div><dt>Metode</dt><dd>${esc(NAMA_METODE[k.metode] || '-')}</dd></div><div><dt>Kode RUP</dt><dd>${esc(k.kode_rup || '-')}</dd></div>
    <div class="penuh"><dt>Penilaian</dt><dd>${esc(k.penilaian_ppk || '-')}</dd></div></dl>`, 'PPK');
  // Bantuan PP sementara (usulan metode & HPS; tetap ditetapkan PPK)
  if (bisaUbah && k.bantuan_pp_diminta_pada && (punya('pp') || punya('tenaga_pendukung_pp'))) {
    $('#bantuan').innerHTML = kotak('Bantuan untuk PPK: usulan metode & HPS', `<p><b>Permintaan PPK</b> (${waktu(k.bantuan_pp_diminta_pada)}): ${esc(k.bantuan_pp_catatan)}</p>
      <div class="grid"><label>Usulan metode<select id="u-metode">${pilih([['', '(pilih)'], ...Object.entries(NAMA_METODE)], k.usulan_metode)}</select></label>
      <label>Usulan nilai HPS<input id="u-hps" type="number" step="any" value="${esc(k.usulan_nilai_hps)}"></label>
      <label>Tanggal HPS<input id="u-tgl" type="date" value="${esc(k.usulan_tanggal_hps)}"></label>
      <label>Tautan berkas HPS<input id="u-tautan" value="${esc(k.usulan_tautan_hps)}" placeholder="tautan Google Drive"></label>
      <label class="penuh">Catatan untuk PPK<textarea id="u-cat" placeholder="mis. harga dari 3 produk katalog, dipilih harga terendah">${esc(k.usulan_catatan_pp)}</textarea></label></div>
      <p class="kecil">Ini usulan. Metode dan HPS tetap ditetapkan PPK.</p>
      <button id="u-kembali" class="besar">Kirim usulan ke PPK</button> <button class="kedua" id="u-simpan">Simpan dulu</button>`, 'PP / Tenaga Pendukung PP');
    $('#bantuan').firstElementChild.classList.add('sorot');
    const kirimUsulan = async kembali => {
      await rpc('isi_usulan_pp', { p_paket: id, p_metode: $('#u-metode').value || null, p_nilai_hps: $('#u-hps').value || null,
        p_tanggal_hps: $('#u-tgl').value || null, p_tautan_hps: $('#u-tautan').value, p_catatan: $('#u-cat').value, p_kembalikan: kembali });
      if (kembali) setNotis('Usulan terkirim ke PPK.', 'hijau'); else pesan('Usulan tersimpan, belum dikirim ke PPK.');
      ulang();
    };
    $('#u-simpan').onclick = () => kirimUsulan(false);
    $('#u-kembali').onclick = () => kirimUsulan(true);
  } else if (k.bantuan_pp_diminta_pada) {
    $('#bantuan').innerHTML = `<div class="kartu peringatan"><b>Menunggu bantuan PP</b> sejak ${waktu(k.bantuan_pp_diminta_pada)}. Permintaan: ${esc(k.bantuan_pp_catatan)}</div>`;
  } else if (bisaUbah && k.usulan_pada) {
    $('#bantuan').innerHTML = kotak('Usulan dari PP', `<dl class="data"><div><dt>Usulan metode</dt><dd>${esc(NAMA_METODE[k.usulan_metode] || '-')}</dd></div>
      <div><dt>Usulan nilai HPS</dt><dd>${k.usulan_nilai_hps ? rp(k.usulan_nilai_hps) : '-'}</dd></div><div><dt>Tanggal HPS</dt><dd>${k.usulan_tanggal_hps ? tgl(k.usulan_tanggal_hps) : '-'}</dd></div>
      <div><dt>Berkas HPS</dt><dd>${k.usulan_tautan_hps ? `<a href="${esc(k.usulan_tautan_hps)}" target="_blank" rel="noopener">buka</a>` : '-'}</dd></div>
      <div class="penuh"><dt>Catatan PP</dt><dd>${esc(k.usulan_catatan_pp || '-')}</dd></div></dl>
      <p class="kecil">Dikirim ${waktu(k.usulan_pada)}.</p>
      ${punya('ppk') ? '<button id="pakai-usulan">Pakai usulan</button> <span class="kecil">Menyalin metode dan HPS ke kotak PPK. Masih bisa Anda ubah sebelum Kirim ke PP.</span>' : ''}`, 'PPK');
    if ($('#pakai-usulan')) $('#pakai-usulan').onclick = async () => { await rpc('pakai_usulan_pp', { p_paket: id }); setNotis('Usulan PP disalin ke kotak PPK. Lengkapi kode RUP dan penilaian, lalu Kirim ke PP.', 'hijau'); ulang(); };
  }
  // 3. Reviu PP
  if (k.status === 'dikirim_ke_pp' && punya('pp')) {
    $('#reviu').innerHTML = kotak('3. Reviu PP', `<label>Catatan (wajib bila dikembalikan)<textarea id="cat-reviu"></textarea></label>
      <button id="sesuai" class="besar">Sesuai, lanjut pemilihan</button> <button class="bahaya" id="tolak">Kembalikan ke PPK</button>`, 'Pejabat Pengadaan');
    $('#reviu').firstElementChild.classList.add('sorot');
    $('#sesuai').onclick = async () => { await rpc('reviu_pp', { p_paket: id, p_sesuai: true, p_catatan: $('#cat-reviu').value || null }); ulang(); };
    $('#tolak').onclick = async () => { await rpc('reviu_pp', { p_paket: id, p_sesuai: false, p_catatan: $('#cat-reviu').value }); ulang(); };
  }
  // Checklist kelengkapan pembayaran (hanya berkas wajib ke Bendahara yang dicetak)
  const bisaCentang = punya('pptk') || punya('ppk') || punya('pengadministrasi') || punya('admin');
  const wajib = spj.filter(s => s.pihak === 'bendahara' && s.berlaku !== false);
  const arsip = spj.filter(s => s.pihak !== 'bendahara');
  const sudah = wajib.filter(s => s.sudah).length;
  const nd = surat.find(x => x.jenis === 'nota_dinas_pptk');
  const pilihYT = (idx, v) => `<select id="${idx}" ${bisaCentang ? '' : 'disabled'}><option value="" ${v == null ? 'selected' : ''}>(belum diketahui)</option><option value="true" ${v === true ? 'selected' : ''}>Ya</option><option value="false" ${v === false ? 'selected' : ''}>Tidak</option></select>`;
  const barisCentang = x => `<li><label class="centang"><input type="checkbox" data-spj="${x.syarat_id}" ${x.sudah ? 'checked' : ''} ${bisaCentang ? '' : 'disabled'}> <span>${esc(x.uraian)}${x.berlaku == null && x.keterangan ? ` <i class="kecil">(${esc(x.keterangan.charAt(0).toLowerCase() + x.keterangan.slice(1))})</i>` : ''}<br><span class="kecil dasar">Dasar: ${esc(x.dasar)}</span></span></label></li>`;
  $('#spj').innerHTML = kotak(`Checklist kelengkapan pembayaran <span class="kecil">${sudah}/${wajib.length} lengkap</span>`, `
    <p class="kecil">Berkas paling sedikit yang wajib untuk pengajuan pembayaran kepada Bendahara, menurut jenis belanja <b>${esc(NAMA_JENIS_BELANJA[k.jenis_belanja])}</b> dan nilai ${rp(nilaiDokumen)} (angka ${spj[0]?.butir ?? '-'} Lampiran I SE Sekda 84/SE/2019). Daftar ini dicetak sebagai lampiran Nota Dinas.</p>
    <div class="grid"><label>Penyedia PKP dan dikenakan PPN?${pilihYT('pkp', k.penyedia_pkp)}</label><label>Pembayaran bertahap?${pilihYT('bertahap', k.bayar_bertahap)}</label></div>
    <ul class="ceklis">${wajib.map(barisCentang).join('')}</ul>
    ${arsip.length ? `<details class="lipat"><summary class="kecil">Arsip PPTK/PPK (${arsip.length} berkas, tidak dilampirkan ke Bendahara)</summary><ul class="ceklis">${arsip.map(barisCentang).join('')}</ul></details>` : ''}
    ${nd ? `<a class="tombol kedua" href="#/s/${nd.id}?lampiran=1">Cetak checklist kelengkapan pembayaran</a>` : '<p class="kecil">Tombol cetak muncul setelah Nota Dinas terbit.</p>'}`, 'PPTK / PPK / Pengadministrasi');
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
async function cetakSurat(id) {
  const s = (await q(sb.from('surat').select('*').eq('id', id)))[0];
  if (!s) { $('#isi').innerHTML = judulHalaman('Surat') + '<p>Surat tidak ditemukan.</p>'; return; }
  document.title = (NAMA_SURAT[s.jenis] || 'Surat') + ' ' + (s.nomor || '') + ' · SAPI';
  if (s.sumber === 'luar') {
    $('#isi').innerHTML = `${judulHalaman(esc(NAMA_SURAT[s.jenis]) + ' ' + esc(s.nomor), [['', NAMA_SURAT[s.jenis]]])}
      <p>Naskah dokumen ini dibuat di luar sistem. Sistem hanya mencatat nomor, tanggal, dan perihalnya: ${esc(s.perihal)}.</p>`;
    return;
  }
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
  const kepalaKanan = (kepada) => `<table class="tanpa-garis kepala-surat"><tr><td style="width:55%"><table class="tanpa-garis">
      <tr><td>Nomor</td><td>: ${esc(s.nomor)}</td></tr><tr><td>Sifat</td><td>: Biasa</td></tr><tr><td>Lampiran</td><td>: -</td></tr><tr><td>Hal</td><td>: ${esc(perihal)}</td></tr></table></td>
      <td>Jakarta, ${tgl(s.tanggal)}<br><br>Kepada<br>Yth. ${kepada}<br>Puskesmas Menteng<br>Jl. Pegangsaan Barat No. 14<br>di<br>&nbsp;&nbsp;&nbsp;&nbsp;Jakarta Pusat</td></tr></table>`;
  let badan = '';
  if (s.jenis === 'nota_dinas_pptk') {
    badan = `<p class="tengah"><b><u>NOTA DINAS</u></b></p>
     <table class="tanpa-garis identitas"><tr><td>Kepada Yth.</td><td>: ${plt(d.kapus)}Kepala Puskesmas Kecamatan Menteng selaku Kuasa Pengguna Anggaran</td></tr>
     <tr><td>Dari</td><td>: Pejabat Pelaksana Teknis Kegiatan (PPTK)</td></tr>
     <tr><td>Tanggal</td><td>: ${tgl(s.tanggal)}</td></tr><tr><td>Nomor</td><td>: ${esc(s.nomor)}</td></tr><tr><td>Sifat</td><td>: Biasa</td></tr>
     <tr><td>Lampiran</td><td>: 1 (satu) berkas</td></tr><tr><td>Hal</td><td>: ${esc(perihal)}</td></tr></table><hr>
     <p>Dengan hormat, berdasarkan Rencana Umum Pengadaan Puskesmas Menteng dan Formulir Permintaan Belanja Nomor ${esc(d.formulir?.nomor)} tanggal ${tgl(d.formulir?.tanggal)} dari ${esc(d.formulir?.unit)}, untuk pelaksanaan :</p>
     ${identitas}<p>Bersama ini kami ajukan kebutuhan barang/jasa sebagai berikut :</p>${tabel}
     ${d.catatan_keberatan_pptk ? `<p>Catatan PPTK: ${esc(d.catatan_keberatan_pptk)}</p>` : ''}
     <p>Demikian kami sampaikan, atas perkenannya kami ucapkan terima kasih.</p>${ttd('Pejabat Pelaksana Teknis Kegiatan', d.pptk)}`;
  } else if (s.jenis === 'surat_kpa_ppk') {
    badan = `${kepalaKanan('Pejabat Pembuat Komitmen')}
     <p>Sehubungan dengan Nota Dinas dari Pejabat Pelaksana Teknis Kegiatan, perihal sebagaimana tersebut di atas, bersama ini kami minta Saudara segera melaksanakan proses pengadaan barang/jasa tersebut sesuai ketentuan peraturan perundangan yang berlaku untuk pelaksanaan :</p>
     ${identitas}<p>Adapun kebutuhan barang/jasa sebagaimana dimaksud adalah sebagai berikut :</p>${tabel}
     <p>Demikian disampaikan, atas perhatiannya diucapkan terima kasih.</p>${ttd(`${plt(d.kapus)}Kepala Puskesmas Menteng<br>Selaku Kuasa Pengguna Anggaran`, d.kapus)}`;
  } else if (s.jenis === 'surat_ppk_pp') {
    badan = `${kepalaKanan('Pejabat Pengadaan')}
     <p>Sehubungan dengan akan dilaksanakannya pengadaan barang/jasa pada Puskesmas Menteng, dengan ini saya mengajukan permohonan pengadaan barang/jasa untuk kegiatan berikut ini:</p>
     ${identitas}${d.paket?.metode ? `<p>Metode pengadaan: ${esc(NAMA_METODE[d.paket.metode])}.</p>` : ''}<p>Dengan rincian sebagai berikut :</p>${tabel}
     <p>Sebagai dasar pelaksanaan, terlampir Spesifikasi Teknis.</p>
     <p>Demikian kiranya menjadi maklum dan atas kerjasamanya yang baik diucapkan terima kasih.</p>${ttd('Pejabat Pembuat Komitmen', d.ppk)}`;
  }
  const naskah = naskahPesanan(s, ttd);
  if (naskah) badan = naskah.badan;
  // Lampiran: checklist kelengkapan pembayaran, dibaca langsung dari paket (bukan salinan saat terbit)
  let lampiran = naskah?.lampiran || '';
  const hanyaLampiran = new URLSearchParams(location.hash.split('?')[1] || '').get('lampiran');
  if (s.jenis === 'nota_dinas_pptk' && s.paket_id) {
    const daftar = (await rpc('checklist_pembayaran', { p_paket: s.paket_id })).filter(x => x.pihak === 'bendahara' && x.berlaku !== false);
    const kp = (await q(sb.from('paket').select('nomor_paket,nama_paket,jenis_belanja,nilai_hps,nilai_perkiraan').eq('id', s.paket_id)))[0] || {};
    lampiran = `<div class="surat ${hanyaLampiran ? '' : 'halaman-baru'}">${KOP}
     <p class="tengah"><b>LAMPIRAN NOTA DINAS NOMOR ${esc(s.nomor)} TANGGAL ${esc(tgl(s.tanggal).toUpperCase())}<br>DAFTAR KELENGKAPAN DOKUMEN PENGAJUAN PEMBAYARAN</b></p>
     <table class="tanpa-garis identitas"><tr><td>Paket</td><td>: ${esc(kp.nomor_paket)} ${esc(kp.nama_paket)}</td></tr>
     <tr><td>Jenis belanja</td><td>: ${esc(NAMA_JENIS_BELANJA[kp.jenis_belanja] || '-')}</td></tr><tr><td>Nilai</td><td>: ${rp(await rpc('nilai_dokumen', { p_paket: s.paket_id }))}</td></tr></table>
     <table class="rincian"><tr><th style="width:28px">No</th><th>Dokumen dan dasar</th><th style="width:44px">Ada</th><th style="width:44px">Tidak ada</th><th style="width:120px">Catatan</th></tr>
     ${daftar.map((z, n) => `<tr><td class="tengah">${n + 1}</td><td>${esc(z.uraian)}${z.berlaku == null && z.keterangan ? ` <i>(${esc(z.keterangan.charAt(0).toLowerCase() + z.keterangan.slice(1))}; coret bila tidak berlaku)</i>` : ''}<br><span class="kecil-cetak">Dasar: ${esc(z.dasar)}</span></td><td></td><td></td><td></td></tr>`).join('')}</table>
     <p class="kecil-cetak">Daftar ini memuat dokumen <b>paling sedikit</b> yang wajib dilampirkan pada pengajuan pembayaran kepada Bendahara Pengeluaran/Pengeluaran Pembantu sesuai Lampiran I SE Sekretaris Daerah Provinsi DKI Jakarta Nomor 84/SE/2019. Dokumen arsip PPTK/PPK (antara lain surat permohonan, surat permintaan, spesifikasi, dan berita acara penyelesaian pekerjaan) disimpan oleh PPTK/PPK dan tidak dilampirkan.</p>
     <p><b>Serah terima dokumen</b></p>
     <table class="rincian serah"><tr><th style="width:28px">No</th><th>Tahap</th><th>Nama</th><th style="width:110px">Tanggal</th><th style="width:110px">Tanda tangan</th></tr>
     <tr><td class="tengah">1</td><td>Diserahkan oleh Pengadaan/PPTK</td><td></td><td></td><td></td></tr>
     <tr><td class="tengah">2</td><td>Diterima Verifikator</td><td></td><td></td><td></td></tr>
     <tr><td class="tengah">3</td><td>Diterima Bendahara</td><td></td><td></td><td></td></tr></table></div>`;
  }
  $('#isi').innerHTML = `<div class="jangan-cetak">${judulHalaman(esc(NAMA_SURAT[s.jenis] || 'Surat') + ' ' + esc(s.nomor || ''), [['', NAMA_SURAT[s.jenis] || 'Surat']])}<p><button onclick="print()" class="besar">Cetak / simpan PDF</button> ${lampiran && !naskah ? (hanyaLampiran ? `<a class="tombol kedua" href="#/s/${s.id}">Lihat Nota Dinas lengkap</a>` : `<a class="tombol kedua" href="#/s/${s.id}?lampiran=1">Cetak lampiran saja</a>`) : ''} <a class="tombol kedua" href="javascript:history.back()">Kembali</a></p></div>
   ${hanyaLampiran ? '' : `<div class="surat${naskah ? ' padat' : ''}">${KOP}${badan}
   <div class="sistem">Disetujui di sistem pada ${waktu(d.disetujui_di_sistem?.pada)} oleh ${esc(d.disetujui_di_sistem?.oleh)}. Tanda tangan basah paling lambat ${tgl(s.batas_ttd_basah)}.</div></div>`}${lampiran}`;
}

// ---------- ambil nomor dokumen & buku nomor ----------
async function halamanNomor(paketId) {
  const isi = $('#isi');
  if (!bisaAmbilNomor()) { isi.innerHTML = judulHalaman('Ambil nomor dokumen', [['', 'Ambil nomor']]) + '<p>Halaman ini untuk Pengadministrasi, PP, dan PPK.</p>'; return; }
  isi.innerHTML = '<p>Memuat…</p>';
  const [paket, buku] = await Promise.all([
    q(sb.from('paket').select('id,nomor_paket,nama_paket,status').in('status', STATUS_BOLEH_NOMOR).order('dibuat_pada', { ascending: false }).limit(200)),
    q(sb.from('surat').select('id,tahun,jenis,nomor_urut,akhiran,nomor,tanggal,status,alasan_batal,sumber,sumber_dana,perihal,paket_id,ttd_basah_pada,disetujui_oleh,pengambil:pegawai!surat_disetujui_oleh_fkey(nama),paket(nomor_paket,nama_paket)')
      .order('tahun', { ascending: false }).order('nomor_urut', { ascending: false }).order('akhiran').limit(300))]);
  const opsi = (arr, v) => arr.map(([a, b]) => `<option value="${esc(a)}" ${a === (v ?? '') ? 'selected' : ''}>${esc(b)}</option>`).join('');
  isi.innerHTML = `${judulHalaman('Ambil nomor dokumen', [['', 'Ambil nomor']])}${ambilNotis()}
   ${kotak('Ambil nomor', `<p class="kecil">Untuk dokumen yang naskahnya dibuat di luar sistem. Tanggal selalu hari ini, jadi ambil nomor pada hari kejadiannya.</p>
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
    const daftar = untuk() === 'APBD' ? JENIS_APBD : JENIS_BLUD;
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
  const bisa = punya('pengadministrasi') || punya('admin');
  $('#isi').innerHTML = `${judulHalaman('Tanda tangan basah', [['', 'Tanda tangan basah']])}
   <p class="kecil">Surat yang sudah disetujui di sistem tetapi kertasnya belum ditandatangani. Batasnya 5 hari kerja sejak disetujui dan sebelum BAST.
   ${bisa ? 'Setelah kertas kembali bertanda tangan, isi tanggalnya lalu tekan <b>Catat</b>.' : 'Pencatatan dilakukan Pengadministrasi; halaman ini untuk memantau.'}</p>
   ${kotak(`Belum ditandatangani (${data.length})`, data.length ? `<div class="tabel-gulir"><table><tr><th>Nomor</th><th>Jenis</th><th>Tanggal</th><th>Batas</th>${bisa ? '<th>Tanggal TTD</th>' : ''}</tr>${data.map(s => `<tr><td>${s.sumber === 'luar' ? esc(s.nomor) : `<a href="#/s/${s.id}">${esc(s.nomor)}</a>`}</td><td>${esc(NAMA_SURAT[s.jenis])}</td><td>${tgl(s.tanggal)}</td>
   <td>${s.terlambat ? '<span class="label merah">terlambat</span> ' : ''}${tgl(s.batas_ttd_basah)}</td>${bisa ? `<td><input type="date" data-s="${s.id}" style="width:160px"> <button data-catat="${s.id}">Catat</button></td>` : ''}</tr>`).join('')}</table></div>` : '<p class="kecil">Tidak ada. Semua surat sudah ditandatangani.</p>')}`;
  $('#isi').querySelectorAll('[data-catat]').forEach(b => b.onclick = async () => {
    const t = $(`[data-s="${b.dataset.catat}"]`).value; if (!t) return pesan('Isi tanggal tanda tangan.', true);
    await rpc('catat_ttd_basah', { p_surat: b.dataset.catat, p_tanggal: t }); pesan('Tercatat.'); halamanTtd();
  });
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
    <p class="kecil">Pastikan orangnya benar pegawai dan Gmail-nya benar miliknya. Siapa pun yang punya tautan web bisa mengisi nama orang lain. Persetujuan hanya memberi peran Pemohon.</p>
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
   <p class="kecil">Arahkan kursor ke label peran untuk melihat siapa yang menambahkannya dan kapan. Peran yang diakhiri tetap tersimpan sebagai riwayat.</p>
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
