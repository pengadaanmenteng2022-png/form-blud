/* Ambil nomor, satu renceng untuk pengadaan di luar SAPI, buku nomor, dan tanda tangan basah (versi 24, 31 Des 2026; masukan No. 77-79).
   Dimuat sebelum aplikasi.js dan memakai alat bantu di sana. Hak dan aturan nomor dijaga di basis data (0045). */
'use strict';

// Urutan dokumen dalam satu renceng; hurufnya mengikuti urutan ini (31a, 31b, dan seterusnya)
const URUT_RENCENG = ['usulan_anggaran', 'nota_dinas_pptk', 'surat_kpa_ppk', 'surat_ppk_pp', 'ba_hasil_pl', 'surat_pesanan', 'bahp', 'bast', 'bast_kpa', 'bast_pengurus_barang', 'bapp'];
const BA_RENCENG = ['bahp', 'bast', 'bast_kpa', 'bast_pengurus_barang', 'bapp'];
const KODE_RENCENG = { usulan_anggaran: 'PN.01.00', nota_dinas_pptk: 'PN.01.00', surat_kpa_ppk: 'PN.01.00', surat_ppk_pp: 'PN.01.01', ba_hasil_pl: 'PN.01.01' };
const dokumenRenceng = (dana, cara) => URUT_RENCENG.filter(j => (dana === 'APBD' || j !== 'usulan_anggaran') && (cara === 'pl' || !['ba_hasil_pl', 'surat_pesanan', 'bast'].includes(j)));

// Hari kerja: Sabtu, Minggu, dan tanggal merah dilewati, sama dengan generator BAST lama
const bukanHariKerja = (iso, libur) => [0, 6].includes(new Date(iso + 'T00:00:00Z').getUTCDay()) || libur.has(iso);
function geserHariKerja(iso, n, libur) {
  const d = new Date(iso + 'T00:00:00Z'), arah = n < 0 ? -1 : 1; let sisa = Math.abs(n), t = iso;
  while (sisa > 0) { d.setUTCDate(d.getUTCDate() + arah); t = d.toISOString().slice(0, 10); if (!bukanHariKerja(t, libur)) sisa--; }
  return t;
}
// Usulan tanggal dari surat pesanan: Surat PPK, Surat KPA, Nota Dinas, dan usulan anggaran mundur 1 sampai 4 hari kerja
function usulanTanggal({ sp, periksa, batas, dana }, libur) {
  if (!sp) return {};
  const ba = periksa || (dana === 'APBD' ? batas || geserHariKerja(sp, 1, libur) : geserHariKerja(sp, 5, libur)), mundur = n => geserHariKerja(sp, -n, libur);
  const t = { usulan_anggaran: mundur(4), nota_dinas_pptk: mundur(3), surat_kpa_ppk: mundur(2), surat_ppk_pp: mundur(1), ba_hasil_pl: sp, surat_pesanan: sp };
  BA_RENCENG.forEach(j => { t[j] = ba; });
  // Buku nomor berganti setiap tahun, jadi surat sebelum tahun itu dimajukan ke hari kerja pertamanya
  if (!MODE_UJI) { const awal = `${Math.max(+sp.slice(0, 4), 2027)}-01-01`; Object.keys(t).forEach(j => { if (t[j] < awal) t[j] = geserHariKerja(awal, 1, libur); }); }
  return t;
}

async function halamanNomor(paketId) {
  const isi = $('#isi');
  if (!bisaAmbilNomor()) { isi.innerHTML = judulHalaman('Ambil nomor dokumen', [['', 'Ambil nomor']]) + '<p>Halaman ini untuk Pengadministrasi, PP, dan PPK.</p>'; return; }
  isi.innerHTML = '<p>Memuat…</p>';
  const [paket, buku, hariLibur] = await Promise.all([
    q(sb.from('paket').select('id,nomor_paket,nama_paket,status,metode').in('status', STATUS_BOLEH_NOMOR).order('dibuat_pada', { ascending: false }).limit(200)),
    q(sb.from('surat').select('id,tahun,jenis,nomor_urut,akhiran,nomor,tanggal,tanggal_perkiraan,renceng_id,status,alasan_batal,sumber,sumber_dana,perihal,paket_id,ttd_basah_pada,disetujui_pada,disetujui_oleh,pesanan:isi->pesanan,pengambil:pegawai!surat_disetujui_oleh_fkey(nama),paket(nomor_paket,nama_paket)')
      .order('tahun', { ascending: false }).order('nomor_urut', { ascending: false }).order('akhiran').limit(500)),
    q(sb.from('hari_libur').select('tanggal'))]);
  const libur = new Set(hariLibur.map(h => h.tanggal)), ulang = () => halamanNomor(paketId);
  const opsi = (arr, v) => arr.map(([a, b]) => `<option value="${esc(a)}" ${a === (v ?? '') ? 'selected' : ''}>${esc(b)}</option>`).join('');
  const dariPaket = paket.some(p => p.id === paketId);
  const kartuRenceng = kotak('Satu renceng untuk pengadaan di luar SAPI', `<p class="kecil">Semua dokumen satu pengadaan mendapat satu nomor dengan huruf berbeda, misalnya 31a, 31b, dan seterusnya.</p>
    <div class="grid"><label>Anggaran <span class="wajib">*</span><select id="r-dana">${opsi([['', '(pilih)'], ['BLUD', 'BLUD, mulai dari Nota Dinas'], ['APBD', 'APBD, mulai dari usulan permohonan anggaran']])}</select></label>
    <label>Cara memesan<select id="r-cara">${opsi([['inaproc', 'INAPROC (nomor pesanan dari INAPROC)'], ['pl', 'Surat pesanan dibuat sendiri']])}</select></label></div>
    <div id="r-kotak-pdf"><label>PDF Surat Pesanan INAPROC <span class="kecil">dibaca di perangkat ini, tidak disimpan</span><input type="file" id="r-pdf" accept="application/pdf,.pdf"></label><div id="r-hasil"></div></div>
    <div class="grid"><label id="r-kotak-no">Nomor surat pesanan INAPROC <span class="wajib">*</span><input id="r-nomor" maxlength="60"></label>
    <label>Tanggal surat pesanan <span class="wajib">*</span><input type="date" id="r-sp"></label>
    <label>Tanggal barang selesai diperiksa <span class="kecil">kosongkan bila belum</span><input type="date" id="r-periksa" max="${isoHariIni()}"></label>
    <label>Penyedia<input id="r-penyedia" maxlength="200"></label>
    <label class="penuh">Nama pekerjaan <span class="wajib">*</span><input id="r-perihal" maxlength="300" placeholder="mis. Belanja Obat"></label></div>
    <div id="r-daftar"></div>`, 'Pengadministrasi / PP / PPK');
  const kartuSatuan = `<details class="kartu lipat" ${dariPaket ? 'open' : ''}><summary><b>Ambil satu nomor saja</b> <span class="kecil">untuk surat lain, SPK, atau BA Hasil Pengadaan Langsung</span></summary>
    <p class="kecil">Tanggalnya selalu hari ini. Surat Pesanan, BAHP, BAST, dan BAPP paket di SAPI sudah bernomor otomatis.</p>
    <div class="grid"><label>Untuk <span class="wajib">*</span><select id="n-paket">${opsi([['', '(pilih)'], ['APBD', 'Pengadaan APBD'], ...paket.map(p => [p.id, p.nomor_paket + ' · ' + p.nama_paket])], dariPaket ? paketId : '')}</select></label>
    <label>Jenis dokumen <span class="wajib">*</span><select id="n-jenis"></select></label>
    <label id="wadah-kode">Kode klasifikasi <span class="wajib">*</span><select id="n-kode">${opsi([['', '(pilih)'], ['PN.01.00', 'PN.01.00 · Rencana dan kebutuhan'], ['PN.01.01', 'PN.01.01 · Persiapan dan pemilihan'], ['PN.01.02', 'PN.01.02 · Kontrak dan serah terima']])}</select></label>
    <label class="penuh">Perihal <span class="wajib">*</span><input id="n-perihal" maxlength="300" placeholder="mis. Belanja ATK, CV Contoh"></label></div>
    <button id="n-ambil">Ambil nomor</button></details>`;
  isi.innerHTML = `${judulHalaman('Ambil nomor dokumen', [['', 'Ambil nomor']])}${ambilNotis()}
   ${dariPaket ? kartuSatuan + kartuRenceng : kartuRenceng + kartuSatuan}<div id="r-ada"></div>
   ${kotak('Buku nomor', `<label>Cari<input id="n-cari" placeholder="nomor, perihal, paket, atau nama pengambil"></label><div id="n-buku"></div>`)}`;

  // ----- renceng baru -----
  const v = s => $(s).value.trim(), diubah = new Map(); let batas = '', lepas = new Set(['ba_hasil_pl']);
  const gambarDaftar = () => {
    const dana = v('#r-dana'), cara = v('#r-cara'), sp = v('#r-sp'), periksa = v('#r-periksa');
    $('#r-kotak-pdf').hidden = $('#r-kotak-no').hidden = cara === 'pl';
    if (!dana || !sp) { $('#r-daftar').innerHTML = '<p class="kecil">Daftar dokumen dan tanggalnya muncul setelah anggaran dan tanggal surat pesanan terisi.</p>'; return; }
    if (!MODE_UJI && sp < '2027-01-01') { $('#r-daftar').innerHTML = '<div class="notis kuning">Surat pesanan tahun 2026 memakai nomor dari buku register lama. Buku nomor SAPI mulai tahun 2027.</div>'; return; }
    const usul = usulanTanggal({ sp, periksa, batas, dana }, libur); let n = 0;
    $('#r-daftar').innerHTML = `<table class="tabel-kartu"><thead><tr><th style="width:52px">Ambil</th><th>Dokumen</th><th>Huruf</th><th>Tanggal dokumen</th><th></th></tr></thead><tbody>${dokumenRenceng(dana, cara).map(j => {
      const ambil = !lepas.has(j), t = diubah.get(j) || usul[j], kira = t > isoHariIni() || (BA_RENCENG.includes(j) && !periksa && !diubah.has(j)); if (ambil) n++;
      return `<tr data-j="${j}" data-kira="${kira ? 1 : ''}"><td data-label="Ambil"><input type="checkbox" ${ambil ? 'checked' : ''} aria-label="Ambil nomor ${esc(NAMA_SURAT[j])}"></td><td data-label="Dokumen">${esc(NAMA_SURAT[j])}</td><td data-label="Huruf">${ambil ? `<b>${String.fromCharCode(96 + n)}</b>` : '-'}</td>
        <td data-label="Tanggal"><input type="date" value="${t}" ${ambil ? '' : 'disabled'} aria-label="Tanggal ${esc(NAMA_SURAT[j])}"></td>
        <td>${!ambil ? '' : (kira ? '<span class="label kuning">perkiraan</span> ' : '') + (bukanHariKerja(t, libur) ? '<span class="label merah">hari libur</span>' : '')}</td></tr>`; }).join('')}</tbody></table>
      <details class="jelas"><summary>Dari mana tanggalnya</summary><div>Dihitung seperti generator BAST lama: Surat PPK, Surat KPA, ${dana === 'APBD' ? 'Nota Dinas, dan usulan anggaran mundur 1, 2, 3, dan 4' : 'dan Nota Dinas mundur 1, 2, dan 3'} hari kerja dari tanggal surat pesanan. Berita acara memakai tanggal selesai diperiksa. Bila belum ada, tanggalnya perkiraan dan bisa dipastikan nanti di bawah.${cara === 'pl' ? '' : ' Surat pesanan dan BAST penyedia dari INAPROC sudah punya nomor sendiri, jadi tidak ikut diambilkan nomor.'} Hari nomor ini diambil tetap tercatat di buku nomor.</div></details>
      <p><label class="centang"><input type="checkbox" id="r-yakin"> <span>Tanggal yang tidak ditandai perkiraan sudah saya cocokkan dengan kejadian sebenarnya.</span></label></p>
      <button id="r-ambil" class="besar" ${n ? '' : 'disabled'}>Ambil ${n} nomor sekaligus</button>`;
    $('#r-daftar').querySelectorAll('[data-j]').forEach(tr => {
      const j = tr.dataset.j;
      $('[type=checkbox]', tr).onchange = e => { e.target.checked ? lepas.delete(j) : lepas.add(j); gambarDaftar(); };
      $('[type=date]', tr).onchange = e => { e.target.value ? diubah.set(j, e.target.value) : diubah.delete(j); gambarDaftar(); };
    });
    tekan($('#r-ambil'), ambilRenceng);
  };
  const ambilRenceng = async () => {
    const cara = v('#r-cara'), perihal = v('#r-perihal'), no = cara === 'pl' ? '' : v('#r-nomor');
    if (cara !== 'pl' && !no) return pesan('Isi nomor surat pesanan INAPROC, atau pilih PDF-nya.', true);
    if (!perihal) return pesan('Isi nama pekerjaan.', true);
    const dok = [...$('#r-daftar').querySelectorAll('[data-j]')].filter(tr => $('[type=checkbox]', tr).checked).map(tr => ({ jenis: tr.dataset.j, tanggal: $('[type=date]', tr).value, perkiraan: !!tr.dataset.kira }));
    const urut = dok.find((d, i) => i && d.tanggal < dok[i - 1].tanggal);
    if (urut) return pesan(`Tanggal ${NAMA_SURAT[urut.jenis]} lebih awal daripada dokumen sebelumnya. Periksa lagi tanggalnya.`, true);
    if (!$('#r-yakin').checked) return pesan('Cocokkan dulu tanggalnya, lalu centang pernyataan di atas tombol.', true);
    if (!confirm(`Ambil ${dok.length} nomor untuk ${perihal}?`)) return;
    const hasil = await rpc('ambil_nomor_renceng', { p_dana: v('#r-dana'), p_perihal: perihal, p_dokumen: dok, p_pesanan: { nomor: no, tanggal: v('#r-sp'), penyedia: v('#r-penyedia') } });
    setNotis(`Nomor dasar <b class="nomor-besar">${esc(hasil[0].nomor.match(/^\d+/)[0])}</b> untuk ${esc(perihal)}:<br>${hasil.map(h => `<b>${esc(h.nomor)}</b> ${esc(NAMA_SURAT[h.jenis])}, ${tgl(h.tanggal)}${h.tanggal_perkiraan ? ' (perkiraan)' : ''}`).join('<br>')}<br><span class="kecil">Generator BAST lama selalu mencetak huruf a untuk BAHP, b untuk BAST, dan seterusnya. Sesuaikan huruf di hasil cetaknya dengan daftar ini.</span>`);
    await ulang(); window.scrollTo(0, 0);
  };
  ['#r-dana', '#r-cara'].forEach(s => { $(s).onchange = gambarDaftar; });
  // Tanggal pesanan atau pemeriksaan berubah: usulan dihitung ulang dari awal
  $('#r-sp').onchange = () => { batas = ''; diubah.clear(); gambarDaftar(); };
  $('#r-periksa').onchange = () => { BA_RENCENG.forEach(j => diubah.delete(j)); gambarDaftar(); };
  $('#r-pdf').onchange = async e => {
    const berkas = e.target.files[0], hasil = $('#r-hasil'); if (!berkas) return;
    hasil.innerHTML = '<p>Membaca PDF…</p>';
    let pdf; try { pdf = await bacaPdfPesanan(berkas); } catch (x) { hasil.innerHTML = `<div class="notis merah">${esc(x.message || 'PDF gagal dibaca.')} Datanya tetap bisa diisi sendiri di bawah.</div>`; return; }
    $('#r-nomor').value = pdf.nomor; $('#r-sp').value = pdf.tanggal; $('#r-penyedia').value = pdf.penyedia.nama; batas = pdf.batas || ''; diubah.clear();
    const kurang = [!pdf.nomor && 'nomor pesanan', !pdf.tanggal && 'tanggal pesanan', !pdf.penyedia.nama && 'penyedia'].filter(Boolean);
    hasil.innerHTML = `<div class="notis ${kurang.length ? 'kuning' : 'hijau'}"><b>${kurang.length ? 'PDF terbaca sebagian.' : 'PDF terbaca.'}</b> ${esc(pdf.nomor)}${pdf.tanggal ? `, tanggal ${tgl(pdf.tanggal)}` : ''}${pdf.batas ? `, barang diminta tiba paling lambat ${tgl(pdf.batas)}` : ''}. ${kurang.length ? `Isi sendiri: ${kurang.join(', ')}.` : 'Isi nama pekerjaan dan periksa tanggalnya.'}</div>`;
    gambarDaftar();
  };
  gambarDaftar();

  // ----- renceng yang sudah ada -----
  const renceng = new Map(); buku.filter(s => s.renceng_id).forEach(s => { if (!renceng.has(s.renceng_id)) renceng.set(s.renceng_id, []); renceng.get(s.renceng_id).push(s); });
  const bisaUbahTgl = s => s.status === 'terbit' && !s.ttd_basah_pada;
  if (renceng.size) $('#r-ada').innerHTML = kotak('Renceng yang sudah diambil', [...renceng].map(([id, dok]) => {
    const terbit = dok.filter(s => s.status === 'terbit'), kira = terbit.filter(s => s.tanggal_perkiraan).length, p = dok[0].pesanan || {}, tambah = URUT_RENCENG.filter(j => (dok[0].sumber_dana === 'APBD' || j !== 'usulan_anggaran') && !terbit.some(s => s.jenis === j));
    return `<details class="lipat renceng" data-r="${id}"><summary><b>${dok[0].nomor_urut}</b> · ${esc(dok[0].perihal)} <span class="kecil">${esc(dok[0].sumber_dana)}${p.penyedia ? ' · ' + esc(p.penyedia) : ''} · ${terbit.length} dokumen</span> ${!terbit.length ? '<span class="label merah">batal</span>' : kira ? `<span class="label kuning">${kira} tanggal perlu dipastikan</span>` : ''}</summary>
      ${p.nomor ? `<p class="kecil">Surat pesanan INAPROC ${esc(p.nomor)}, ${tgl(p.tanggal)}.</p>` : ''}
      <table class="tabel-kartu"><thead><tr><th>Nomor</th><th>Dokumen</th><th>Tanggal dokumen</th><th></th></tr></thead><tbody>${dok.map(s => `<tr><td data-label="Nomor"><b>${esc(s.nomor)}</b></td><td data-label="Dokumen">${esc(NAMA_SURAT[s.jenis])}</td>
        <td data-label="Tanggal">${bisaUbahTgl(s) ? `<input type="date" data-t="${s.id}" data-jenis="${s.jenis}" data-lama="${s.tanggal}" data-kira="${s.tanggal_perkiraan ? 1 : ''}" value="${s.tanggal}" aria-label="Tanggal ${esc(s.nomor)}">` : tgl(s.tanggal)}</td>
        <td>${s.status === 'batal' ? '<span class="label merah">batal</span>' : s.ttd_basah_pada ? `<span class="label hijau">ditandatangani ${tgl(s.ttd_basah_pada)}</span>` : s.tanggal_perkiraan ? '<span class="label kuning">perkiraan</span>' : ''}</td></tr>`).join('')}</tbody></table>
      ${terbit.length ? `<div class="baris-tombol">${terbit.some(bisaUbahTgl) ? '<button data-simpan>Simpan tanggal</button>' : ''}${terbit.some(s => s.ttd_basah_pada) ? '' : '<button class="kedua" data-batal-semua>Batalkan satu renceng</button>'}</div>
      ${tambah.length ? `<details class="jelas"><summary>Tambah dokumen ke renceng ini</summary><div class="grid"><label>Dokumen<select data-tambah>${opsi(tambah.map(j => [j, NAMA_SURAT[j]]), tambah[0])}</select></label><label>Tanggal dokumen<input type="date" data-tambah-tgl value="${isoHariIni()}"></label></div><button class="kedua" data-tambah-ok>Ambil nomornya</button></details>` : ''}` : ''}</details>`; }).join(''));
  isi.querySelectorAll('[data-r]').forEach(k => {
    const id = k.dataset.r, dok = renceng.get(id), masukan = [...k.querySelectorAll('[data-t]')];
    // Berita acara biasanya sehari, jadi yang masih perkiraan ikut berubah bersama
    masukan.forEach(i => { i.onchange = () => { if (!i.value || !i.dataset.kira) return; i.dataset.pasti = 1; if (BA_RENCENG.includes(i.dataset.jenis)) masukan.filter(x => x !== i && x.dataset.kira && !x.dataset.pasti && BA_RENCENG.includes(x.dataset.jenis)).forEach(x => { x.value = i.value; }); }; });
    if ($('[data-simpan]', k)) tekan($('[data-simpan]', k), async () => {
      if (masukan.some(i => !i.value)) return pesan('Tanggal dokumen tidak boleh kosong.', true);
      const kirim = masukan.filter(i => i.value !== i.dataset.lama || (i.dataset.kira && i.value <= isoHariIni()));
      if (!kirim.length) return pesan('Belum ada tanggal yang berubah.', true);
      if (!confirm(`Simpan tanggal ${kirim.length} dokumen? Pastikan sesuai dengan kejadian sebenarnya.`)) return;
      await rpc('tetapkan_tanggal_renceng', { p_renceng: id, p_tanggal: Object.fromEntries(kirim.map(i => [i.dataset.t, i.value])) });
      setNotis(`✓ Tanggal ${kirim.length} dokumen pada nomor ${dok[0].nomor_urut} sudah disimpan.`); await ulang();
    });
    if ($('[data-batal-semua]', k)) tekan($('[data-batal-semua]', k), async () => {
      const alasan = prompt(`Alasan membatalkan semua nomor ${dok[0].nomor_urut}? Nomornya tetap tercatat dan tidak dipakai lagi.`);
      if (alasan === null) return; if (!alasan.trim()) return pesan('Alasan wajib diisi.', true);
      const n = await rpc('batalkan_renceng', { p_renceng: id, p_alasan: alasan });
      setNotis(`${n} nomor pada renceng ${dok[0].nomor_urut} dibatalkan.`, 'kuning'); await ulang();
    });
    if ($('[data-tambah-ok]', k)) tekan($('[data-tambah-ok]', k), async () => {
      const jenis = $('[data-tambah]', k).value, tanggal = $('[data-tambah-tgl]', k).value;
      if (!tanggal) return pesan('Isi tanggal dokumennya.', true);
      if (!confirm(`Ambil nomor ${NAMA_SURAT[jenis]} tanggal ${tgl(tanggal)} pada renceng ${dok[0].nomor_urut}?`)) return;
      const h = (await rpc('ambil_nomor_renceng', { p_dana: null, p_perihal: null, p_renceng: id, p_dokumen: [{ jenis, tanggal }] })).find(x => x.jenis === jenis);
      setNotis(`Nomor ${esc(NAMA_SURAT[jenis])}: <b class="nomor-besar">${esc(h.nomor)}</b> tanggal <b>${tgl(h.tanggal)}</b>.`); await ulang();
    });
  });

  // ----- satu nomor -----
  const untuk = () => $('#n-paket').value;
  const aturKode = () => { $('#wadah-kode').hidden = $('#n-jenis').value !== 'lainnya'; };
  const aturJenis = () => {
    const lama = $('#n-jenis').value, p = paket.find(x => x.id === untuk());
    const daftar = untuk() === 'APBD' ? ['ba_hasil_pl', 'spk', 'surat_perjanjian', 'lainnya'] : p?.metode === 'e_purchasing' ? ['lainnya'] : ['ba_hasil_pl', 'lainnya'];
    $('#n-jenis').innerHTML = opsi([['', '(pilih)'], ...daftar.map(j => [j, NAMA_SURAT[j]])], daftar.includes(lama) ? lama : '');
    if (p && !$('#n-perihal').dataset.diubah) $('#n-perihal').value = p.nama_paket;
    aturKode();
  };
  $('#n-perihal').oninput = () => { $('#n-perihal').dataset.diubah = '1'; };
  $('#n-paket').onchange = aturJenis; $('#n-jenis').onchange = aturKode; aturJenis();
  tekan($('#n-ambil'), async () => {
    const jenis = $('#n-jenis').value, perihal = v('#n-perihal');
    if (!untuk()) return pesan('Pilih paket atau APBD.', true);
    if (!jenis) return pesan('Pilih jenis dokumen.', true);
    if (jenis === 'lainnya' && !$('#n-kode').value) return pesan('Pilih kode klasifikasi.', true);
    if (!perihal) return pesan('Isi perihal.', true);
    if (!confirm(`Ambil nomor ${NAMA_SURAT[jenis]} bertanggal hari ini?\n\n${perihal}`)) return;
    const hasil = (await rpc('ambil_nomor_dokumen', { p_jenis: jenis, p_perihal: perihal, p_paket: untuk() === 'APBD' ? null : untuk(), p_kode: jenis === 'lainnya' ? $('#n-kode').value : null }))[0];
    setNotis(`Nomor ${esc(NAMA_SURAT[jenis])}: <b class="nomor-besar">${esc(hasil.nomor)}</b> tanggal <b>${tgl(hasil.tanggal)}</b>.`);
    await ulang();
  });

  // ----- buku nomor -----
  const gambarBuku = () => {
    const c = $('#n-cari').value.trim().toLowerCase();
    const baris = buku.filter(s => !c || [s.nomor, s.perihal, s.pesanan?.nomor, s.pesanan?.penyedia, s.paket?.nomor_paket, s.paket?.nama_paket, s.pengambil?.nama, NAMA_SURAT[s.jenis]].join(' ').toLowerCase().includes(c));
    $('#n-buku').innerHTML = baris.length ? `<table class="tabel-kartu"><thead><tr><th>Nomor</th><th>Tanggal dokumen</th><th>Dokumen</th><th>Perihal</th><th>Diambil</th><th></th></tr></thead><tbody>${baris.map(s => {
      const bolehBatal = s.sumber === 'luar' && s.status !== 'batal' && !s.ttd_basah_pada && (punya('pengadministrasi') || punya('admin') || s.disetujui_oleh === S.saya.id);
      return `<tr><td data-label="Nomor"><b>${esc(s.nomor)}</b></td><td data-label="Tanggal"><span>${tgl(s.tanggal)}${s.tanggal_perkiraan && s.status !== 'batal' ? '<br><span class="label kuning">perkiraan</span>' : ''}</span></td><td data-label="Dokumen"><span>${esc(NAMA_SURAT[s.jenis])}<br><span class="kecil">${esc(s.sumber_dana)}${s.paket ? ` · <a href="#/p/${s.paket_id}">${esc(s.paket.nomor_paket)}</a>` : ''}</span></span></td>
        <td data-label="Perihal"><span>${esc(s.perihal || s.paket?.nama_paket)}${s.status === 'batal' ? `<br><span class="label merah">batal</span> <span class="kecil">${esc(s.alasan_batal)}</span>` : ''}</span></td>
        <td data-label="Diambil">${s.sumber === 'sistem' ? 'otomatis' : `<span>${esc(s.pengambil?.nama)}<br><span class="kecil">${tgl(s.disetujui_pada)}</span></span>`}</td><td>${bolehBatal ? `<button class="kedua kecil-tombol" data-batal="${s.id}" data-nomor="${esc(s.nomor)}">Batalkan</button>` : ''}</td></tr>`; }).join('')}</tbody></table>
      ${buku.length === 500 ? '<p class="kecil">Menampilkan 500 nomor terbaru.</p>' : ''}` : '<p class="kecil">Tidak ada nomor yang cocok.</p>';
    $('#n-buku').querySelectorAll('[data-batal]').forEach(b => tekan(b, async () => {
      const alasan = prompt(`Alasan membatalkan nomor ${b.dataset.nomor}? Nomor tetap tercatat dan tidak dipakai lagi.`);
      if (alasan === null) return;
      if (!alasan.trim()) return pesan('Alasan wajib diisi.', true);
      await rpc('batalkan_nomor_dokumen', { p_surat: b.dataset.batal, p_alasan: alasan });
      setNotis(`Nomor ${esc(b.dataset.nomor)} dibatalkan.`, 'kuning'); await ulang();
    }));
  };
  $('#n-cari').oninput = gambarBuku; gambarBuku();
}

// ---------- tanda tangan basah ----------
// 5 hari kerja hanya pengingat; yang mengunci adalah syarat sebelum BAST (basis data).
// Tim pengadaan mencatat untuk semua peran, penandatangan hanya untuk dokumennya sendiri (sama dengan boleh_catat_ttd di 0045).
const PENANDA_TANGAN = { nota_dinas_pptk: ['pptk'], usulan_anggaran: ['kapus'], surat_kpa_ppk: ['kapus'], bast_kpa: ['kapus'], bapp: ['kapus'], bast_pengurus_barang: ['kapus', 'pengurus_barang'] };
const timPengadaan = () => ['pengadministrasi', 'pp', 'tenaga_pendukung_pp', 'ppk', 'admin'].some(punya);
const bisaCatatTtd = s => timPengadaan() || !!s && (PENANDA_TANGAN[s.jenis] || []).some(punya);
// Siapa yang membubuhkan tanda tangan, untuk menunjukkan giliran. Pengadministrasi mengurus semuanya.
const TTD_SIAPA = { ...PENANDA_TANGAN, bast_kpa: ['ppk', 'kapus'], bast_pengurus_barang: ['kapus', 'pengurus_barang'], surat_ppk_pp: ['ppk'], surat_pesanan: ['pp'], spk: ['ppk'], surat_perjanjian: ['ppk'], bahp: ['ppk'], bast: ['ppk'], bapp: ['ppk', 'kapus'] };
const giliranTtd = s => punya('pengadministrasi') || (TTD_SIAPA[s.jenis] || []).some(punya);
const bukaMenuTtd = () => timPengadaan() || Object.values(PENANDA_TANGAN).flat().some(punya);
// Terisi awal dengan tanggal surat, yaitu tanggal acc di SAPI; bisa diganti
const isianTtd = s => `<span class="isian-ttd"><input type="date" data-s="${s.id}" min="${s.tanggal}" max="${isoHariIni()}" value="${s.tanggal <= isoHariIni() ? s.tanggal : ''}" aria-label="Tanggal tanda tangan basah ${esc(s.nomor)}"> <button class="kecil-tombol" data-catat="${s.id}" data-nomor="${esc(s.nomor)}">Catat</button></span>`;
const tanggalTtd = isian => !isian.value ? (pesan('Isi tanggal tanda tangan.', true), null) : !isian.checkValidity() ? (pesan('Tanggal tanda tangan harus antara tanggal surat dan hari ini.', true), null) : isian.value;
function pasangCatatTtd(ulang) {
  document.querySelectorAll('#isi [data-catat]').forEach(b => b.onclick = async () => {
    const t = tanggalTtd($('input', b.closest('.isian-ttd'))); if (!t) return;
    if (!confirm(`Catat surat ${b.dataset.nomor} sudah bertanda tangan basah pada ${tgl(t)}? Setelah dicatat, surat ini tidak bisa dibatalkan.`)) return;
    b.disabled = true;
    try { await rpc('catat_ttd_basah', { p_surat: b.dataset.catat, p_tanggal: t }); } catch (e) { b.disabled = false; return; }
    pesan('Tercatat.'); ulang();
  });
}
async function halamanTtd() {
  const isi = $('#isi'), jejak = [['', 'Tanda tangan basah']];
  if (!bukaMenuTtd()) { isi.innerHTML = judulHalaman('Tanda tangan basah', jejak) + '<p>Halaman ini untuk tim pengadaan dan pejabat yang menandatangani surat.</p>'; return; }
  const data = (await q(sb.from('surat_ttd_tertunda').select('*').order('batas_ttd_basah'))).filter(bisaCatatTtd);
  isi.innerHTML = `${judulHalaman('Tanda tangan basah', jejak)}${ambilNotis()}
   <p class="kecil">${timPengadaan() ? 'Surat yang kertasnya belum dicatat bertanda tangan.' : 'Surat Anda yang kertasnya belum dicatat bertanda tangan.'} Tanggalnya sudah terisi sesuai tanggal surat atau acc di SAPI. Ganti bila kertasnya ditandatangani pada hari lain.</p>
   <details class="jelas"><summary>Penjelasan</summary><div>Target 5 hari kerja hanya pengingat dan tidak menghentikan proses. Namun, BAST atau serah terima baru bisa dicatat setelah Nota Dinas, Surat KPA, Surat PPK, dan surat pesanan atau kontraknya bertanda tangan. Tekan <b>Catat</b> setelah kertasnya benar-benar ditandatangani, karena sesudah itu suratnya tidak bisa dibatalkan.</div></details>
   ${kotak(`Belum ditandatangani (${data.length})`, data.length ? `<div class="baris-tombol"><label class="centang"><input type="checkbox" id="t-semua"> <span>Pilih semua</span></label><button id="t-catat" disabled>Catat yang dipilih</button></div>
   <table class="tabel-kartu"><thead><tr><th>Pilih</th><th>Nomor</th><th>Surat</th><th>Tanggal surat</th><th>Target</th><th>Tanggal tanda tangan</th></tr></thead><tbody>${data.map(s => `<tr><td data-label="Pilih"><input type="checkbox" data-pilih="${s.id}" aria-label="Pilih ${esc(s.nomor)}"></td><td data-label="Nomor">${s.sumber === 'luar' ? esc(s.nomor) : `<a href="#/s/${s.id}">${esc(s.nomor)}</a>`}</td>
   <td data-label="Surat"><span>${esc(NAMA_SURAT[s.jenis])}${s.perihal ? `<br><span class="kecil">${esc(s.perihal)}</span>` : ''}</span></td><td data-label="Tanggal surat">${tgl(s.tanggal)}</td><td data-label="Target"><span>${s.terlambat ? '<span class="label kuning">lewat target</span> ' : ''}${tgl(s.batas_ttd_basah)}</span></td><td data-label="Tanda tangan">${isianTtd(s)}</td></tr>`).join('')}</tbody></table>` : '<p class="kecil">Tidak ada. Semua surat sudah ditandatangani.</p>')}`;
  pasangCatatTtd(halamanTtd);
  if (!data.length) return;
  const kotakPilih = [...isi.querySelectorAll('[data-pilih]')], dipilih = () => kotakPilih.filter(x => x.checked);
  const atur = () => { const n = dipilih().length; $('#t-catat').disabled = !n; $('#t-catat').textContent = n ? `Catat ${n} surat yang dipilih` : 'Catat yang dipilih'; $('#t-semua').checked = n === kotakPilih.length; };
  kotakPilih.forEach(x => { x.onchange = atur; }); $('#t-semua').onchange = e => { kotakPilih.forEach(x => { x.checked = e.target.checked; }); atur(); };
  $('#t-catat').onclick = async () => {
    const daftar = []; for (const x of dipilih()) { const t = tanggalTtd($('.isian-ttd input', x.closest('tr'))); if (!t) return; daftar.push([x.dataset.pilih, t]); }
    if (!confirm(`Catat ${daftar.length} surat sudah bertanda tangan basah sesuai tanggal masing-masing? Setelah dicatat, surat itu tidak bisa dibatalkan.`)) return;
    $('#t-catat').disabled = true; let n = 0;
    try { for (const [id, t] of daftar) { await rpc('catat_ttd_basah', { p_surat: id, p_tanggal: t }); n++; } setNotis(`✓ ${n} surat sudah dicatat bertanda tangan.`); }
    catch (e) { setNotis(`${n} dari ${daftar.length} surat tercatat. Sisanya masih ada di daftar di bawah.`, 'kuning'); }
    halamanTtd();
  };
}
