/* Perubahan Pagu untuk Perencana (versi 29, 31 Des 2026, masukan No. 99).
   Aturan total, kode, dan riwayat dijaga di basis data (migrasi 0050). */
'use strict';

const JENIS_PAGU = { geser: 'Geser antarpos', apbd_p: 'APBD-P' };
const selisihRp = n => Number(n) === 0 ? 'Rp0' : (n > 0 ? '+' : '−') + rp(Math.abs(n));
// "1.234.567", "Rp 1.234.567,00", "1,234,567", dan "1234567" menjadi 1234567. Kosong = null, tidak terbaca = NaN
function bacaNominal(t) {
  let s = String(t ?? '').replace(/[\s\u00a0]/g, '').replace(/^rp\.?/i, '');
  if (s === '') return null; if (/^[-–]$/.test(s)) return 0;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
  else if (/^\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.');
  return /^\d+(\.\d{1,2})?$/.test(s) ? Math.round(+s) : NaN;
}
const formatNominal = n => Number(n).toLocaleString('id-ID', { maximumFractionDigits: 2 });

// ---------- membaca salinan dari sheet RBA ----------
function pecahSalinan(teks) {
  const baris = [[]]; let sel = '', kutip = false; teks = teks.replace(/\r\n?/g, '\n');
  for (let i = 0; i < teks.length; i++) {
    const c = teks[i];
    if (kutip) { if (c === '"') { if (teks[i + 1] === '"') { sel += '"'; i++; } else kutip = false; } else sel += c; }
    else if (c === '"' && sel === '') kutip = true;
    else if (c === '\t' || c === '\n') { baris[baris.length - 1].push(sel.replace(/\s+/g, ' ').trim()); sel = ''; if (c === '\n') baris.push([]); }
    else sel += c;
  }
  baris[baris.length - 1].push(sel.replace(/\s+/g, ' ').trim());
  return baris.filter(b => b.some(Boolean));
}
/* Susunan sheet RBA: No, Uraian, (kosong), pagu, lalu bulan. Belanja modal memakai nomor yang sama dengan belanja operasi (2.1, 2.2, ...),
   jadi kodenya di SAPI diawali "M.". Rincian "e." di bawah 2.10.1 menjadi 2.10.1e. Baris kelompok (mis. 2.2) tidak dihitung. */
function bacaRba(teks, pos, tahun) {
  const kodeRapi = t => t.replace(/\.+$/, '').replace(/^m\./, 'M.'), polaKode = /^(M\.)?\d+(\.\d+)*[a-z]?$/;
  let data = [], aktif = true, modal = false, induk = '', kolomTahun = -1, total = [];
  for (const b of pecahSalinan(teks)) {
    const judul = b.find(Boolean);
    if (/^pendapatan$/i.test(judul)) { aktif = false; continue; }
    if (/^belanja( operasi)?$/i.test(judul) || /^belanja modal$/i.test(judul)) {
      if (/^belanja$/i.test(judul)) data = []; aktif = true; modal = /modal/i.test(judul); induk = '';
      const i = b.indexOf(String(tahun)); if (i > 0) kolomTahun = i; continue; }
    if (/^(pembiayaan|penerimaan pembiayaan|pengeluaran pembiayaan|surplus|jumlah total)/i.test(judul)) { aktif = false; continue; }
    if (/^total belanja/i.test(judul)) { total = b; continue; }
    if (!aktif) continue;
    let kode = kodeRapi(b[0]), nama = b[1] || '', awal = 1;
    const satu = b[0].match(/^((?:M\.)?\d+(?:\.\d+)+[a-z]?)\s+(\D.*)$/i); if (satu) { kode = kodeRapi(satu[1]); nama = satu[2]; }
    if (!b[0] && /^[a-z]\.?$/i.test(b[1] || '') && induk) { kode = induk + b[1][0].toLowerCase(); nama = b[2] || ''; awal = 2; }
    else if (polaKode.test(kode)) { if (modal && !kode.startsWith('M.')) kode = 'M.' + kode; induk = kode; } else continue;
    data.push({ kode, nama: Number.isFinite(bacaNominal(nama)) && nama ? '' : nama, sel: b, awal });
  }
  if (!data.length) return { galat: 'Kode pos tidak ditemukan. Salin mulai dari kolom No sampai kolom pagunya.' };
  const banyak = [], lebar = Math.max(...data.map(d => d.sel.length));
  for (let i = 1; i < lebar; i++) banyak[i] = data.filter(d => i >= d.awal && Number.isFinite(bacaNominal(d.sel[i])) && d.sel[i]).length;
  const puncak = Math.max(0, ...banyak.slice(1));
  if (!puncak) return { galat: 'Kolom pagu tidak ditemukan. Salin mulai dari kolom No sampai kolom pagunya.' };
  const kolom = kolomTahun > 0 && banyak[kolomTahun] ? kolomTahun : banyak.findIndex((n, i) => i > 0 && n >= puncak / 2);
  const semuaKode = [...new Set([...data.map(d => d.kode), ...pos.map(p => p.kode)])], anak = (k, daftar) => daftar.some(x => x !== k && (x.startsWith(k + '.') || (x.startsWith(k) && /^[a-z]$/.test(x.slice(k.length)))));
  const h = { ubah: new Map(), baru: [], kosong: [], rusak: [], ganda: [], kelompok: [], tidakAda: [], total: total[kolom] ? bacaNominal(total[kolom]) : null, kolom: kolom + 1, terbaca: 0 }, sudah = new Set(), kodeTempel = data.map(d => d.kode);
  for (const d of data) {
    const p = pos.find(x => x.kode.toLowerCase() === d.kode.toLowerCase()), mentah = d.sel[kolom] || '', n = bacaNominal(mentah);
    // pos belanja operasi selalu punya tiga tingkat (2.2.1); 2.5 tanpa "M." berarti kelompok, atau modal yang judulnya tidak ikut tersalin
    if (!p && (anak(d.kode, semuaKode) || /^\d+(\.\d+)?$/.test(d.kode))) { if (n > 0 && !anak(d.kode, kodeTempel)) h.kelompok.push(d.kode); continue; }
    if (sudah.has(d.kode)) { h.ganda.push(d.kode); continue; } sudah.add(d.kode);
    if (Number.isNaN(n)) { h.rusak.push(d.kode); continue; }
    if (p) { h.terbaca++; if (n === null && Number(p.pagu) > 0) h.kosong.push(p.kode); h.ubah.set(p.id, n || 0); }
    else if (n > 0) { h.terbaca++; h.baru.push(lengkapiPosBaru({ kode: d.kode, pekerjaan: d.nama, pagu: n }, pos, data)); }
  }
  h.ganda.forEach(k => { const p = pos.find(x => x.kode === k); if (p) h.ubah.delete(p.id); h.baru = h.baru.filter(b => b.kode !== k); });
  h.tidakAda = pos.filter(p => Number(p.pagu) > 0 && !sudah.has(p.kode)).map(p => p.kode);
  return h;
}
// Kelompok, tab, dan pilihan formulir mengikuti pos lain dengan awalan kode yang sama
function lengkapiPosBaru(b, pos, data = []) {
  const atas = b.kode.replace(/[a-z]$/, '').replace(/\.[^.]*$/, ''), saudara = pos.filter(p => p.kode.startsWith(atas + '.') && p.urut != null), modal = /^M\./.test(b.kode);
  const s = saudara.find(p => p.tab_pp) || saudara[0];
  return { belanja_modal: modal, grup: s?.grup || (modal ? 'Belanja Modal' : data.find(d => d.kode === atas)?.nama || ''), tab_pp: s?.tab_pp || (modal ? 'Belanja Modal' : ''), dipilih: !saudara.length || saudara.some(p => p.aktif), ...b };
}

// ---------- riwayat ----------
const KOLOM_PERUBAHAN = '*, pegawai(nama), formulir(id,nomor), perubahan_pagu_rinci(pagu_lama,pagu_baru,pos_baru,mata_anggaran(kode,pekerjaan,urut))';
const ambilPerubahan = tahun => q(sb.from('perubahan_pagu').select(KOLOM_PERUBAHAN).eq('tahun', tahun).order('urut', { ascending: false }).limit(200));
const tabelRincian = r => `<table class="tabel-kartu"><thead><tr><th>Pos</th><th class="angka">Pagu lama</th><th class="angka">Pagu baru</th><th class="angka">Selisih</th></tr></thead><tbody>${r.map(x => `<tr><td data-label="Pos"><div>${esc(x.kode)} ${esc(x.pekerjaan)}${x.baru ? ' <span class="label hijau">pos baru</span>' : ''}${x.catatan || ''}</div></td><td class="angka" data-label="Pagu lama">${rp(x.lama)}</td><td class="angka" data-label="Pagu baru">${rp(x.jadi)}</td><td class="angka" data-label="Selisih">${selisihRp(x.jadi - x.lama)}</td></tr>`).join('')}</tbody></table>`;
const rincianPerubahan = p => p.perubahan_pagu_rinci.map(x => ({ kode: x.mata_anggaran.kode, pekerjaan: x.mata_anggaran.pekerjaan, urut: x.mata_anggaran.urut ?? 1e6, lama: Number(x.pagu_lama), jadi: Number(x.pagu_baru), baru: x.pos_baru })).sort((a, b) => a.urut - b.urut);
const totalPerubahan = p => Number(p.total_lama) === Number(p.total_baru) ? `Total tetap ${rp(p.total_baru)}` : `Total ${rp(p.total_lama)} menjadi ${rp(p.total_baru)}`;
const riwayatPagu = daftar => kotak('Riwayat perubahan pagu', daftar.length ? `<table class="tabel-kartu"><thead><tr><th>Perubahan</th><th>Alasan</th><th>Pos berubah</th><th>Total</th></tr></thead><tbody>${daftar.map(p => `<tr><td data-label="Perubahan"><div><a href="#/pagu/${p.id}">Ke-${p.urut}</a> · ${JENIS_PAGU[p.jenis]}<div class="kecil">${waktu(p.pada)}<br>${esc(p.pegawai?.nama)}</div></div></td>
  <td data-label="Alasan"><div>${esc(p.alasan)}${p.lintas_modal ? '<div class="kecil teks-merah">antara modal dan non-modal</div>' : ''}</div></td><td data-label="Pos berubah">${p.perubahan_pagu_rinci.length} pos</td><td data-label="Total">${totalPerubahan(p)}</td></tr>`).join('')}</tbody></table>` : '<p class="kecil">Belum ada perubahan pagu.</p>');

async function rincianSatuPerubahan(id) {
  const isi = $('#isi'), p = (await q(sb.from('perubahan_pagu').select(KOLOM_PERUBAHAN).eq('id', id)))[0], jejak = [['#/anggaran', 'Anggaran']];
  if (!p) { isi.innerHTML = judulHalaman('Perubahan pagu', [...jejak, ['', 'Perubahan pagu']]) + '<p>Perubahan pagu ini tidak ditemukan.</p>'; return; }
  isi.innerHTML = `${judulHalaman(`Perubahan pagu ke-${p.urut} tahun ${p.tahun}`, [...jejak, ['', 'Perubahan ke-' + p.urut]])}${ambilNotis()}
    ${kotak(JENIS_PAGU[p.jenis], `${isiTabel([['Waktu', waktu(p.pada)], ['Diubah oleh', esc(p.pegawai?.nama)], ['Alasan', esc(p.alasan), true], ['Total pagu', totalPerubahan(p)], ['Dari pemeriksaan formulir', p.formulir ? `<a href="#/f/${p.formulir.id}">${esc(p.formulir.nomor)}</a>` : '']])}
    ${p.lintas_modal ? '<div class="notis kuning">Perubahan ini memindahkan pagu antara belanja modal dan non-modal.</div>' : ''}${tabelRincian(rincianPerubahan(p))}`)}`;
}

// ---------- halaman Perubahan Pagu ----------
async function halamanPagu(id) {
  const isi = $('#isi'); isi.innerHTML = '<p>Memuat…</p>';
  const tahun = KONFIG.tahunAnggaranBawaan, jejak = [['#/anggaran', 'Anggaran'], ['', 'Perubahan pagu']];
  if (!bisaBukaAnggaran()) { isi.innerHTML = judulHalaman('Perubahan pagu', [['', 'Perubahan pagu']]) + '<p>Halaman ini untuk pejabat pengelola anggaran.</p>'; return; }
  if (id) return rincianSatuPerubahan(id);
  if (!punya('perencana')) { isi.innerHTML = judulHalaman('Perubahan pagu', jejak) + '<p>Pagu diubah oleh Perencana. Riwayatnya bisa dilihat di menu <a href="#/anggaran">Anggaran</a>.</p>'; return; }
  const giliranIni = giliranHalaman, [semua, daftar] = await Promise.all([q(sb.from('mata_anggaran').select('id,kode,grup,pekerjaan,pagu,belanja_modal,aktif,urut,tab_pp').eq('tahun', tahun).order('urut').order('kode')), ambilPerubahan(tahun)]);
  const pos = semua.filter(p => p.urut != null || Number(p.pagu) > 0).map(p => ({ ...p, pagu: Number(p.pagu) }));
  const pakai = new Map((pos.length ? await rpc('anggaran_pos', { p_ma: pos.map(p => p.id) }) : []).map(p => [p.id, Number(p.terpakai) + Number(p.akan)]));
  if (giliranIni !== giliranHalaman) return;
  const kunci = `pagu:${S.saya.id}:${tahun}`, D = { jenis: 'geser', alasan: '', nilai: {}, baru: [] };
  let pulih = false; try { const d = JSON.parse(sessionStorage.getItem(kunci)); if (d) { Object.assign(D, d); D.nilai = Object.fromEntries(Object.entries(D.nilai).filter(([k]) => pos.some(p => p.id === k))); pulih = Object.keys(D.nilai).length + D.baru.length > 0; } } catch (e) { }
  const simpanDraf = () => { try { sessionStorage.setItem(kunci, JSON.stringify(D)); } catch (e) { } }, hapus = () => { try { sessionStorage.removeItem(kunci); } catch (e) { } };
  const nilaiPos = p => p.id in D.nilai ? bacaNominal(D.nilai[p.id]) : p.pagu, berubah = () => pos.filter(p => p.id in D.nilai && nilaiPos(p) !== p.pagu);
  const lama = pos.reduce((t, p) => t + p.pagu, 0), hitung = () => pos.reduce((t, p) => t + (nilaiPos(p) || 0), 0) + D.baru.reduce((t, b) => t + (bacaNominal(b.pagu) || 0), 0);
  const grup = [...new Set(pos.map(p => p.grup))], tab = [...new Set(semua.map(p => p.tab_pp).filter(Boolean))].sort();
  isi.innerHTML = `${judulHalaman('Perubahan pagu BLUD ' + tahun, jejak)}${ambilNotis()}
    <div id="pg-ubah">${pulih ? '<div class="notis kuning">Isian yang belum disimpan dipulihkan. <button class="tautan" id="pg-buang">Buang isian ini</button></div>' : ''}
    ${kotak('Jenis perubahan', `<div class="pilih-jenis"><label><input type="radio" name="pg-jenis" value="geser"> <span><b>Geser antarpos</b><br><span class="kecil">Total pagu harus tetap ${rp(lama)}.</span></span></label><label><input type="radio" name="pg-jenis" value="apbd_p"> <span><b>APBD-P</b><br><span class="kecil">Total pagu boleh berubah.</span></span></label></div>`)}
    ${kotak('Tempel dari sheet RBA', `<p class="kecil">Di sheet RBA, pilih tabelnya mulai dari kolom No sampai kolom pagu ${tahun}, termasuk baris judul BELANJA MODAL, lalu salin dan tempel di sini. Pagu di bawah terisi sendiri dan belum disimpan.</p><textarea id="pg-tempel" data-ingat="1" rows="3" placeholder="Tempel di sini (Ctrl+V atau ⌘V)"></textarea><div id="pg-hasil" aria-live="polite"></div>`)}
    ${kotak('Pagu per pos', `<div class="grid"><label>Cari pos<input id="pg-cari" placeholder="kode atau nama pos"></label><label class="sebaris"><input type="checkbox" id="pg-hanya"> Hanya yang berubah</label></div>
      <table class="tabel-kartu tabel-pagu"><thead><tr><th>Pos</th><th class="angka">Pagu sekarang</th><th class="angka">Sudah dan akan terpakai</th><th class="angka">Pagu baru</th><th class="angka">Selisih</th></tr></thead><tbody>${grup.map((g, i) => `<tr class="grup" data-grup="${i}"><td colspan="5">${esc(g)}</td></tr>` + pos.filter(p => p.grup === g).map(p => `<tr data-id="${p.id}" data-g="${i}" data-cari="${esc((p.kode + ' ' + p.pekerjaan).toLowerCase())}"><td data-label="Pos"><div>${esc(p.kode)} ${esc(p.pekerjaan)}<div class="kecil teks-merah" data-ingat></div></div></td><td class="angka" data-label="Pagu sekarang">${rp(p.pagu)}</td><td class="angka" data-label="Sudah dan akan terpakai">${rp(pakai.get(p.id) || 0)}</td><td class="angka" data-label="Pagu baru"><input class="pagu-baru" inputmode="numeric" autocomplete="off" aria-label="Pagu baru ${esc(p.kode)}"></td><td class="angka" data-label="Selisih" data-selisih></td></tr>`).join('')).join('')}</tbody></table>
      <h4>Pos baru</h4><div id="pg-baru"></div><button class="kedua" id="pg-tambah">+ Tambah pos baru</button>`)}
    <div class="lajur-simpan"><div id="pg-ringkas" aria-live="polite"></div><button class="besar" id="pg-periksa">Periksa perubahan</button></div></div>
    <div id="pg-cek" hidden></div>${riwayatPagu(daftar)}`;

  const segarkan = () => {
    const baru = hitung(), s = baru - lama, n = berubah().length + D.baru.length, rusak = pos.some(p => Number.isNaN(nilaiPos(p)));
    pos.forEach(p => {
      const tr = $(`tr[data-id="${p.id}"]`, isi), v = nilaiPos(p), ganti = v !== p.pagu; tr.classList.toggle('berubah', ganti);
      $('[data-selisih]', tr).textContent = !ganti ? '' : Number.isNaN(v) ? '' : selisihRp((v || 0) - p.pagu);
      $('[data-ingat]', tr).textContent = Number.isNaN(v) ? 'Angkanya tidak terbaca.' : v === null ? 'Isi 0 bila pagunya dikosongkan.' : ganti && v < (pakai.get(p.id) || 0) ? `Kurang ${rp((pakai.get(p.id) || 0) - v)} dari yang sudah dan akan terpakai.` : '';
    });
    const pas = D.jenis === 'apbd_p' || s === 0;
    $('#pg-ringkas').innerHTML = `<b>${n ? n + ' pos berubah' : 'Belum ada yang berubah'}</b><br>Total ${rp(baru)} <span class="${pas ? '' : 'teks-merah'}">${s === 0 ? '(tetap)' : `(${s > 0 ? 'lebih' : 'kurang'} ${rp(Math.abs(s))}${pas ? '' : ', harus nol'})`}</span>`;
    $('#pg-periksa').disabled = !n || !pas || rusak || berubah().some(p => nilaiPos(p) === null);
    saring();
  };
  const saring = () => {
    const c = $('#pg-cari').value.trim().toLowerCase(), hanya = $('#pg-hanya').checked;
    isi.querySelectorAll('tr[data-id]').forEach(t => { t.hidden = !t.dataset.cari.includes(c) || (hanya && !t.classList.contains('berubah')); });
    isi.querySelectorAll('tr.grup').forEach(t => { t.hidden = !$(`tr[data-g="${t.dataset.grup}"]:not([hidden])`, isi); });
  };
  const isiAngka = () => pos.forEach(p => { const i = $(`tr[data-id="${p.id}"] .pagu-baru`, isi), v = nilaiPos(p); i.value = Number.isFinite(v) && v !== null ? formatNominal(v) : D.nilai[p.id] ?? ''; });
  const gambarBaru = () => {
    $('#pg-baru').innerHTML = D.baru.map((b, i) => `<div class="pos-baru" data-i="${i}"><div class="grid"><label>Kode <span class="wajib">*</span><input data-k="kode" value="${esc(b.kode)}" placeholder="mis. 2.8.7 atau M.2.4"></label>
      <label>Nama pos <span class="wajib">*</span><input data-k="pekerjaan" value="${esc(b.pekerjaan)}"></label><label>Pagu (Rp) <span class="wajib">*</span><input data-k="pagu" inputmode="numeric" value="${b.pagu === '' || b.pagu == null ? '' : Number.isFinite(bacaNominal(b.pagu)) ? formatNominal(bacaNominal(b.pagu)) : esc(b.pagu)}"></label>
      <label>Kelompok <span class="wajib">*</span><input data-k="grup" list="pg-grup" value="${esc(b.grup)}"></label><label>Tab di Kertas Kerja PP<select data-k="tab_pp"><option value="">(tidak masuk tab khusus)</option>${tab.map(t => `<option ${t === b.tab_pp ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label></div>
      <label class="sebaris"><input type="checkbox" data-k="belanja_modal" ${b.belanja_modal ? 'checked' : ''}> Belanja modal</label><label class="sebaris"><input type="checkbox" data-k="dipilih" ${b.dipilih ? 'checked' : ''}> Bisa dipilih di formulir</label><button class="tautan teks-merah" data-hapus="${i}">Hapus pos ini</button></div>`).join('') + `<datalist id="pg-grup">${grup.map(g => `<option value="${esc(g)}">`).join('')}</datalist>`;
    $('#pg-baru').querySelectorAll('[data-k]').forEach(e => { const i = +e.closest('.pos-baru').dataset.i, k = e.dataset.k, simpan = () => { D.baru[i][k] = e.type === 'checkbox' ? e.checked : e.value; simpanDraf(); segarkan(); };
      e.oninput = simpan; if (k === 'kode') e.onchange = () => { const b = D.baru[i]; b.kode = b.kode.trim().replace(/^m\./, 'M.'); const { grup: g, tab_pp: t, belanja_modal: m, dipilih: d } = lengkapiPosBaru({ kode: b.kode }, pos); if (!b.grup) Object.assign(b, { grup: g, tab_pp: t, belanja_modal: m, dipilih: d }); simpanDraf(); gambarBaru(); };
      if (k === 'pagu') e.onblur = () => { const v = bacaNominal(e.value); if (Number.isFinite(v) && v !== null) e.value = formatNominal(v); }; });
    $('#pg-baru').querySelectorAll('[data-hapus]').forEach(b => b.onclick = () => { D.baru.splice(+b.dataset.hapus, 1); simpanDraf(); gambarBaru(); segarkan(); });
  };
  isi.querySelectorAll('[name=pg-jenis]').forEach(r => { r.checked = r.value === D.jenis; r.onchange = () => { D.jenis = r.value; simpanDraf(); segarkan(); }; });
  isi.querySelectorAll('.pagu-baru').forEach(i => { const id2 = i.closest('tr').dataset.id, p = pos.find(x => x.id === id2);
    i.oninput = () => { D.nilai[id2] = i.value; if (nilaiPos(p) === p.pagu) delete D.nilai[id2]; simpanDraf(); segarkan(); };
    i.onblur = () => { const v = bacaNominal(i.value); if (Number.isFinite(v) && v !== null) i.value = formatNominal(v); }; });
  $('#pg-cari').oninput = saring; $('#pg-hanya').onchange = saring;
  $('#pg-tambah').onclick = () => { D.baru.push({ kode: '', pekerjaan: '', pagu: '', grup: '', tab_pp: '', belanja_modal: false, dipilih: true }); simpanDraf(); gambarBaru(); segarkan(); $('#pg-baru .pos-baru:last-of-type [data-k=kode]')?.focus(); };
  if ($('#pg-buang')) $('#pg-buang').onclick = () => { hapus(); halamanPagu(); };
  $('#pg-tempel').oninput = e => {
    if (!e.target.value.trim()) return;
    const h = bacaRba(e.target.value, pos, tahun), w = $('#pg-hasil'); e.target.value = '';
    if (h.galat) { w.innerHTML = `<div class="notis merah">${esc(h.galat)}</div>`; return; }
    h.ubah.forEach((v, k) => { if (v === pos.find(p => p.id === k).pagu) delete D.nilai[k]; else D.nilai[k] = String(v); });
    h.baru.forEach(b => { const i = D.baru.findIndex(x => x.kode === b.kode); if (i < 0) D.baru.push(b); else D.baru[i].pagu = b.pagu; });
    simpanDraf(); isiAngka(); gambarBaru(); $('#pg-hanya').checked = berubah().length > 0; segarkan();
    const kini = hitung(), ket = [];
    if (h.kosong.length) ket.push(`Pagu kosong di sheet dibaca Rp0: ${h.kosong.join(', ')}.`);
    if (h.rusak.length) ket.push(`Angkanya tidak terbaca, jadi tidak diubah: ${h.rusak.join(', ')}.`);
    if (h.ganda.length) ket.push(`Kodenya muncul lebih dari sekali, jadi tidak diubah: ${[...new Set(h.ganda)].join(', ')}.`);
    if (h.kelompok.length) ket.push(`${h.kelompok.join(', ')} adalah nomor kelompok, jadi dilewati. Kalau ini belanja modal, salin juga baris judul BELANJA MODAL.`);
    if (h.tidakAda.length) ket.push(h.tidakAda.length > 8 ? `${h.tidakAda.length} pos lain tidak ada di salinan, jadi tidak diubah.` : `Tidak ada di salinan, jadi tidak diubah: ${h.tidakAda.join(', ')}.`);
    if (h.total !== null && Number.isFinite(h.total) && h.total !== kini) ket.push(`Total di sheet ${rp(h.total)}, sedangkan total di sini ${rp(kini)}. Periksa selisih ${rp(Math.abs(h.total - kini))}.`);
    w.innerHTML = `<div class="notis hijau">${h.terbaca} pos terbaca. ${berubah().length + D.baru.length ? `${berubah().length} pagu berubah${D.baru.length ? ` dan ${D.baru.length} pos baru` : ''}.` : 'Pagunya sama dengan yang ada di SAPI.'}${h.total !== null && h.total === kini ? ' Totalnya sama dengan sheet.' : ''}</div>${ket.map(k => `<div class="notis kuning">${esc(k)}</div>`).join('')}`;
  };

  $('#pg-periksa').onclick = () => {
    const kurang = D.baru.find(b => !b.kode.trim() || !b.pekerjaan.trim() || !b.grup.trim() || !Number.isFinite(bacaNominal(b.pagu)) || bacaNominal(b.pagu) === null);
    if (kurang) return pesan(`Lengkapi kode, nama, pagu, dan kelompok pos baru${kurang.kode ? ' ' + kurang.kode : ''}.`, true);
    const kodeBaru = D.baru.map(b => b.kode.trim().toLowerCase()), sama = D.baru.find((b, i) => semua.some(p => p.kode.toLowerCase() === kodeBaru[i]) || kodeBaru.indexOf(kodeBaru[i]) !== i);
    if (sama) return pesan(`Kode ${sama.kode} sudah dipakai.`, true);
    const ubah = berubah(), daftarUbah = ubah.map(p => { const n = nilaiPos(p), k = (pakai.get(p.id) || 0) - n; return { kode: p.kode, pekerjaan: p.pekerjaan, lama: p.pagu, jadi: n, kurang: k,
      catatan: (k > 0 ? `<div class="kecil teks-merah">Kurang ${rp(k)} dari yang sudah dan akan terpakai.</div>` : '') + (!p.aktif && p.pagu === 0 ? '<div class="kecil">Mulai bisa dipilih di formulir.</div>' : '') }; })
      .concat(D.baru.map(b => ({ kode: b.kode.trim(), pekerjaan: b.pekerjaan, lama: 0, jadi: bacaNominal(b.pagu), baru: true, kurang: 0, catatan: `<div class="kecil">${esc(b.grup)}${b.dipilih ? '' : ' · tidak bisa dipilih di formulir'}</div>` })));
    const modal = ubah.filter(p => p.belanja_modal).reduce((t, p) => t + nilaiPos(p) - p.pagu, 0) + D.baru.filter(b => b.belanja_modal).reduce((t, b) => t + bacaNominal(b.pagu), 0), total = hitung(), lewat = daftarUbah.filter(x => x.kurang > 0).length;
    $('#pg-ubah').hidden = true; const w = $('#pg-cek'); w.hidden = false;
    w.innerHTML = kotak('Periksa sebelum disimpan', `${isiTabel([['Jenis', JENIS_PAGU[D.jenis]], ['Total sebelum', rp(lama)], ['Total sesudah', rp(total) + (total === lama ? ' (tetap)' : ` (${selisihRp(total - lama)})`)]])}
      ${lewat ? `<div class="notis kuning">${lewat} pos menjadi lebih kecil daripada yang sudah dan akan terpakai. Perubahan tetap bisa disimpan.</div>` : ''}
      ${modal !== 0 ? `<div class="notis kuning">Pagu belanja modal ${modal > 0 ? 'bertambah' : 'berkurang'} ${rp(Math.abs(modal))}. ${D.jenis === 'geser' ? 'Pastikan ke PPKD dulu, karena pergeseran di luar pagu jenis belanja DPA tidak cukup dilakukan secara internal (Permendagri 79/2018 Pasal 61).' : ''}</div>` : ''}
      ${tabelRincian(daftarUbah)}<label>Alasan <span class="wajib">*</span><textarea id="pg-alasan" maxlength="1000" placeholder="mis. kebutuhan reagen triwulan II lebih besar dari rencana">${esc(D.alasan)}</textarea></label>
      <p class="kecil">Pagu langsung berlaku setelah disimpan, dan PPTK serta Kepala Puskesmas mendapat pemberitahuan.</p><div class="baris-tombol"><button class="besar" id="pg-simpan">Simpan perubahan pagu</button><button class="kedua" id="pg-kembali">Kembali mengubah</button></div>`);
    window.scrollTo(0, 0); $('#pg-alasan').oninput = e => { D.alasan = e.target.value; simpanDraf(); };
    $('#pg-kembali').onclick = () => { w.hidden = true; w.innerHTML = ''; $('#pg-ubah').hidden = false; };
    tekan($('#pg-simpan'), async () => {
      if (!D.alasan.trim()) return pesan('Tulis alasan perubahan.', true);
      const idBaru = await rpc('ubah_pagu', { p_tahun: tahun, p_jenis: D.jenis, p_alasan: D.alasan.trim(), p_baris: ubah.map(p => ({ id: p.id, lama: p.pagu, baru: nilaiPos(p) })), p_baru: D.baru.map(b => ({ ...b, kode: b.kode.trim(), pagu: bacaNominal(b.pagu) })) });
      hapus(); setNotis('✓ Pagu sudah diubah dan langsung berlaku. PPTK dan Kepala Puskesmas diberi tahu.'); location.hash = '#/pagu/' + idBaru;
    });
  };
  isiAngka(); gambarBaru(); segarkan();
}
