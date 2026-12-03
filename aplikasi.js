/* Formulir Permintaan Belanja BLUD - halaman web.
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
async function q(promise) {               // jalankan query; tampilkan galat bila ada
  const { data, error } = await promise;
  if (error) { pesan(bersihkanGalat(error), true); throw error; }
  return data;
}
async function rpc(fn, args) { return q(sb.rpc(fn, args)); }
const NAMA_STATUS = {
  draf: 'Draf', menunggu_pj_gudang: 'Menunggu PJ Gudang', menunggu_pengurus_barang: 'Menunggu Pengurus Barang',
  menunggu_perencana: 'Menunggu Perencana', menunggu_atasan_unit: 'Menunggu Kasatpel/Ka Pustu/Ka TU unit',
  menunggu_pptk: 'Menunggu PPTK', menunggu_ka_tu: 'Menunggu Ka TU', menunggu_kapus: 'Menunggu Kepala Puskesmas',
  disetujui: 'Disetujui', dikembalikan: 'Dikembalikan', batal: 'Batal',
  cek_katalog: 'Cek katalog', persiapan: 'Persiapan PPK', dikirim_ke_pp: 'Dikirim ke PP',
  dikembalikan_ke_ppk: 'Dikembalikan ke PPK', pemilihan: 'Pemilihan', kontrak: 'Kontrak',
  diterima: 'Diterima', selesai: 'Selesai'
};
const NAMA_SURAT = { nota_dinas_pptk: 'Nota Dinas PPTK', surat_kpa_ppk: 'Surat KPA kepada PPK',
  surat_ppk_pp: 'Surat PPK kepada PP', surat_pesanan: 'Surat Pesanan', bahp: 'BAHP', bast: 'BAST', bapp: 'BAPP', lainnya: 'Lainnya' };
const NAMA_GUDANG = { farmasi: 'Farmasi (obat)', alkes: 'Alkes & BMHP', lab: 'Laboratorium', non_alkes: 'Non-alkes (ATK, cetakan, ART)' };
const label = st => `<span class="label ${st === 'dikembalikan' || st === 'batal' ? 'merah' : st && st.startsWith('menunggu') ? 'kuning' : ''}">${esc(NAMA_STATUS[st] || st)}</span>`;

// ---------- masuk / keluar ----------
async function mulai() {
  const { data: { session } } = await sb.auth.getSession();
  sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT') location.reload(); });
  if (!session) return halamanMasuk();
  S.email = session.user.email;
  const id = await rpc('hubungkan_akun');
  if (!id) return halamanBelumTerdaftar();
  S.saya = (await q(sb.from('pegawai').select('*, unit(nama)').eq('id', id)))[0];
  S.peran = await q(sb.from('peran_pegawai').select('*').eq('pegawai_id', id));
  const hariIni = new Date().toISOString().slice(0, 10);
  S.peran = S.peran.filter(p => p.mulai <= hariIni && (!p.selesai || p.selesai >= hariIni));
  gambarMenu();
  window.addEventListener('hashchange', arahkan);
  arahkan();
}
function halamanMasuk() {
  $('#menu').innerHTML = '';
  $('#isi').innerHTML = `<div class="kartu" style="max-width:460px;margin:40px auto">
    <h1>Masuk</h1><p>Gunakan akun Gmail yang sudah didaftarkan admin.</p>
    <button id="google">Masuk dengan Google</button>
    <hr><p class="kecil">Bila tombol Google belum aktif, masuk dengan tautan yang dikirim ke email:</p>
    <input id="email" type="email" placeholder="nama@gmail.com"><button id="tautan" class="kedua">Kirim tautan masuk</button></div>`;
  $('#google').onclick = () => sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
  $('#tautan').onclick = async () => {
    const email = $('#email').value.trim().toLowerCase(); if (!email) return;
    await q(sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } }));
    pesan('Tautan masuk sudah dikirim. Buka email Anda.');
  };
}
function halamanBelumTerdaftar() {
  $('#menu').innerHTML = '<button id="keluar">Keluar</button>'; $('#keluar').onclick = () => sb.auth.signOut();
  $('#isi').innerHTML = `<div class="kartu"><h1>Akun belum terdaftar</h1>
    <p>Email <b>${esc(S.email)}</b> belum tercatat pada data pegawai. Minta admin sistem mengisi email ini pada nama Anda, lalu muat ulang halaman.</p></div>`;
}
function gambarMenu() {
  const m = [['#/', 'Beranda'], ['#/baru', 'Formulir baru']];
  if (punya('pengadministrasi') || punya('admin') || punya('ppk')) m.push(['#/ttd', 'Tanda tangan basah']);
  if (punya('admin')) m.push(['#/admin', 'Pegawai & peran']);
  $('#menu').innerHTML = m.map(([h, t]) => `<a href="${h}">${t}</a>`).join('') +
    `<button id="keluar" title="${esc(S.email)}">Keluar (${esc(S.saya.nama.split(',')[0])})</button>`;
  $('#keluar').onclick = () => sb.auth.signOut();
}
function arahkan() {
  const [, hal, idMentah] = (location.hash || '#/').split('?')[0].split('/');
  const id = idMentah;
  const peta = { '': beranda, baru: formulirBaru, f: detailFormulir, p: detailPaket, s: cetakSurat, ttd: halamanTtd, admin: halamanAdmin };
  (peta[hal] || beranda)(id).catch(e => console.error(e));
}

// ---------- beranda ----------
async function beranda() {
  const isi = $('#isi'); isi.innerHTML = '<p>Memuat…</p>';
  const antrean = await rpc('antrean_formulir_saya');
  const milik = await q(sb.from('formulir').select('id,nomor,status,keperluan,tanggal,dibuat_pada,unit(nama)').eq('pemohon_id', S.saya.id).order('dibuat_pada', { ascending: false }).limit(50));
  let paket = [];
  if (punya('ppk') || punya('pp') || punya('tenaga_pendukung_pp'))
    paket = await q(sb.from('paket').select('id,nomor_paket,nama_paket,status,nilai_perkiraan').not('status', 'in', '(selesai,batal)').order('dibuat_pada'));
  let semua = [];
  if (pejabat()) semua = await q(sb.from('formulir').select('id,nomor,status,keperluan,tanggal,unit(nama),pemohon:pegawai!formulir_pemohon_id_fkey(nama)').neq('status', 'draf').order('diperbarui_pada', { ascending: false }).limit(30));
  const baris = (r, pem) => `<tr><td><a href="#/f/${r.id}">${esc(r.nomor || '(draf)')}</a></td><td>${esc(r.unit?.nama)}</td>${pem ? `<td>${esc(r.pemohon?.nama)}</td>` : ''}<td>${esc(r.keperluan)}</td><td>${label(r.status)}</td></tr>`;
  isi.innerHTML = `<h1>Selamat datang, ${esc(S.saya.nama)}</h1>
    <p class="kecil">Unit: ${esc(S.saya.unit?.nama || 'belum diisi')} · Peran: ${esc(S.peran.map(p => p.peran).join(', ') || 'pemohon')}</p>
    <h2>Menunggu tindakan saya (${antrean.length})</h2>
    ${antrean.length ? `<table><tr><th>Nomor</th><th>Keperluan</th><th>Status</th></tr>${antrean.map(r => `<tr><td><a href="#/f/${r.id}">${esc(r.nomor)}</a></td><td>${esc(r.keperluan)}</td><td>${label(r.status)}</td></tr>`).join('')}</table>` : '<p class="kecil">Tidak ada.</p>'}
    ${paket.length ? `<h2>Paket berjalan (${paket.length})</h2><table><tr><th>Nomor paket</th><th>Nama</th><th class="angka">Nilai</th><th>Status</th></tr>${paket.map(p => `<tr><td><a href="#/p/${p.id}">${esc(p.nomor_paket)}</a></td><td>${esc(p.nama_paket)}</td><td class="angka">${rp(p.nilai_perkiraan)}</td><td>${label(p.status)}</td></tr>`).join('')}</table>` : ''}
    <h2>Formulir saya</h2><p><a class="tombol" href="#/baru">+ Formulir baru</a></p>
    ${milik.length ? `<table><tr><th>Nomor</th><th>Unit</th><th>Keperluan</th><th>Status</th></tr>${milik.map(r => baris(r)).join('')}</table>` : '<p class="kecil">Belum ada.</p>'}
    ${semua.length ? `<h2>Formulir terbaru (semua unit)</h2><div class="tabel-gulir"><table><tr><th>Nomor</th><th>Unit</th><th>Pemohon</th><th>Keperluan</th><th>Status</th></tr>${semua.map(r => baris(r, true)).join('')}</table></div>` : ''}`;
}

// ---------- formulir baru / ubah draf ----------
async function formulirBaru() { return editorFormulir(null); }
async function editorFormulir(f) {
  const unit = await q(sb.from('unit').select('id,nama').eq('aktif', true).order('nama'));
  const item = f ? await q(sb.from('formulir_item').select('*').eq('formulir_id', f.id).order('urut')) : [];
  const nilai = f || { unit_id: S.saya.unit_id, tahun: KONFIG.tahunAnggaranBawaan, gudang: '', jenis_rutin: 'rutin', jenis_kategori: 'medis' };
  const pilih = (arr, v) => arr.map(([k, t]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(t)}</option>`).join('');
  $('#isi').innerHTML = `<h1>${f ? 'Ubah formulir ' + esc(f.nomor || '(draf)') : 'Formulir permintaan baru'}</h1>
   ${f && f.catatan_pengembalian ? `<div class="kartu" style="background:#fde2e0"><b>Catatan pengembalian:</b> ${esc(f.catatan_pengembalian)}</div>` : ''}
   <div class="kartu grid">
    <label>Unit/ruangan<select id="unit">${pilih(unit.map(u => [u.id, u.nama]), nilai.unit_id)}</select></label>
    <label>Tahun anggaran<input id="tahun" type="number" value="${esc(nilai.tahun)}"></label>
    <label>Gudang tujuan<select id="gudang"><option value="">(pilih)</option>${pilih(Object.entries(NAMA_GUDANG), nilai.gudang)}</select></label>
    <label>Jenis<select id="rutin">${pilih([['rutin', 'Rutin'], ['non_rutin', 'Non-rutin']], nilai.jenis_rutin)}</select></label>
    <label>Kategori<select id="kategori">${pilih([['medis', 'Medis'], ['non_medis', 'Non-medis'], ['gedung', 'Gedung']], nilai.jenis_kategori)}</select></label>
    <label>Program<input id="program" value="${esc(nilai.program)}"></label>
    <label>Kegiatan<input id="kegiatan" value="${esc(nilai.kegiatan)}"></label>
    <label style="grid-column:1/-1">Keperluan (uraian singkat)<textarea id="keperluan">${esc(nilai.keperluan)}</textarea></label>
   </div>
   <h2>Daftar barang/jasa</h2>
   <p class="kecil">Cari dari daftar barang gudang. Bila tidak ada, ketik nama barang baru. Harga satuan wajib diisi (perkiraan).</p>
   <div class="tabel-gulir"><table id="tabel-item"><tr><th>#</th><th>Nama barang</th><th>Spesifikasi</th><th>Jumlah</th><th>Satuan</th><th>Harga satuan</th><th>Stok gudang</th><th>Keterangan</th><th></th></tr></table></div>
   <button class="kedua" id="tambah">+ Tambah baris</button>
   <p><b>Total perkiraan: <span id="total"></span></b></p>
   <button id="simpan">Simpan draf</button> ${f ? `<button class="kedua" id="batal">Batal ubah</button>` : ''}`;
  const tabel = $('#tabel-item');
  const tambahBaris = (it = {}) => {
    const tr = document.createElement('tr'); tr.dataset.id = it.id || ''; tr.dataset.barang = it.barang_id || '';
    tr.innerHTML = `<td class="no"></td>
      <td style="min-width:220px"><input class="nama" value="${esc(it.nama)}" autocomplete="off"><div class="cari-hasil" hidden></div></td>
      <td><input class="spek" value="${esc(it.spesifikasi)}"></td>
      <td><input class="jml" type="number" min="0" step="any" value="${esc(it.jumlah_diminta)}" style="width:90px"></td>
      <td><input class="satuan" value="${esc(it.satuan)}" style="width:90px"></td>
      <td><input class="harga" type="number" min="0" step="any" value="${esc(it.harga_satuan)}" style="width:120px"></td>
      <td><input class="stok" type="number" step="any" value="${esc(it.stok_gudang)}" style="width:90px"></td>
      <td><input class="ket" value="${esc(it.keterangan)}"></td>
      <td><button class="bahaya hapus" title="Hapus baris">×</button></td>`;
    tabel.appendChild(tr); nomori();
    tr.querySelector('.hapus').onclick = () => { tr.remove(); nomori(); hitung(); };
    tr.querySelectorAll('.jml,.harga').forEach(i => i.oninput = hitung);
    const nama = tr.querySelector('.nama'), hasil = tr.querySelector('.cari-hasil');
    nama.oninput = () => {
      tr.dataset.barang = '';
      clearTimeout(nama.t); nama.t = setTimeout(async () => {
        const kata = nama.value.trim(); if (kata.length < 2) { hasil.hidden = true; return; }
        let qq = sb.from('master_barang').select('id,kode,nama,satuan,merk,harga_satuan,stok,ganda').eq('aktif', true).ilike('nama', `%${kata}%`).limit(20);
        if ($('#gudang').value) qq = qq.eq('gudang', $('#gudang').value);
        const data = await q(qq);
        hasil.innerHTML = data.map(b => `<div data-b='${esc(JSON.stringify(b))}'>${esc(b.nama)} <span class="kecil">${esc(b.kode)} · ${esc(b.satuan || '')}${b.merk ? ' · ' + esc(b.merk) : ''}${b.stok != null ? ' · stok ' + angka(b.stok) : ''}${b.ganda ? ' · (nama ganda)' : ''}</span></div>`).join('') || '<div class="kecil">Tidak ditemukan; barang baru akan dicatat sesuai ketikan.</div>';
        hasil.hidden = false;
        hasil.querySelectorAll('div[data-b]').forEach(d => d.onclick = () => {
          const b = JSON.parse(d.dataset.b); tr.dataset.barang = b.id; nama.value = b.nama;
          tr.querySelector('.satuan').value = b.satuan || ''; if (b.harga_satuan != null) tr.querySelector('.harga').value = b.harga_satuan;
          if (b.stok != null) tr.querySelector('.stok').value = b.stok; hasil.hidden = true; hitung();
        });
      }, 300);
    };
  };
  const nomori = () => tabel.querySelectorAll('tr td.no').forEach((td, i) => td.textContent = i + 1);
  const hitung = () => { let t = 0; tabel.querySelectorAll('tr[data-id]').forEach(tr => t += (+tr.querySelector('.jml').value || 0) * (+tr.querySelector('.harga').value || 0)); $('#total').textContent = rp(t); };
  (item.length ? item : [{}]).forEach(tambahBaris); hitung();
  $('#tambah').onclick = () => tambahBaris();
  if (f) $('#batal').onclick = () => location.hash = '#/f/' + f.id;
  $('#simpan').onclick = async () => {
    const kepala = { unit_id: $('#unit').value, tahun: +$('#tahun').value, gudang: $('#gudang').value || null,
      jenis_rutin: $('#rutin').value, jenis_kategori: $('#kategori').value, program: $('#program').value,
      kegiatan: $('#kegiatan').value, keperluan: $('#keperluan').value, diperbarui_pada: new Date().toISOString() };
    const baris = [...tabel.querySelectorAll('tr[data-id]')].map((tr, i) => ({ id: tr.dataset.id || undefined, urut: i + 1,
      barang_id: tr.dataset.barang || null, nama: tr.querySelector('.nama').value.trim(), spesifikasi: tr.querySelector('.spek').value || null,
      jumlah_diminta: +tr.querySelector('.jml').value, satuan: tr.querySelector('.satuan').value.trim(),
      harga_satuan: tr.querySelector('.harga').value === '' ? null : +tr.querySelector('.harga').value,
      stok_gudang: tr.querySelector('.stok').value === '' ? null : +tr.querySelector('.stok').value, keterangan: tr.querySelector('.ket').value || null }))
      .filter(b => b.nama);
    const kurang = baris.find(b => !(b.jumlah_diminta > 0) || !b.satuan || b.harga_satuan == null);
    if (kurang) return pesan(`Baris "${kurang.nama}": jumlah, satuan, dan harga satuan wajib diisi.`, true);
    $('#simpan').disabled = true;
    try {
      let id = f && f.id;
      if (id) await q(sb.from('formulir').update(kepala).eq('id', id));
      else id = (await q(sb.from('formulir').insert({ ...kepala, pemohon_id: S.saya.id }).select('id')))[0].id;
      const lama = item.map(i => i.id), tetap = baris.filter(b => b.id).map(b => b.id);
      const hapus = lama.filter(x => !tetap.includes(x));
      if (hapus.length) await q(sb.from('formulir_item').delete().in('id', hapus));
      for (const b of baris) {
        const { id: bid, ...data } = b;
        if (bid) await q(sb.from('formulir_item').update(data).eq('id', bid));
        else await q(sb.from('formulir_item').insert({ ...data, formulir_id: id }));
      }
      pesan('Draf tersimpan.'); location.hash = '#/f/' + id;
    } finally { $('#simpan') && ($('#simpan').disabled = false); }
  };
}

// ---------- detail formulir & tombol alur ----------
async function detailFormulir(id) {
  const isi = $('#isi'); isi.innerHTML = '<p>Memuat…</p>';
  const f = (await q(sb.from('formulir').select('*, unit(nama), pemohon:pegawai!formulir_pemohon_id_fkey(nama,nip)').eq('id', id)))[0];
  if (!f) { isi.innerHTML = '<p>Formulir tidak ditemukan atau Anda tidak berhak melihatnya.</p>'; return; }
  const ubah = new URLSearchParams(location.hash.split('?')[1] || '').get('ubah');
  if (ubah && f.pemohon_id === S.saya.id && ['draf', 'dikembalikan'].includes(f.status)) return editorFormulir(f);
  const [item, log, paket, surat, antrean] = await Promise.all([
    q(sb.from('formulir_item').select('*, mata_anggaran(kode,pekerjaan,no_rba)').eq('formulir_id', id).order('urut')),
    q(sb.from('paraf_log').select('*, pegawai(nama)').eq('formulir_id', id).order('id')),
    q(sb.from('paket').select('id,nomor_paket,nama_paket,status,nilai_perkiraan').eq('formulir_id', id).order('nomor_paket')),
    q(sb.from('surat').select('id,jenis,nomor,tanggal,status,ttd_basah_pada,batas_ttd_basah').eq('formulir_id', id).order('nomor_urut')),
    rpc('antrean_formulir_saya')]);
  const giliran = antrean.some(a => a.id === id);
  const peranLangkah = { menunggu_pj_gudang: 'pj_gudang', menunggu_pengurus_barang: 'pengurus_barang', menunggu_perencana: 'perencana',
    menunggu_atasan_unit: 'atasan_unit', menunggu_pptk: 'pptk', menunggu_ka_tu: 'ka_tu', menunggu_kapus: 'kapus' }[f.status];
  let mataAnggaran = [];
  if (giliran && peranLangkah === 'perencana') mataAnggaran = await q(sb.from('mata_anggaran').select('*').eq('tahun', f.tahun).eq('aktif', true).order('grup').order('kode'));
  const total = item.reduce((t, i) => t + (i.jumlah_disetujui ?? i.jumlah_diminta) * i.harga_satuan, 0);
  const kolomPejabat = f.status !== 'draf';
  isi.innerHTML = `<h1>Formulir ${esc(f.nomor || '(draf)')} ${label(f.status)}</h1>
   ${f.status === 'dikembalikan' && f.catatan_pengembalian ? `<div class="kartu" style="background:#fde2e0"><b>Dikembalikan:</b> ${esc(f.catatan_pengembalian)}</div>` : ''}
   <div class="kartu grid">
     <div><b>Unit</b><br>${esc(f.unit?.nama)}</div><div><b>Pemohon</b><br>${esc(f.pemohon?.nama)}</div>
     <div><b>Tanggal</b><br>${tgl(f.tanggal) || '-'}</div><div><b>Tahun anggaran</b><br>${esc(f.tahun)}</div>
     <div><b>Gudang</b><br>${esc(NAMA_GUDANG[f.gudang] || '-')}</div><div><b>Jenis</b><br>${esc(f.jenis_rutin)} · ${esc(f.jenis_kategori)}</div>
     <div style="grid-column:1/-1"><b>Keperluan</b><br>${esc(f.keperluan)}</div>
     ${f.alasan_di_luar_rencana ? `<div style="grid-column:1/-1"><b>Alasan di luar rencana</b><br>${esc(f.alasan_di_luar_rencana)}</div>` : ''}
     ${f.catatan_keberatan_pptk ? `<div style="grid-column:1/-1"><b>Catatan keberatan PPTK</b><br>${esc(f.catatan_keberatan_pptk)}</div>` : ''}
   </div>
   <div class="tabel-gulir"><table><tr><th>#</th><th>Barang/jasa</th><th>Spesifikasi</th><th class="angka">Diminta</th>${kolomPejabat ? '<th class="angka">Disetujui</th>' : ''}<th>Satuan</th><th class="angka">Harga</th><th class="angka">Jumlah</th><th>Stok/ket.</th>${kolomPejabat ? '<th>Modal</th><th>Mata anggaran</th>' : ''}</tr>
   ${item.map(i => `<tr data-item="${i.id}"><td>${i.urut}</td><td>${esc(i.nama)}${i.di_luar_rencana ? ' <span class="label merah">di luar rencana</span>' : ''}</td><td>${esc(i.spesifikasi)}</td>
     <td class="angka">${angka(i.jumlah_diminta)}</td>
     ${kolomPejabat ? `<td class="angka">${giliran && peranLangkah === 'atasan_unit' ? `<input class="ubah-jml" type="number" step="any" value="${esc(i.jumlah_disetujui)}" style="width:90px">` : angka(i.jumlah_disetujui)}</td>` : ''}
     <td>${esc(i.satuan)}</td><td class="angka">${rp(i.harga_satuan)}</td><td class="angka">${rp((i.jumlah_disetujui ?? i.jumlah_diminta) * i.harga_satuan)}</td>
     <td>${i.stok_gudang != null ? 'stok ' + angka(i.stok_gudang) : ''} ${esc(i.keterangan)}</td>
     ${kolomPejabat ? `<td>${giliran && peranLangkah === 'pengurus_barang' ? `<select class="modal"><option value="">(pilih)</option><option value="true" ${i.modal === true ? 'selected' : ''}>Modal</option><option value="false" ${i.modal === false ? 'selected' : ''}>Non-modal</option></select>` : i.modal == null ? '' : i.modal ? 'Modal' : 'Non-modal'}</td>
     <td>${giliran && peranLangkah === 'perencana' ? `<select class="ma"><option value="">(pilih)</option>${mataAnggaran.map(m => `<option value="${m.id}" ${m.id === i.mata_anggaran_id ? 'selected' : ''}>${esc(m.kode)} · ${esc(m.pekerjaan)}</option>`).join('')}</select>` : esc(i.mata_anggaran ? i.mata_anggaran.pekerjaan + (i.mata_anggaran.no_rba ? ' (RBA ' + i.mata_anggaran.no_rba + ')' : '') : '')}</td>` : ''}
   </tr>`).join('')}
   <tr><th colspan="${kolomPejabat ? 7 : 6}" class="angka">Total</th><th class="angka">${rp(total)}</th><th colspan="${kolomPejabat ? 3 : 1}"></th></tr></table></div>
   <div id="aksi" class="kartu jangan-cetak"></div>
   ${paket.length ? `<h2>Paket</h2><table><tr><th>Nomor</th><th>Nama paket</th><th class="angka">Nilai</th><th>Status</th></tr>${paket.map(p => `<tr><td><a href="#/p/${p.id}">${esc(p.nomor_paket)}</a></td><td>${esc(p.nama_paket)}</td><td class="angka">${rp(p.nilai_perkiraan)}</td><td>${label(p.status)}</td></tr>`).join('')}</table>` : ''}
   ${surat.length ? `<h2>Surat</h2>${tabelSurat(surat)}` : ''}
   <h2>Riwayat paraf</h2>${log.length ? `<table><tr><th>Waktu</th><th>Langkah</th><th>Tindakan</th><th>Oleh</th><th>Catatan</th><th>Versi</th></tr>${log.map(l => `<tr><td>${waktu(l.waktu)}</td><td>${esc(NAMA_STATUS[l.langkah] || l.langkah)}</td><td>${esc(l.tindakan)}</td><td>${esc(l.pegawai?.nama)}</td><td>${esc(l.catatan)}</td><td>${l.versi}</td></tr>`).join('')}</table>` : '<p class="kecil">Belum ada.</p>'}`;
  const aksi = $('#aksi'); const ulang = () => detailFormulir(id);
  // Pemohon: ubah, ajukan, batalkan
  if (f.pemohon_id === S.saya.id && ['draf', 'dikembalikan'].includes(f.status)) {
    aksi.innerHTML = `<b>Tindakan pemohon</b><br>
      <label>Alasan bila ada barang di luar rencana kebutuhan (boleh kosong)<textarea id="alasan">${esc(f.alasan_di_luar_rencana)}</textarea></label>
      <a class="tombol kedua" href="#/f/${id}?ubah=1">Ubah isi</a> <button id="ajukan">Ajukan</button> <button class="bahaya" id="batalkan">Batalkan formulir</button>`;
    $('#ajukan').onclick = async () => { const s = await rpc('ajukan_formulir', { p_id: id, p_alasan_di_luar_rencana: $('#alasan').value.trim() || null }); pesan('Diajukan: ' + (NAMA_STATUS[s] || s)); ulang(); };
    $('#batalkan').onclick = async () => { const a = prompt('Alasan pembatalan:'); if (!a) return; await rpc('batalkan_formulir', { p_id: id, p_alasan: a }); ulang(); };
    return;
  }
  if (!giliran) { aksi.innerHTML = `<span class="kecil">Tidak ada tindakan untuk Anda pada langkah ini.</span>`; return; }
  // Pejabat pada gilirannya
  const kolomCatatan = `<label>Catatan (wajib bila mengembalikan)<textarea id="catatan"></textarea></label>`;
  let tambahan = '';
  if (peranLangkah === 'pj_gudang') tambahan = `<label><input type="checkbox" id="perlu-pb" style="width:auto" ${f.perlu_pengurus_barang ? 'checked' : ''}> Ragu modal/non-modal: teruskan ke Pengurus Barang</label>`;
  if (peranLangkah === 'perencana') {
    const dipakai = [...new Set(item.map(i => i.mata_anggaran_id).filter(Boolean))];
    tambahan = `<p class="kecil">Pilih mata anggaran tiap barang pada tabel di atas. Barang dengan mata anggaran sama akan menjadi satu paket.</p>
      <div id="no-rba">${mataAnggaran.filter(m => dipakai.includes(m.id)).map(m => `<label>Nomor RBA untuk ${esc(m.pekerjaan)} (pagu ${rp(m.pagu)})
        <input data-ma="${m.id}" value="${esc(m.no_rba)}" placeholder="isi nomor RBA"></label>`).join('')}</div>`;
  }
  if (peranLangkah === 'atasan_unit') tambahan = `<p class="kecil">Anda boleh mengurangi jumlah pada kolom "Disetujui". Menambah jumlah akan mengembalikan formulir ke Perencana.</p>`;
  if (peranLangkah === 'pptk') tambahan = `<label>Catatan keberatan PPTK (bila ada)<textarea id="keberatan"></textarea></label>`;
  aksi.innerHTML = `<b>Giliran Anda: ${esc(NAMA_STATUS[f.status])}</b>${tambahan}${kolomCatatan}
    ${peranLangkah === 'kapus' ? '<button id="setuju">Setujui (terbitkan Nota Dinas & Surat KPA per paket)</button>' : '<button id="paraf">Paraf</button>'}
    <button class="bahaya" id="kembalikan">Kembalikan ke pemohon</button>`;
  aksi.querySelectorAll('[data-ma]').forEach(inp => inp.onchange = async () => { await q(sb.from('mata_anggaran').update({ no_rba: inp.value.trim() || null }).eq('id', inp.dataset.ma)); pesan('Nomor RBA tersimpan.'); });
  isi.querySelectorAll('select.ma').forEach(s => s.onchange = async () => { if (!s.value) return; await rpc('perencana_tetapkan_anggaran', { p_item: s.closest('tr').dataset.item, p_mata_anggaran: s.value }); pesan('Mata anggaran tersimpan.'); ulang(); });
  isi.querySelectorAll('select.modal').forEach(s => s.onchange = async () => { if (!s.value) return; await rpc('pengurus_tetapkan_modal', { p_item: s.closest('tr').dataset.item, p_modal: s.value === 'true' }); pesan('Tersimpan.'); });
  isi.querySelectorAll('input.ubah-jml').forEach(inp => inp.onchange = async () => {
    const c = prompt('Alasan perubahan jumlah (wajib bila menambah):') || null;
    const s = await rpc('atasan_ubah_jumlah', { p_item: inp.closest('tr').dataset.item, p_jumlah: +inp.value, p_catatan: c });
    pesan(s === 'menunggu_perencana' ? 'Jumlah bertambah: formulir kembali ke Perencana.' : 'Jumlah diubah.'); ulang();
  });
  $('#kembalikan').onclick = async () => { const c = $('#catatan').value.trim(); if (!c) return pesan('Tulis catatan pengembalian.', true); await rpc('kembalikan_formulir', { p_id: id, p_catatan: c }); pesan('Dikembalikan ke pemohon.'); ulang(); };
  if ($('#paraf')) $('#paraf').onclick = async () => {
    const s = await rpc('paraf_formulir', { p_id: id, p_catatan: $('#catatan').value.trim() || null,
      p_perlu_pengurus_barang: $('#perlu-pb') ? $('#perlu-pb').checked : null, p_keberatan_pptk: $('#keberatan') ? $('#keberatan').value : null });
    pesan('Diparaf. Sekarang: ' + (NAMA_STATUS[s] || s)); location.hash = '#/';
  };
  if ($('#setuju')) $('#setuju').onclick = async () => { if (!confirm('Setujui formulir ini? Surat akan langsung bernomor dan bertanggal hari ini.')) return; const n = await rpc('kapus_setujui', { p_id: id, p_catatan: $('#catatan').value.trim() || null }); pesan(`Disetujui. ${n} paket terbentuk.`); ulang(); };
}
function tabelSurat(surat) {
  return `<table><tr><th>Jenis</th><th>Nomor</th><th>Tanggal</th><th>TTD basah</th><th></th></tr>${surat.map(s => `<tr><td>${esc(NAMA_SURAT[s.jenis])}</td><td>${esc(s.nomor)}</td><td>${tgl(s.tanggal)}</td>
    <td>${s.ttd_basah_pada ? 'sudah, ' + tgl(s.ttd_basah_pada) : `<span class="label ${new Date(s.batas_ttd_basah) < new Date() ? 'merah' : 'kuning'}">batas ${tgl(s.batas_ttd_basah)}</span>`}</td>
    <td><a href="#/s/${s.id}">Cetak</a></td></tr>`).join('')}</table>`;
}

// ---------- paket: cek katalog → PPK → kirim ke PP → reviu ----------
async function detailPaket(id) {
  const isi = $('#isi'); isi.innerHTML = '<p>Memuat…</p>';
  const k = (await q(sb.from('paket').select('*, formulir(id,nomor), mata_anggaran(pekerjaan,kode_rekening,no_rba,pagu)').eq('id', id)))[0];
  if (!k) { isi.innerHTML = '<p>Paket tidak ditemukan.</p>'; return; }
  const [item, surat, log] = await Promise.all([
    q(sb.from('formulir_item').select('*').eq('paket_id', id).order('urut')),
    q(sb.from('surat').select('id,jenis,nomor,tanggal,status,ttd_basah_pada,batas_ttd_basah').or(`paket_id.eq.${id}${k.induk_paket_id ? ',paket_id.eq.' + k.induk_paket_id : ''}`).order('nomor_urut')),
    q(sb.from('paraf_log').select('*, pegawai(nama)').eq('paket_id', id).order('id'))]);
  const bisaUbah = ['cek_katalog', 'persiapan', 'dikembalikan_ke_ppk'].includes(k.status);
  const pilih = (arr, v) => arr.map(([a, b]) => `<option value="${a}" ${a === v ? 'selected' : ''}>${b}</option>`).join('');
  isi.innerHTML = `<h1>Paket ${esc(k.nomor_paket)} ${label(k.status)}</h1>
   <p>${esc(k.nama_paket)} · dari formulir <a href="#/f/${k.formulir.id}">${esc(k.formulir.nomor)}</a></p>
   <div class="kartu grid"><div><b>Mata anggaran</b><br>${esc(k.mata_anggaran.pekerjaan)}</div><div><b>Kode rekening</b><br>${esc(k.mata_anggaran.kode_rekening)}</div>
     <div><b>No. RBA</b><br>${esc(k.mata_anggaran.no_rba)}</div><div><b>Nilai perkiraan</b><br>${rp(k.nilai_perkiraan)}</div></div>
   <table><tr><th></th><th>Barang/jasa</th><th class="angka">Jumlah</th><th>Satuan</th><th class="angka">Harga</th><th class="angka">Total</th></tr>
   ${item.map(i => `<tr><td><input type="checkbox" class="pilih-item" value="${i.id}" style="width:auto"></td><td>${esc(i.nama)}</td><td class="angka">${angka(i.jumlah_disetujui)}</td><td>${esc(i.satuan)}</td><td class="angka">${rp(i.harga_satuan)}</td><td class="angka">${rp(i.jumlah_disetujui * i.harga_satuan)}</td></tr>`).join('')}</table>
   <div id="cek" class="kartu jangan-cetak"></div><div id="ppk" class="kartu jangan-cetak"></div><div id="reviu" class="kartu jangan-cetak"></div>
   ${k.catatan_reviu_pp ? `<div class="kartu"><b>Catatan reviu PP:</b> ${esc(k.catatan_reviu_pp)}</div>` : ''}
   <h2>Surat</h2>${surat.length ? tabelSurat(surat) : '<p class="kecil">Belum ada.</p>'}
   <h2>Riwayat paket</h2>${log.map(l => `<p class="kecil">${waktu(l.waktu)} · ${esc(l.tindakan)} · ${esc(l.pegawai?.nama)} · ${esc(l.catatan)}</p>`).join('') || '<p class="kecil">Belum ada.</p>'}`;
  const ulang = () => detailPaket(id);
  if (bisaUbah && (punya('pp') || punya('tenaga_pendukung_pp') || punya('ppk'))) {
    $('#cek').innerHTML = `<b>Cek katalog INAPROC</b><div class="grid"><label>Hasil<select id="hasil">${pilih([['', '(pilih)'], ['tersedia', 'Tersedia di katalog'], ['sebagian', 'Sebagian tersedia'], ['tidak_tersedia', 'Tidak tersedia']], k.hasil_cek_katalog || '')}</select></label>
      <label>Catatan (produk, tautan, tanggal cek)<textarea id="cat-cek">${esc(k.catatan_cek_katalog)}</textarea></label></div><button id="simpan-cek">Simpan hasil cek</button>`;
    $('#simpan-cek').onclick = async () => { if (!$('#hasil').value) return pesan('Pilih hasil cek.', true); await rpc('catat_cek_katalog', { p_paket: id, p_hasil: $('#hasil').value, p_catatan: $('#cat-cek').value }); pesan('Hasil cek tersimpan.'); ulang(); };
  } else $('#cek').innerHTML = `<b>Cek katalog:</b> ${esc(k.hasil_cek_katalog || 'belum')} ${esc(k.catatan_cek_katalog)}`;
  if (bisaUbah && punya('ppk')) {
    $('#ppk').innerHTML = `<b>Penilaian & persiapan PPK</b><div class="grid">
      <label>Metode<select id="metode">${pilih([['', '(pilih)'], ['e_purchasing', 'E-Purchasing'], ['pengadaan_langsung', 'Pengadaan Langsung'], ['penunjukan_langsung', 'Penunjukan Langsung'], ['tender', 'Tender'], ['seleksi', 'Seleksi']], k.metode || '')}</select></label>
      <label>Kode RUP<input id="rup" value="${esc(k.kode_rup)}"></label>
      <label><input type="checkbox" id="rup-rev" style="width:auto" ${k.rup_direvisi ? 'checked' : ''}> RUP direvisi</label>
      <label><input type="checkbox" id="mendesak" style="width:auto" ${k.keadaan_mendesak ? 'checked' : ''}> Keadaan mendesak</label>
      <label style="grid-column:1/-1">Penilaian tertulis PPK<textarea id="penilaian">${esc(k.penilaian_ppk)}</textarea></label>
      <label style="grid-column:1/-1">Alasan tidak memakai E-Purchasing (bila barang tersedia di katalog)<textarea id="alasan-ep">${esc(k.alasan_pengecualian_epurch)}</textarea></label>
      <label>Fitur SPSE<input id="spse" value="${esc(k.fitur_spse)}"></label><label>Alasan fitur SPSE<input id="alasan-spse" value="${esc(k.alasan_fitur_spse)}"></label>
      <label style="grid-column:1/-1">Spesifikasi ringkas<textarea id="spek">${esc(k.spesifikasi_ringkas)}</textarea></label>
      <label>Nilai HPS<input id="hps" type="number" step="any" value="${esc(k.nilai_hps)}"></label><label>Tanggal HPS<input id="tgl-hps" type="date" value="${esc(k.tanggal_hps)}"></label>
      <label>Tautan berkas HPS<input id="tautan-hps" value="${esc(k.tautan_hps)}"></label></div>
      <button id="simpan-ppk">Simpan</button> <button id="kirim">Kirim ke PP</button> <button class="kedua" id="pecah">Pecah paket (barang tercentang)</button>`;
    $('#simpan-ppk').onclick = async () => {
      const d = { metode: $('#metode').value || undefined, kode_rup: $('#rup').value.trim() || undefined, rup_direvisi: $('#rup-rev').checked, keadaan_mendesak: $('#mendesak').checked,
        penilaian_ppk: $('#penilaian').value.trim() || undefined, alasan_pengecualian_epurch: $('#alasan-ep').value.trim() || undefined, fitur_spse: $('#spse').value.trim() || undefined,
        alasan_fitur_spse: $('#alasan-spse').value.trim() || undefined, spesifikasi_ringkas: $('#spek').value.trim() || undefined,
        nilai_hps: $('#hps').value || undefined, tanggal_hps: $('#tgl-hps').value || undefined, tautan_hps: $('#tautan-hps').value.trim() || undefined };
      await rpc('ppk_isi_paket', { p_paket: id, p_data: d }); pesan('Tersimpan.'); ulang();
    };
    $('#kirim').onclick = async () => { await rpc('kirim_ke_pp', { p_paket: id }); pesan('Dikirim ke PP. Surat PPK kepada PP terbit.'); ulang(); };
    $('#pecah').onclick = async () => {
      const ids = [...isi.querySelectorAll('.pilih-item:checked')].map(c => c.value); if (!ids.length) return pesan('Centang barang yang dipisahkan.', true);
      const nama = prompt('Nama paket pecahan:'); if (!nama) return;
      const baru = await rpc('pecah_paket', { p_paket: id, p_item_ids: ids, p_nama: nama }); location.hash = '#/p/' + baru;
    };
  } else $('#ppk').innerHTML = `<b>PPK:</b> metode ${esc(k.metode || '-')}, kode RUP ${esc(k.kode_rup || '-')}<br>${esc(k.penilaian_ppk)}`;
  if (k.status === 'dikirim_ke_pp' && punya('pp')) {
    $('#reviu').innerHTML = `<b>Reviu PP</b><label>Catatan (wajib bila dikembalikan)<textarea id="cat-reviu"></textarea></label>
      <button id="sesuai">Sesuai, lanjut pemilihan</button> <button class="bahaya" id="tolak">Kembalikan ke PPK</button>`;
    $('#sesuai').onclick = async () => { await rpc('reviu_pp', { p_paket: id, p_sesuai: true, p_catatan: $('#cat-reviu').value || null }); ulang(); };
    $('#tolak').onclick = async () => { await rpc('reviu_pp', { p_paket: id, p_sesuai: false, p_catatan: $('#cat-reviu').value }); ulang(); };
  } else $('#reviu').hidden = true;
}

// ---------- cetak surat ----------
async function cetakSurat(id) {
  const s = (await q(sb.from('surat').select('*').eq('id', id)))[0];
  if (!s) { $('#isi').innerHTML = '<p>Surat tidak ditemukan.</p>'; return; }
  const d = s.isi, ttd = s.jenis === 'nota_dinas_pptk' ? d.pptk : s.jenis === 'surat_kpa_ppk' ? d.kapus : d.ppk;
  const kepada = { nota_dinas_pptk: 'Kepala Puskesmas Kecamatan Menteng selaku KPA', surat_kpa_ppk: 'Pejabat Pembuat Komitmen', surat_ppk_pp: 'Pejabat Pengadaan' }[s.jenis] || '';
  const dari = { nota_dinas_pptk: 'Pejabat Pelaksana Teknis Kegiatan', surat_kpa_ppk: 'Kuasa Pengguna Anggaran', surat_ppk_pp: 'Pejabat Pembuat Komitmen' }[s.jenis] || '';
  const total = (d.item || []).reduce((t, i) => t + (i.jumlah_harga || 0), 0);
  $('#isi').innerHTML = `<p class="jangan-cetak"><button onclick="print()">Cetak</button> <a href="javascript:history.back()">Kembali</a>
    <span class="kecil">Format cetak sementara; akan diselaraskan dengan format surat dinas Puskesmas.</span></p>
   <div class="surat"><div class="kop"><b>PEMERINTAH PROVINSI DAERAH KHUSUS IBUKOTA JAKARTA<br>DINAS KESEHATAN<br>PUSKESMAS KECAMATAN MENTENG</b></div>
   <p style="text-align:center"><b><u>${esc(NAMA_SURAT[s.jenis].toUpperCase())}</u></b><br>Nomor: ${esc(s.nomor)}</p>
   <table class="tanpa-garis"><tr><td>Kepada Yth.</td><td>: ${esc(kepada)}</td></tr><tr><td>Dari</td><td>: ${esc(dari)}</td></tr>
   <tr><td>Tanggal</td><td>: ${tgl(s.tanggal)}</td></tr><tr><td>Hal</td><td>: Permintaan ${esc(d.anggaran?.pekerjaan)}</td></tr></table>
   <p>Berdasarkan Formulir Permintaan Belanja Nomor ${esc(d.formulir?.nomor)} tanggal ${tgl(d.formulir?.tanggal)} dari ${esc(d.formulir?.unit)}, dengan ini disampaikan permintaan pengadaan dengan rincian sebagai berikut:</p>
   <table class="tanpa-garis"><tr><td>Paket</td><td>: ${esc(d.paket?.nomor_paket)} ${esc(d.paket?.nama_paket)}</td></tr>
   <tr><td>Mata anggaran</td><td>: ${esc(d.anggaran?.pekerjaan)}</td></tr><tr><td>Kode rekening</td><td>: ${esc(d.anggaran?.kode_rekening)}</td></tr>
   <tr><td>Nomor RBA</td><td>: ${esc(d.anggaran?.no_rba)}</td></tr>${d.paket?.kode_rup ? `<tr><td>Kode RUP</td><td>: ${esc(d.paket.kode_rup)}</td></tr>` : ''}</table>
   <table><tr><th>No</th><th>Barang/Jasa</th><th>Spesifikasi</th><th>Jumlah</th><th>Satuan</th><th>Harga Satuan</th><th>Jumlah Harga</th></tr>
   ${(d.item || []).map((i, n) => `<tr><td>${n + 1}</td><td>${esc(i.nama)}</td><td>${esc(i.spesifikasi)}</td><td class="angka">${angka(i.jumlah)}</td><td>${esc(i.satuan)}</td><td class="angka">${rp(i.harga_satuan)}</td><td class="angka">${rp(i.jumlah_harga)}</td></tr>`).join('')}
   <tr><th colspan="6" class="angka">Total</th><th class="angka">${rp(total)}</th></tr></table>
   ${d.catatan_keberatan_pptk ? `<p>Catatan PPTK: ${esc(d.catatan_keberatan_pptk)}</p>` : ''}
   <p>Demikian disampaikan, atas perhatiannya diucapkan terima kasih.</p>
   <div class="ttd">${esc(dari)}<br><br><br><br><b><u>${esc(ttd?.nama)}</u></b><br>NIP ${esc(ttd?.nip)}</div>
   <div class="sistem">Disetujui di sistem pada ${waktu(d.disetujui_di_sistem?.pada)} oleh ${esc(d.disetujui_di_sistem?.oleh)}. Tanda tangan basah paling lambat ${tgl(s.batas_ttd_basah)}.</div></div>`;
}

// ---------- tanda tangan basah ----------
async function halamanTtd() {
  const data = await q(sb.from('surat_ttd_tertunda').select('*').order('batas_ttd_basah'));
  const bisa = punya('pengadministrasi') || punya('admin');
  $('#isi').innerHTML = `<h1>Surat menunggu tanda tangan basah (${data.length})</h1>
   <table><tr><th>Nomor</th><th>Jenis</th><th>Tanggal</th><th>Batas</th><th></th></tr>${data.map(s => `<tr><td><a href="#/s/${s.id}">${esc(s.nomor)}</a></td><td>${esc(NAMA_SURAT[s.jenis])}</td><td>${tgl(s.tanggal)}</td>
   <td>${s.terlambat ? '<span class="label merah">terlambat</span> ' : ''}${tgl(s.batas_ttd_basah)}</td><td>${bisa ? `<input type="date" data-s="${s.id}" style="width:150px"> <button data-catat="${s.id}">Catat</button>` : ''}</td></tr>`).join('')}</table>`;
  $('#isi').querySelectorAll('[data-catat]').forEach(b => b.onclick = async () => {
    const t = $(`[data-s="${b.dataset.catat}"]`).value; if (!t) return pesan('Isi tanggal tanda tangan.', true);
    await rpc('catat_ttd_basah', { p_surat: b.dataset.catat, p_tanggal: t }); pesan('Tercatat.'); halamanTtd();
  });
}

// ---------- admin: pegawai & peran ----------
const DAFTAR_PERAN = ['pemohon', 'pj_gudang', 'pengurus_barang', 'perencana', 'atasan_unit', 'pptk', 'ka_tu', 'kapus', 'ppk', 'pp', 'tenaga_pendukung_pp', 'pengadministrasi', 'admin', 'pembaca'];
async function halamanAdmin() {
  if (!punya('admin')) { $('#isi').innerHTML = '<p>Hanya admin.</p>'; return; }
  const [pegawai, unit, peran] = await Promise.all([
    q(sb.from('pegawai').select('*').order('nama')), q(sb.from('unit').select('id,nama').order('nama')), q(sb.from('peran_pegawai').select('*').order('peran'))]);
  const opsiUnit = v => `<option value="">-</option>` + unit.map(u => `<option value="${u.id}" ${u.id === v ? 'selected' : ''}>${esc(u.nama)}</option>`).join('');
  $('#isi').innerHTML = `<h1>Pegawai & peran</h1><input id="saring" placeholder="Cari nama…">
   <div class="tabel-gulir"><table id="tp"><tr><th>Nama</th><th>NIP/NRK</th><th>Gmail</th><th>Unit</th><th>Jabatan</th><th>Peran</th><th></th></tr>
   ${pegawai.map(p => `<tr data-p="${p.id}" data-nama="${esc(p.nama.toLowerCase())}"><td>${esc(p.nama)}</td><td>${esc(p.nip)}</td>
     <td><input class="em" value="${esc(p.email)}" style="min-width:180px"></td><td><select class="un">${opsiUnit(p.unit_id)}</select></td><td><input class="jb" value="${esc(p.jabatan)}"></td>
     <td>${peran.filter(r => r.pegawai_id === p.id).map(r => `<span class="label">${esc(r.peran)}${r.lingkup_gudang ? ':' + esc(r.lingkup_gudang) : ''}${r.lingkup_unit_id ? ':' + esc(unit.find(u => u.id === r.lingkup_unit_id)?.nama) : ''} <a href="#" data-hapus="${r.id}" title="akhiri peran">×</a></span>`).join(' ')}
       <br><select class="pr"><option value="">+ peran</option>${DAFTAR_PERAN.map(r => `<option>${r}</option>`).join('')}</select></td>
     <td><button class="simpan">Simpan</button></td></tr>`).join('')}</table></div>`;
  $('#saring').oninput = e => { const k = e.target.value.toLowerCase(); $('#tp').querySelectorAll('tr[data-p]').forEach(tr => tr.hidden = !tr.dataset.nama.includes(k)); };
  $('#tp').querySelectorAll('tr[data-p]').forEach(tr => {
    tr.querySelector('.simpan').onclick = async () => {
      await q(sb.from('pegawai').update({ email: tr.querySelector('.em').value.trim().toLowerCase() || null, unit_id: tr.querySelector('.un').value || null, jabatan: tr.querySelector('.jb').value.trim() || null }).eq('id', tr.dataset.p));
      pesan('Tersimpan.');
    };
    tr.querySelector('.pr').onchange = async e => {
      const r = e.target.value; if (!r) return; const data = { pegawai_id: tr.dataset.p, peran: r };
      if (r === 'pj_gudang') { const g = prompt('Gudang (farmasi/alkes/lab/non_alkes):'); if (!g) return; data.lingkup_gudang = g.trim(); }
      if (r === 'atasan_unit') { const u = prompt('Nama unit yang dibawahi (persis seperti daftar unit):'); const un = unit.find(x => x.nama.toLowerCase() === (u || '').trim().toLowerCase()); if (!un) return pesan('Unit tidak ditemukan.', true); data.lingkup_unit_id = un.id; }
      const ket = prompt('Keterangan (mis. "Plt. selama cuti"), boleh kosong:'); if (ket) data.keterangan = ket;
      await q(sb.from('peran_pegawai').insert(data)); pesan('Peran ditambahkan.'); halamanAdmin();
    };
  });
  $('#tp').querySelectorAll('[data-hapus]').forEach(a => a.onclick = async e => {
    e.preventDefault(); if (!confirm('Akhiri peran ini per hari ini? (riwayat tetap tersimpan)')) return;
    const kemarin = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    await q(sb.from('peran_pegawai').update({ selesai: kemarin }).eq('id', a.dataset.hapus)); halamanAdmin();
  });
}

mulai();
