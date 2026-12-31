/* Kartu "Langkah Anda sekarang" dan halaman cetak semua dokumen (versi 22, 30 Des 2026; masukan No. 68, 72, 74).
   Dimuat sebelum aplikasi.js dan memakai alat bantu di sana. */
'use strict';

// ---------- langkah pada halaman paket ----------
const LANGKAH_PAKET = ['Survei harga', 'Tetapkan harga', 'Metode & RUP', 'Periksa kiriman PPK', 'Pesan', 'Barang atau jasa diterima', 'Terbitkan dokumen', 'Cetak & tanda tangan'];
const LANGKAH_PENDEK = ['Survei', 'Harga', 'Metode & RUP', 'Periksa PP', 'Pesan', 'Terima', 'Dokumen', 'Cetak'];
// Jejak satu baris di dalam kartu langkah (v23); kini = 9 berarti semua langkah selesai
const jejakTipis = kini => `<ol class="jejak-tipis">${LANGKAH_PENDEK.map((n, i) => `<li class="${i + 1 < kini ? 'sudah' : i + 1 === kini ? 'kini' : ''}" title="${esc(LANGKAH_PAKET[i])}" ${i + 1 === kini ? 'aria-current="step"' : ''}><span>${i + 1 < kini ? '✓ ' : ''}${n}</span></li>`).join('')}</ol>${kini <= 8 ? `<p class="jejak-hp">Langkah ${kini} dari 8</p>` : ''}`;
const JUDUL_LANGKAH = ['Survei harga', 'Tetapkan harga', 'Metode, kode RUP, dan penilaian PPK', 'Periksa kiriman PPK'];
const tabelTtd = surat => !surat.length ? '' : `<div class="tabel-gulir"><table><tr><th>Surat</th><th>Nomor</th><th>Tanggal tanda tangan di kertas</th></tr>${surat.map(s => `<tr><td>${esc(NAMA_SURAT[s.jenis])}</td><td><a href="#/s/${s.id}">${esc(s.nomor)}</a></td><td>${isianTtd(s)}</td></tr>`).join('')}</table></div>`;

// Tahap sebelum pesanan. Aturannya tetap dijaga di basis data.
function langkahAwal(k, { daftarUlang, diPp, hargaTetap, surat, lihatHps, surveiKurang = [] }) {
  const u = daftarUlang.find(x => !['disetujui', 'dikembalikan_ppk'].includes(x.status));
  if (u) return { no: 2, peran: [u.status.replace('menunggu_', '')], giliran: u.giliran, ulang: true, judul: 'Persetujuan ulang harga', apa: 'Harga hasil survei melebihi nilai yang disetujui KPA, jadi perlu disetujui lagi.', cek: u.giliran ? ['Baca catatan pengajuan kembali.', 'Bandingkan harga semula dengan harga hasil survei.'] : [] };
  if (k.status === 'dikirim_ke_pp') { const s = surat.find(x => x.jenis === 'surat_ppk_pp' && x.status === 'terbit');
    return { no: 4, peran: ['pp'], judul: 'Periksa kiriman PPK', apa: 'Kalau semuanya sesuai, Anda langsung lanjut ke pesanan.', cek: ['Nama, jumlah, dan spesifikasi barang.', 'Harga yang ditetapkan PPK.', 'Metode dan kode RUP.', ...(s ? [`Isi <a href="#/s/${s.id}">Surat PPK ${esc(s.nomor)}</a>.`] : [])] }; }
  if (diPp) return { no: 1, peran: ['pp', 'tenaga_pendukung_pp'], judul: 'Survei harga', apa: `Permintaan PPK: ${esc(k.bantuan_pp_catatan)}`, cek: ['Pilih hasil cek INAPROC.', 'Isi 3 sampai 5 harga untuk setiap barang.', 'Pilih usulan metode, lalu tekan Simpan & kirim hasil.'] };
  const kembali = k.status === 'dikembalikan_ke_ppk' && k.catatan_reviu_pp ? `Paket dikembalikan dengan catatan: <b>${esc(k.catatan_reviu_pp)}</b>` : '';
  if (!k.hasil_cek_katalog) return { no: 1, peran: ['ppk'], judul: 'Mulai survei harga', ...(S.isiSendiri === k.id ? { apa: 'Anda memilih mengisi survei sendiri.', cek: ['Hasil cek INAPROC.', '3 sampai 5 harga untuk setiap barang.'] } : { apa: 'Pilih salah satu: minta PP menyurvei, atau isi sendiri.', cek: [] }) };
  if (!lihatHps) return { no: 2, peran: ['ppk'], judul: 'PPK menyiapkan paket', apa: '', cek: [] };
  if (surveiKurang.length) { const nama = d => esc(d.map(g => g.i.nama).join(', ')), kosong = surveiKurang.filter(g => !g.tinggalSimpan), ikut = surveiKurang.filter(g => g.tinggalSimpan);
    return { no: 1, peran: ['ppk'], judul: 'Lengkapi survei harga', apa: `${kembali ? kembali + '<br>' : ''}Harga baru bisa ditetapkan setelah survei setiap barang lengkap.`,
      cek: [...(kosong.length ? [`Belum punya 3 harga: ${nama(kosong)}. Isi di bawah, atau tulis alasannya. Bisa juga minta PP menyurvei lagi.`] : []), ...(ikut.length ? [`${nama(ikut)} memakai survei barang yang sama. Cukup tekan Simpan hasil cek.`] : [])] }; }
  if (!hargaTetap) return { no: 2, peran: ['ppk'], judul: 'Tetapkan harga', apa: kembali || 'Survei harga sudah selesai. Harga usulan sudah terisi dan boleh Anda ubah.', cek: ['Hasil survei harga, di kotak "1. Survei harga" di bawah.', 'Harga setiap barang masuk akal.', 'Total tidak melebihi nilai yang disetujui KPA.'] };
  return { no: 3, peran: ['ppk'], judul: 'Lengkapi metode dan kode RUP, lalu kirim ke PP', apa: kembali || 'Ini langkah terakhir Anda sebelum paket dikerjakan PP.', cek: ['Metode dan jenis belanja.', 'Kode RUP.', 'Penilaian tertulis PPK.', 'Spesifikasi setiap barang.'], buka: kembali ? [[2, 'Ubah harga'], [1, 'Ubah survei harga']] : null };
}
const giliranSaya = l => l.giliran ?? l.peran.some(punya);
const sebutPeran = p => pelaku(p.filter(x => x !== 'admin'));
function kartuLangkah(daftar) {
  if (!daftar.length) return `<section class="kartu langkah-kini selesai"><h2>Paket ini sudah selesai</h2><p>Semua dokumen sudah terbit dan bertanda tangan. Kelengkapan berkas pembayarannya ada di tab Pembayaran.</p>${jejakTipis(9)}</section>`;
  const milik = daftar.filter(giliranSaya), l = milik.find(x => !x.terhalang) || milik[0] || daftar[0], ya = milik.includes(l), lain = daftar.filter(x => x !== l && !giliranSaya(x));
  const terhalang = ya && l.terhalang;
  return `<section class="kartu langkah-kini ${ya && !terhalang ? '' : 'tunggu'}"><p class="lk-atas">${ya ? terhalang ? 'Menunggu tanda tangan dicatat' : l.atas || 'Langkah Anda sekarang' : `Sekarang menunggu ${esc(l.menunggu || sebutPeran(l.peran))}`}</p>
    <h2>${esc(l.judul)}${l.kontrak && daftar.some(x => x.kontrak && x.kontrak !== l.kontrak) ? ` <span class="kecil">${esc(l.kontrak.nomor)}</span>` : ''}</h2>${ya || l.info ? `<p>${ya ? l.apa : l.info}</p>` : ''}
    ${ya && l.cek?.length ? `<p class="lk-cek">Yang perlu dicek:</p><ul>${l.cek.map(c => `<li>${c}</li>`).join('')}</ul>` : ''}
    ${ya && l.tab ? `<button type="button" class="tombol" data-ke-tab="${l.tab}">Buka suratnya</button>` : ''}
    ${ya && l.cetak ? `<a class="tombol besar" href="#/cetak/${l.cetak}">Cetak semua dokumen</a>` : ''}
    ${ya && l.buka ? `<div class="baris-tombol">${l.buka.map(([n, t]) => `<button type="button" class="tombol" data-buka="${n}">${t}</button>`).join('')}</div>` : ''}
    ${ya ? '' : '<p class="kecil">Belum ada yang perlu Anda kerjakan di paket ini.</p>'}
    ${ya && lain.length ? `<p class="kecil">Yang juga masih berjalan: ${lain.map(x => `${esc(x.judul)} (${esc(x.menunggu || sebutPeran(x.peran))})`).join('; ')}.</p>` : ''}${l.alur || ''}${jejakTipis(l.no)}</section>`;
}
// Langkah yang sedang dikerjakan ditaruh paling atas, yang sudah selesai dilipat, yang belum sampai disembunyikan
function susunLangkah(kini, giliran, lihatHps) {
  const lipat = $('#langkah-lain'); lipat.innerHTML = '';
  if (!lihatHps) { lipat.innerHTML = '<p class="kecil">Survei harga, HPS, dan penilaian PPK hanya ditampilkan kepada pejabat yang memprosesnya.</p>'; }
  document.querySelectorAll('#gudang-langkah > [data-tahap]').forEach(t => {
    const n = +t.dataset.tahap;
    if (!lihatHps || n > kini || !t.textContent.trim()) return;
    if (n === kini && giliran) return $('#langkah-aktif').append(t);
    const d = document.createElement('details'); d.className = 'kartu lipat'; d.innerHTML = `<summary><b>${n < kini ? '✓ ' : ''}${n}. ${JUDUL_LANGKAH[n - 1]}</b> <span class="kecil">${n < kini ? 'sudah selesai, buka untuk melihat' : 'sedang dikerjakan'}</span></summary>`;
    d.dataset.lipat = n; d.open = !!(t.dataset.drafPulih || $('[data-draf-pulih]', t)); // ada isian yang belum disimpan
    d.append(t); lipat.append(d);
  });
  document.querySelectorAll('[data-ke-tab]').forEach(b => { b.onclick = () => { $('#tab-' + b.dataset.keTab).click(); $('#tab-' + b.dataset.keTab).scrollIntoView({ block: 'start' }); }; });
  document.querySelectorAll('[data-buka]').forEach(b => { b.onclick = () => { const d = $(`[data-lipat="${b.dataset.buka}"]`); if (d) { if ($('#isi-proses').hidden) $('#tab-proses').click(); d.open = true; d.scrollIntoView({ block: 'start' }); } }; });
}

// ---------- checklist pembayaran ----------
const JENIS_BA = [[/^Berita Acara Hasil Pemeriksaan PPK/, ['bahp']], [/^Berita Acara Serah Terima PPK dengan Penyedia$/, ['bast']], [/^Berita Acara Serah Terima PPK kepada KPA$/, ['bast_kpa']], [/^Berita Acara Hasil Pemeriksaan dan Berita Acara Serah Terima$/, ['bahp', 'bast']], [/^Berita Acara Penyelesaian Pekerjaan dari PPK/, ['bapp']]];
// BAST pesanan INAPROC tidak punya surat di SAPI, jadi dibaca dari catatan penerimaannya
const bastInaproc = kontrak => kontrak.filter(c => c.bentuk === 'inaproc' && c.status !== 'batal').flatMap(c => c.pemeriksaan.filter(x => x.status === 'diterima' && x.bast_nomor).map(x => ({ jenis: 'bast', status: 'terbit', nomor: x.bast_nomor, ttd_basah_pada: x.bast_tanggal, inaproc: true })));
const baTerbit = (uraian, surat) => { const j = JENIS_BA.find(([r]) => r.test(uraian)); if (!j) return []; const s = surat.filter(x => x.status === 'terbit' && j[1].includes(x.jenis)); return j[1].every(a => s.some(x => x.jenis === a)) ? s : []; };
function lembarChecklist(nomor, tanggal, daftar, kp, nilai, ada = () => false, kelas = '') {
  return `<div class="surat ${kelas}">${KOP}
     <p class="tengah"><b>LAMPIRAN NOTA DINAS NOMOR ${esc(nomor)} TANGGAL ${esc(tgl(tanggal).toUpperCase())}<br>DAFTAR KELENGKAPAN DOKUMEN PENGAJUAN PEMBAYARAN</b></p>
     <table class="tanpa-garis identitas"><tr><td>Paket</td><td>: ${esc(kp.nomor_paket)} ${esc(kp.nama_paket)}</td></tr>
     <tr><td>Jenis belanja</td><td>: ${esc(NAMA_JENIS_BELANJA[kp.jenis_belanja] || '-')}</td></tr><tr><td>Nilai</td><td>: ${rp(nilai)}</td></tr></table>
     <table class="rincian"><tr><th style="width:28px">No</th><th>Dokumen dan dasar</th><th style="width:44px">Ada</th><th style="width:44px">Tidak ada</th><th style="width:120px">Catatan</th></tr>
     ${daftar.map((z, n) => `<tr><td class="tengah">${n + 1}</td><td>${esc(z.uraian)}${z.berlaku == null && z.keterangan ? ` <i>(${esc(z.keterangan.charAt(0).toLowerCase() + z.keterangan.slice(1))}; coret bila tidak berlaku)</i>` : ''}<br><span class="kecil-cetak">Dasar: ${esc(z.dasar)}</span></td><td class="tengah">${ada(z) ? '✓' : ''}</td><td></td><td></td></tr>`).join('')}</table>
     <p class="kecil-cetak">Daftar ini sesuai Lampiran I SE Sekretaris Daerah Provinsi DKI Jakarta Nomor 84/SE/2019.</p>
     <p><b>Serah terima dokumen</b></p>
     <table class="rincian serah"><tr><th style="width:28px">No</th><th>Tahap</th><th>Nama</th><th style="width:110px">Tanggal</th><th style="width:110px">Tanda tangan</th></tr>
     <tr><td class="tengah">1</td><td>Diserahkan oleh Pengadaan/PPTK</td><td></td><td></td><td></td></tr>
     <tr><td class="tengah">2</td><td>Diterima Verifikator</td><td></td><td></td><td></td></tr>
     <tr><td class="tengah">3</td><td>Diterima Bendahara</td><td></td><td></td><td></td></tr></table></div>`;
}

// ---------- cetak semua dokumen satu pesanan ----------
// Empat foto per halaman, dengan nama barangnya
const naskahDokumentasi = (c, foto) => Array.from({ length: Math.max(1, Math.ceil(foto.length / 4)) }, (_, h) => lembarFoto(c, foto.slice(h * 4, h * 4 + 4), h)).join('');
async function ambilFotoBarang(c) {
  const ember = sb.storage.from(EMBER), { data } = await ember.list(c.id, { limit: 1000, sortBy: { column: 'name', order: 'asc' } }), urut = [...c.kontrak_item].sort((a, b) => a.item.urut - b.item.urut).map(x => x.id);
  const foto = (data || []).filter(b => fotoUntuk(b.name)).sort((a, b) => urut.indexOf(fotoUntuk(a.name)) - urut.indexOf(fotoUntuk(b.name))); if (!foto.length) return [];
  const { data: url } = await ember.createSignedUrls(foto.map(b => `${c.id}/${b.name}`), 3600);
  return foto.map((b, i) => ({ url: url?.[i]?.signedUrl, nama: c.kontrak_item.find(x => x.id === fotoUntuk(b.name))?.item.nama || '' })).filter(x => x.url);
}
const lembarFoto = (c, foto, h) => `<div class="surat">${KOP}<p class="tengah"><b>DOKUMENTASI KEGIATAN</b>${h ? '<br>(lanjutan)' : ''}</p>
  <table class="tanpa-garis identitas"><tr><td>Pekerjaan</td><td>: ${esc(c.paket.mata_anggaran.pekerjaan)}</td></tr><tr><td>Nomor kontrak</td><td>: ${esc(NAMA_BENTUK[c.bentuk])} ${esc(c.nomor)}, ${tgl(c.tanggal)}</td></tr><tr><td>Penyedia</td><td>: ${esc(c.penyedia.nama)}</td></tr></table>
  <div class="kotak-foto">${[0, 1, 2, 3].map(n => `<div>${foto[n] ? `<img src="${esc(foto[n].url)}" alt="Foto dokumentasi ${n + 1}">${foto[n].nama ? `<span>${esc(foto[n].nama)}</span>` : ''}` : ''}</div>`).join('')}</div></div>`;
// Lembar dokumentasi satu pesanan, dibuka dari Kertas Kerja atau halaman paket (masukan No. 97)
async function halamanDokumentasi(id) {
  const isi = $('#isi'); isi.innerHTML = '<p class="sedang-muat">Memuat…</p>';
  const nomorIni = giliranHalaman, c = pejabat() && /^[0-9a-f-]{36}$/.test(id || '') ? await ambilKontrak(id) : null;
  if (!c || c.status === 'batal') { isi.innerHTML = judulHalaman('Dokumentasi kegiatan') + '<p>Pesanan tidak ditemukan, sudah dibatalkan, atau Anda tidak berhak melihatnya.</p>'; return; }
  const ember = sb.storage.from(EMBER), [foto, { data: semua }] = await Promise.all([ambilFotoBarang(c), ember.list(c.id, { limit: 1000, sortBy: { column: 'name', order: 'asc' } })]);
  if (nomorIni !== giliranHalaman) return;
  const berkas = (semua || []).filter(b => !fotoUntuk(b.name));
  isi.innerHTML = `${bilahCetak('Dokumentasi kegiatan', c.paket_id, `<section class="kartu"><p>${esc(NAMA_BENTUK[c.bentuk])} <b>${esc(c.nomor)}</b> · ${esc(c.penyedia.nama)}</p>
    <p class="kecil">${foto.length ? `${foto.length} foto barang yang diunggah Tim Pemeriksa.` : 'Tim Pemeriksa belum mengunggah foto barang.'}</p>
    ${berkas.length ? `<h4>Berkas pesanan ini</h4><p class="kecil">Surat jalan, nota, dan berkas yang sudah ditandatangani, termasuk BAST bila sudah diunggah.</p><ul>${berkas.map(b => `<li><button type="button" class="tautan" data-berkas-ini="${esc(b.name)}">${esc(judulBerkas(b.name))}</button> <span class="kecil">${tgl(b.created_at)}</span></li>`).join('')}</ul>` : ''}</section>`)}${foto.length ? naskahDokumentasi(c, foto) : ''}`;
  isi.querySelectorAll('[data-berkas-ini]').forEach(b => { b.onclick = () => bukaBerkas(`${c.id}/${b.dataset.berkasIni}`); });
  document.title = `Dokumentasi ${c.nomor}`.replace(/[\\/:*?"<>|]+/g, '-');
}
async function halamanCetak(id) {
  const isi = $('#isi'); isi.innerHTML = '<p>Menyiapkan dokumen…</p>';
  const c = pejabat() ? await ambilKontrak(id) : null;
  if (!c || c.status === 'batal') { isi.innerHTML = judulHalaman('Cetak semua dokumen') + '<p>Pesanan tidak ditemukan, sudah dibatalkan, atau Anda tidak berhak melihatnya.</p>'; return; }
  const k = c.paket, paket = [k.id, k.induk_paket_id, ...k.asal.map(a => a.id)].filter(Boolean);
  const [surat, syarat, nilaiPaket] = await Promise.all([q(sb.from('surat').select('*').in('paket_id', paket).eq('status', 'terbit').order('nomor_urut').order('akhiran')), rpc('checklist_pembayaran', { p_paket: k.id }), rpc('nilai_dokumen', { p_paket: k.id })]);
  const milik = surat.filter(s => !s.kontrak_id || s.kontrak_id === c.id), dari = j => milik.filter(s => s.jenis === j && s.sumber !== 'luar'), nota = dari('nota_dinas_pptk'), nilai = satu(c.penilaian_kinerja);
  const wajib = await rpc('dokumen_wajib', { p_kontrak: c.id }), adaBa = milik.some(s => ['bahp', 'bast', 'bapp'].includes(s.jenis));
  const dok = [], word = [];
  const tambah = (nama, html, s) => dok.push({ nama, html, ttd: s ? !!s.ttd_basah_pada : null });
  const suratnya = async j => { for (const s of dari(j)) { const n = await naskahSurat(s); tambah(`${NAMA_SURAT[j]} ${s.nomor}`, n.utama + n.lampiran, s); if (DOK_PENYEDIA.includes(j)) word.push({ nama: `${j.toUpperCase()} ${s.nomor}`, html: n.utama + n.lampiran }); } };
  for (const j of ['nota_dinas_pptk', 'surat_kpa_ppk', 'surat_ppk_pp', 'surat_pesanan', 'bahp']) await suratnya(j);
  if (perluBa(wajib)) { tambah('Surat permohonan penyedia (dicetak penyedia dengan kop usahanya)', naskahPermohonan(c)); word.push({ nama: 'Surat permohonan', html: naskahPermohonan(c) }); };
  for (const j of ['bast', 'bast_kpa', 'bast_pengurus_barang', 'bapp']) await suratnya(j);
  const fotoBarang = adaBa || c.status !== 'berjalan' ? await ambilFotoBarang(c) : [], foto = [...fotoBarang]; let noFoto = -1;
  if (adaBa || c.status !== 'berjalan') { noFoto = dok.length; tambah('Dokumentasi kegiatan', naskahDokumentasi(c, foto)); }
  if (nilai) tambah('Formulir evaluasi kinerja', naskahPenilaian(c, nilai));
  const daftar = syarat.filter(x => x.pihak === 'bendahara' && x.berlaku !== false);
  if (daftar.length && nota.length) tambah('Checklist kelengkapan pembayaran', lembarChecklist(nota[0].nomor, nota[0].tanggal, daftar, k, nilaiPaket, z => z.sudah || baTerbit(z.uraian, [...milik.filter(s => s.sumber !== 'luar'), ...(dari('bast').length ? [] : bastInaproc([c]))]).length > 0));
  const belumTerbit = perluBa(wajib) && c.status !== 'selesai' ? '<div class="notis kuning">Berita acaranya belum terbit semua karena barang belum selesai diperiksa atau PPK belum menerbitkan. Yang tampil di sini baru dokumen yang sudah ada.</div>' : '';
  const sudahTtd = dok.some(d => d.ttd);
  isi.innerHTML = `<div class="jangan-cetak">${judulHalaman('Cetak semua dokumen', [['#/p/' + k.id, 'Paket ' + k.nomor_paket], ['', 'Cetak semua dokumen']])}
    <section class="kartu sorot"><p>${esc(NAMA_BENTUK[c.bentuk])} <b>${esc(c.nomor)}</b> · ${esc(c.penyedia.nama)} · ${rp(c.nilai_total)}</p>${belumTerbit}
      <p class="kecil">Hilangkan centang pada dokumen yang tidak perlu dicetak.</p>
      <ul class="pilih-dok">${dok.map((d, n) => `<li><label class="centang"><input type="checkbox" data-n="${n}" checked> <span>${esc(d.nama)}${d.ttd ? ' <span class="label hijau">sudah ditandatangani</span>' : ''}</span></label></li>`).join('')}</ul>
      ${sudahTtd ? '<button type="button" class="kedua kecil-tombol" id="c-belum">Centang yang belum ditandatangani saja</button>' : ''}
      ${centangMeterai(dok.map(d => d.html).join(''))}
      ${noFoto >= 0 ? `<label>${fotoBarang.length ? `${fotoBarang.length} foto barang dari Tim Pemeriksa sudah masuk ke lembar dokumentasi. Tambah foto lain` : 'Foto dokumentasi'}, paling banyak 4 <span class="kecil">(boleh dikosongkan; foto ini hanya dipakai untuk cetakan ini dan tidak disimpan di SAPI)</span><input id="c-foto" type="file" accept="image/*" multiple></label>` : ''}
      <button class="besar" id="c-cetak">Cetak / simpan PDF</button> <a class="tombol kedua" href="#/p/${k.id}?tab=surat">Kembali ke paket</a></section>
    ${word.length ? kotak('Word untuk penyedia', `<p>Dokumen yang perlu ditandatangani penyedia.</p>${tombolWord(word)}${catatanWord}`) : ''}</div>
    <div class="berkas">${dok.map((d, n) => `<div class="dok" data-dok="${n}">${d.html}</div>`).join('')}</div>`;
  satukanPenutup(); pasangMeterai(); pasangWord(isi, word, c.penyedia.nama);
  document.title = `Dokumen ${c.nomor} · ${k.nomor_paket}`.replace(/[\\/:*?"<>|]+/g, '-');
  const atur = () => {
    isi.querySelectorAll('[data-n]').forEach(x => { $(`[data-dok="${x.dataset.n}"]`).hidden = !x.checked; });
    isi.querySelectorAll('.dok .surat').forEach(x => x.classList.remove('pertama')); $('.dok:not([hidden]) .surat')?.classList.add('pertama');
    $('#c-cetak').disabled = !isi.querySelector('[data-n]:checked');
  };
  isi.querySelectorAll('[data-n]').forEach(x => { x.onchange = atur; }); atur();
  if ($('#c-belum')) $('#c-belum').onclick = () => { isi.querySelectorAll('[data-n]').forEach(x => { x.checked = !dok[x.dataset.n].ttd; }); atur(); };
  if ($('#c-foto')) $('#c-foto').onchange = async e => {
    const berkas = [...e.target.files].filter(f => f.type.startsWith('image/')); foto.splice(fotoBarang.length).forEach(x => URL.revokeObjectURL(x.url)); berkas.slice(0, 4).forEach(f => foto.push({ url: URL.createObjectURL(f), nama: '' }));
    $(`[data-dok="${noFoto}"]`).innerHTML = naskahDokumentasi(c, foto); atur();
    if (berkas.length > 4) pesan('Yang dipakai hanya 4 foto pertama.', true);
  };
  $('#c-cetak').onclick = async () => { await Promise.all([...isi.querySelectorAll('.dok:not([hidden]) img')].map(g => g.decode().catch(() => { }))); print(); };
}
