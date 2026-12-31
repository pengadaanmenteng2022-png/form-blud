/* Anggaran, persetujuan ulang, survei harga, penetapan HPS, serta dokumen Excel dan Word (versi 20, 30 Des 2026).
   Dimuat sebelum aplikasi.js dan memakai alat bantu di sana. Aturan dijaga di basis data (migrasi 0039-0041). */
'use strict';

const isiTabel = baris => `<dl class="data">${baris.filter(b => b[1]).map(([t, v, penuh]) => `<div${penuh ? ' class="penuh"' : ''}><dt>${t}</dt><dd>${v}</dd></div>`).join('')}</dl>`;

// ---------- pemberitahuan di Beranda ----------
async function kotakPemberitahuan() {
  const d = await rpc('pemberitahuan_saya');
  if (!d.length) return '';
  return `<section class="kartu notifikasi"><div class="kartu-judul"><h3>Pemberitahuan</h3><span class="angka-besar">${d.length}</span></div>
    <ul>${d.map(n => `<li><div>${esc(n.isi)}<div class="kecil">${waktu(n.dibuat_pada)} · <a href="#/${n.paket_id ? 'p/' + n.paket_id + (n.jenis === 'dokumen_terbit' ? '?tab=surat' : '') : 'f/' + n.formulir_id}">Buka ${n.paket_id ? 'paket' : 'formulir'}</a></div></div>
      <button class="kedua kecil-tombol" data-baca="${n.id}">Tandai sudah dibaca</button></li>`).join('')}</ul></section>`;
}
function pasangPemberitahuan() {
  document.querySelectorAll('[data-baca]').forEach(b => tekan(b, async () => {
    await rpc('baca_pemberitahuan', { p_id: +b.dataset.baca });
    const li = b.closest('li'), k = li.closest('section'); li.remove();
    const sisa = k.querySelectorAll('li').length; if (sisa) $('.angka-besar', k).textContent = sisa; else k.remove();
  }));
}

// ---------- pagu, terpakai, akan terpakai, sisa ----------
// permintaan: Map(id mata anggaran -> nilai yang sedang diperiksa), tidak ikut dihitung di "akan terpakai"
async function panelAnggaran(wadah, permintaan, { formulir = null, paket = null, judul = 'Ketersediaan anggaran', label = 'Permintaan ini', ulang = null } = {}) {
  const ids = [...permintaan.keys()].filter(Boolean);
  if (!wadah || !ids.length) return [];
  const pos = await rpc('anggaran_pos', { p_ma: ids, p_formulir: formulir, p_paket: paket });
  if (!pos.length) return [];
  const bisaGeser = punya('perencana') && ulang;
  wadah.innerHTML = kotak(judul, pos.map(p => {
    const minta = permintaan.get(p.id) || 0, akhir = Number(p.sisa) - minta, puncak = Math.max(Number(p.pagu), Number(p.terpakai) + Number(p.akan) + minta, 1), lebar = n => Math.max(0, Number(n)) / puncak * 100;
    return `<div class="pos-anggaran ${akhir < 0 ? 'lewat' : ''}"><div class="pos-judul"><b>${esc(p.kode)} ${esc(p.pekerjaan)}</b>${akhir < 0 ? ' <span class="label merah">⚠ melebihi pagu</span>' : ''}</div>
      <dl class="angka-pos"><div><dt>Pagu</dt><dd>${rp(p.pagu)}</dd></div><div><dt><i class="w1"></i>Sudah terpakai</dt><dd>${rp(p.terpakai)}</dd></div><div><dt><i class="w2"></i>Akan terpakai</dt><dd>${rp(p.akan)}</dd></div>
      ${minta ? `<div><dt><i class="w3"></i>${esc(label)}</dt><dd>${rp(minta)}</dd></div>` : ''}<div class="hasil"><dt>${minta ? 'Sisa setelah ini' : 'Sisa'}</dt><dd>${akhir < 0 ? '−' + rp(-akhir) : rp(akhir)}</dd></div></dl>
      <div class="lajur-pagu" aria-hidden="true"><i class="w1" style="width:${lebar(p.terpakai)}%"></i><i class="w2" style="width:${lebar(p.akan)}%"></i><i class="w3" style="width:${lebar(minta)}%"></i>${akhir < 0 ? `<b style="left:${lebar(p.pagu)}%"></b>` : ''}</div>
      ${akhir < 0 ? `<p class="kecil teks-merah">Kurang ${rp(-akhir)}. Permintaan tetap bisa dilanjutkan, dan PPTK serta KPA mendapat pemberitahuan.</p>` : ''}
      <div class="baris-tombol"><button class="kedua kecil-tombol" data-rinci="${p.id}">Lihat rincian pemakaian</button>${bisaGeser ? `<button class="kedua kecil-tombol" data-geser="${p.id}" data-kurang="${akhir < 0 ? -akhir : ''}">Tambah pagu dari pos lain</button>` : ''}</div>
      <div data-wadah="${p.id}"></div></div>`;
  }).join('') + '<details class="jelas"><summary>Arti "akan terpakai"</summary><div>"Akan terpakai" adalah permintaan yang sudah diparaf Perencana atau disetujui tetapi belum dipesan. Belanja di luar SAPI dibaca dari Kertas Kerja Perencana.</div></details>');
  wadah.querySelectorAll('[data-rinci]').forEach(b => tekan(b, async () => {
    const w = $(`[data-wadah="${b.dataset.rinci}"]`, wadah);
    if (w.dataset.isi === 'rinci') { w.innerHTML = ''; w.dataset.isi = ''; return; }
    const r = await rpc('anggaran_rinci', { p_ma: b.dataset.rinci }); w.dataset.isi = 'rinci';
    w.innerHTML = r.length ? `<table class="tabel-kartu"><thead><tr><th>Kelompok</th><th>Nomor</th><th>Uraian</th><th>Tanggal</th><th class="angka">Nilai</th></tr></thead><tbody>${r.map(x => `<tr><td data-label="Kelompok"><div>${x.jenis === 'akan' ? 'Akan terpakai' : 'Sudah terpakai'}<div class="kecil">${esc(x.tahap)}</div></div></td>
      <td data-label="Nomor">${x.paket_id || x.formulir_id ? `<a href="#/${x.paket_id ? 'p/' + x.paket_id : 'f/' + x.formulir_id}">${esc(x.nomor)}</a>` : esc(x.nomor || '-')}</td><td data-label="Uraian"><div>${esc(x.uraian)}</div></td><td data-label="Tanggal">${tgl(x.tanggal)}</td><td class="angka" data-label="Nilai">${rp(x.nilai)}</td></tr>`).join('')}</tbody></table>` : '<p class="kecil">Belum ada pemakaian pada pos ini.</p>';
  }));
  wadah.querySelectorAll('[data-geser]').forEach(b => tekan(b, async () => {
    const w = $(`[data-wadah="${b.dataset.geser}"]`, wadah), ke = pos.find(p => p.id === b.dataset.geser), tahun = (await q(sb.from('mata_anggaran').select('tahun').eq('id', ke.id)))[0].tahun;
    const semua = await q(sb.from('mata_anggaran').select('id,kode,pekerjaan,grup,pagu,belanja_modal').eq('tahun', tahun).eq('aktif', true).gt('pagu', 0).neq('id', ke.id).order('grup').order('kode'));
    const sisa = new Map((await rpc('anggaran_pos', { p_ma: semua.map(m => m.id), p_formulir: formulir, p_paket: paket })).map(p => [p.id, p]));
    w.dataset.isi = 'geser';
    w.innerHTML = `<div class="kotak-geser"><h4>Geser anggaran ke ${esc(ke.kode)} ${esc(ke.pekerjaan)}</h4><div class="grid">
      <label class="penuh">Diambil dari pos <span class="wajib">*</span><select id="g-dari"><option value="">(pilih pos)</option>${semua.map(m => `<option value="${m.id}">${esc(m.kode)} ${esc(m.pekerjaan)} · sisa ${rp(sisa.get(m.id)?.sisa ?? m.pagu)}</option>`).join('')}</select></label>
      <label>Nilai yang digeser (Rp) <span class="wajib">*</span><input id="g-nilai" type="number" min="1" step="any" value="${esc(b.dataset.kurang)}"></label>
      <label class="penuh">Alasan <span class="wajib">*</span><textarea id="g-alasan" placeholder="mis. kebutuhan pemeliharaan AC lebih besar dari rencana"></textarea></label></div>
      <div id="g-ingat"></div><button id="g-simpan">Geser anggaran</button> <button class="kedua" id="g-batal">Batal</button>
      <details class="jelas"><summary>Akibat pergeseran</summary><div>Pagu kedua pos langsung berubah, termasuk di Kertas Kerja Perencana, dan tercatat di riwayat pergeseran.</div></details></div>`;
    const ingat = () => {
      const m = semua.find(x => x.id === $('#g-dari').value), n = +$('#g-nilai').value || 0, t = [];
      if (m && m.belanja_modal !== ke.belanja_modal) t.push(`Pergeseran ini antara belanja modal dan non-modal. Pastikan ke PPKD dulu, karena pergeseran di luar pagu jenis belanja DPA tidak cukup dilakukan secara internal (Permendagri 79/2018 Pasal 61).`);
      if (m && n > Number(sisa.get(m.id)?.sisa ?? m.pagu)) t.push('Nilainya melebihi sisa pos asal, sehingga pos asal akan melewati pagu.');
      $('#g-ingat').innerHTML = t.map(x => `<div class="notis kuning">${x}</div>`).join('');
    };
    $('#g-dari').onchange = ingat; $('#g-nilai').oninput = ingat;
    $('#g-batal').onclick = () => { w.innerHTML = ''; w.dataset.isi = ''; };
    tekan($('#g-simpan'), async () => {
      if (!$('#g-dari').value) return pesan('Pilih pos asal.', true);
      if (!(+$('#g-nilai').value > 0)) return pesan('Isi nilai yang digeser.', true);
      if (!$('#g-alasan').value.trim()) return pesan('Tulis alasan pergeseran.', true);
      await rpc('geser_anggaran', { p_dari: $('#g-dari').value, p_ke: ke.id, p_nilai: +$('#g-nilai').value, p_alasan: $('#g-alasan').value.trim(), p_formulir: formulir });
      pesan('Anggaran sudah digeser.'); ulang();
    });
  }));
  return pos;
}

// ---------- persetujuan ulang ----------
const TAHAP_ULANG = { menunggu_perencana: 'menunggu telaah Perencana', menunggu_pemohon: 'menunggu persetujuan pemohon atas penyesuaian', menunggu_pptk: 'menunggu persetujuan PPTK', menunggu_kapus: 'menunggu persetujuan KPA', disetujui: 'sudah disetujui kembali', dikembalikan_ppk: 'dikembalikan ke PPK' };
const naskahUlang = u => `<div class="naskah-ulang"><h4>${esc(u.naskah.judul)}</h4>${u.naskah.alinea.map(a => `<p>${esc(a)}</p>`).join('')}</div>`;
async function gambarUlang(wadah, daftar, ulang) {
  if (!wadah || !daftar.length) return;
  const aktif = daftar.filter(u => !['disetujui', 'dikembalikan_ppk'].includes(u.status)), lama = daftar.filter(u => !aktif.includes(u));
  wadah.innerHTML = aktif.map(u => {
    const ajukan = u.status === 'menunggu_perencana' && u.giliran, tampilHarga = u.item.some(i => i.harga_baru != null);
    const beda = i => Number(i.jumlah_baru) !== Number(i.jumlah_lama), bedaSpek = i => (i.spek_baru || '') !== (i.spek_lama || '');
    return `<div data-ulang="${u.id}">${kotak(`Persetujuan ulang <span class="kecil">${esc(u.nomor_paket)}, ${TAHAP_ULANG[u.status]}</span>`, `
      ${u.catatan_kembali ? `<div class="notis kuning"><b>Dikembalikan dengan catatan:</b> ${esc(u.catatan_kembali)}</div>` : ''}${naskahUlang(u)}
      <table class="tabel-kartu"><thead><tr><th>Barang/jasa</th><th class="angka">Jumlah</th>${tampilHarga ? '<th class="angka">Harga semula</th><th class="angka">Harga hasil survei</th>' : ''}</tr></thead><tbody>${u.item.map(i => `<tr><td data-label="Barang/jasa"><div><b>${esc(i.nama)}</b>
        ${ajukan ? `<label class="kecil">Spesifikasi<textarea class="ul-spek" data-item="${i.item_id}" rows="2">${esc(i.spek_baru)}</textarea></label>` : `<div class="kecil">${bedaSpek(i) ? `<s>${esc(i.spek_lama || '(tanpa spesifikasi)')}</s><br>` : ''}${esc(i.spek_baru)}</div>`}</div></td>
        <td class="angka" data-label="Jumlah">${ajukan ? `<span><input class="ul-jml" data-item="${i.item_id}" data-lama="${i.jumlah_lama}" data-harga="${i.harga_baru}" data-nama="${esc(i.nama)}" data-satuan="${esc(i.satuan)}" type="number" min="0" step="any" value="${Number(i.jumlah_baru)}" aria-label="Jumlah ${esc(i.nama)}" style="max-width:110px"> ${esc(i.satuan)}</span>` : `<span>${beda(i) ? `<s>${angka(i.jumlah_lama)}</s> → <b>${angka(i.jumlah_baru)}</b>` : angka(i.jumlah_lama)} ${esc(i.satuan)}</span>`}</td>
        ${tampilHarga ? `<td class="angka" data-label="Harga semula">${rp(i.harga_lama)}</td><td class="angka" data-label="Harga hasil survei">${rp(i.harga_baru)}</td>` : ''}</tr>`).join('')}</tbody></table>
      <div class="ul-anggaran"></div>
      ${ajukan ? `<p class="total">Nilai yang diajukan: <span class="ul-total">${rp(u.nilai_baru)}</span></p>
        <label>Penyesuaian <span class="kecil">(wajib bila jumlah atau spesifikasi diubah)</span><textarea class="ul-sesuai">${esc(u.penyesuaian)}</textarea></label>
        <label>Hasil telaah Perencana <span class="wajib">*</span><textarea class="ul-telaah">${esc(u.telaah || 'anggaran tersedia dan mencukupi')}</textarea></label>
        <p class="kecil">Kalimat ini masuk ke catatan yang dibaca KPA.</p><details class="jelas"><summary>Penjelasan</summary><div>Bila jumlah atau spesifikasi berubah, pemohon diminta menyetujui dulu sebelum PPTK dan KPA.</div></details>
        <div class="baris-tombol"><button class="besar" data-terus>Ajukan untuk persetujuan ulang</button><button class="kedua-bahaya" data-balik>Kembalikan ke PPK…</button></div>`
      : u.giliran ? `<label>Catatan (wajib bila dikembalikan)<textarea class="ul-catatan"></textarea></label><div class="baris-tombol"><button class="besar" data-setuju>${u.status === 'menunggu_kapus' ? 'Setujui kembali (terbitkan surat pengganti)' : 'Setujui'}</button><button class="kedua-bahaya" data-balik>Kembalikan ke Perencana</button></div>` : ''}`)}</div>`;
  }).join('') + (lama.length ? `<details class="kartu lipat"><summary><b>Riwayat persetujuan ulang</b> <span class="kecil">(${lama.length})</span></summary>${lama.map(u => `<p class="kecil"><b>${esc(u.nomor_paket)}</b>, ${TAHAP_ULANG[u.status]} ${waktu(u.selesai_pada)}${u.catatan_kembali ? '. Catatan: ' + esc(u.catatan_kembali) : ''}</p>${naskahUlang(u)}`).join('')}</details>` : '');
  for (const u of aktif) {
    const w = $(`[data-ulang="${u.id}"]`, wadah); if (u.giliran) w.firstElementChild.classList.add('sorot');
    const nilai = () => u.status === 'menunggu_perencana' && u.giliran ? [...w.querySelectorAll('.ul-jml')].reduce((t, x) => t + (+x.value || 0) * +x.dataset.harga, 0) : Number(u.nilai_baru);
    const anggaran = () => pejabat() && panelAnggaran($('.ul-anggaran', w), new Map([[u.mata_anggaran_id, nilai()]]), { paket: u.paket_id, label: 'Nilai yang diajukan', ulang: u.status === 'menunggu_perencana' && u.giliran ? ulang : null });
    await anggaran();
    if (!u.giliran) continue;
    const jumlah = [...w.querySelectorAll('.ul-jml')], sesuai = $('.ul-sesuai', w);
    let otomatis = !u.penyesuaian;
    if (sesuai) sesuai.oninput = () => { otomatis = false; };
    jumlah.forEach(x => x.onchange = async () => {
      $('.ul-total', w).textContent = rp(nilai());
      if (otomatis) sesuai.value = jumlah.filter(j => +j.value !== +j.dataset.lama).map(j => `jumlah ${j.dataset.nama} diubah dari ${angka(j.dataset.lama)} ${j.dataset.satuan} menjadi ${angka(j.value)} ${j.dataset.satuan}`).join('; ');
      await anggaran();
    });
    tekan($('[data-terus]', w), async () => {
      const st = await rpc('perencana_teruskan_ulang', { p_id: u.id, p_item: jumlah.map(j => ({ item_id: j.dataset.item, jumlah: +j.value, spek: $(`.ul-spek[data-item="${j.dataset.item}"]`, w).value })), p_penyesuaian: sesuai.value, p_telaah: $('.ul-telaah', w).value });
      setNotis(st === 'menunggu_pemohon' ? '✓ Diteruskan ke pemohon untuk menyetujui penyesuaian, lalu ke PPTK dan KPA.' : '✓ Diajukan ke PPTK, lalu KPA.'); ulang();
    });
    tekan($('[data-setuju]', w), async () => {
      if (u.status === 'menunggu_kapus' && !confirm('Setujui kembali? Nota Dinas dan Surat KPA pengganti akan terbit dengan nomor dan tanggal hari ini.')) return;
      const st = await rpc('putuskan_ulang', { p_id: u.id, p_setuju: true, p_catatan: $('.ul-catatan', w).value.trim() || null });
      setNotis(st === 'disetujui' ? '✓ Disetujui kembali. Surat pengganti sudah terbit dan paket kembali ke PPK.' : `✓ Tersimpan, sekarang ${TAHAP_ULANG[st]}.`); ulang();
    });
    tekan($('[data-balik]', w), async () => {
      const c = u.status === 'menunggu_perencana' ? prompt('Catatan untuk PPK, misalnya permintaan mencari harga lebih rendah:') : $('.ul-catatan', w).value.trim();
      if (!c) return pesan('Tulis catatan pengembalian.', true);
      await rpc('putuskan_ulang', { p_id: u.id, p_setuju: false, p_catatan: c }); setNotis('Dikembalikan.', 'kuning'); ulang();
    });
  }
}

// ---------- survei harga per barang ----------
const PPN = { persen: 11 };
async function ambilPpn() { PPN.persen = Number(await rpc('ppn_bawaan')) || 0; }
// Harga satuan yang setara: termasuk PPN dan bagian ongkos kirim (sama dengan harga_banding di basis data)
const hargaBanding = (t, jumlah) => Number(t.harga) * (t.ppn_termasuk === false ? 1 + PPN.persen / 100 : 1) + (Number(t.ongkir) || 0) / (Number(jumlah) || 1);
// Satu harga satu baris seperti Excel (v23). Pajak, ongkos kirim, dan tanggal cek ada di "Rincian".
const kepalaTemuan = acuan => `<div class="kepala-temuan" aria-hidden="true"><span>Nama produk atau pekerjaan</span><span>Sumber</span><span>Penyedia atau toko</span><span>Harga satuan (Rp)</span><span>Tautan produk</span><span>${acuan}</span><span></span><span></span></div>`;
const barisTemuan = (t = {}, teksAcuan = 'Calon penyedia') => `<div class="baris-temuan">
  <label class="sel-produk"><span class="tj">Nama produk atau pekerjaan</span><input class="t-produk" maxlength="300" value="${esc(t.produk)}"></label>
  <label><span class="tj">Sumber harga</span><select class="t-sumber"><option value="inaproc">INAPROC</option><option value="lain" ${t.sumber === 'lain' ? 'selected' : ''}>Luar INAPROC</option></select></label>
  <label class="sel-penyedia"><span class="tj">Nama penyedia atau toko</span><input class="t-penyedia" maxlength="200" value="${esc(t.penyedia)}"></label>
  <label><span class="tj">Harga satuan (Rp)</span><input class="t-harga" type="number" min="1" step="any" value="${esc(t.harga)}"></label>
  <label class="sel-tautan"><span class="tj">Tautan produk</span><input class="t-tautan" type="url" value="${esc(t.tautan)}" placeholder="https://…"></label>
  <label class="centang sel-acuan"><input type="checkbox" class="t-acuan" ${t.acuan ? 'checked' : ''}><span class="tj">${teksAcuan}</span></label>
  <button type="button" class="kedua kecil-tombol t-rinci" aria-expanded="false">Rincian</button><button type="button" class="kedua-bahaya kecil-tombol t-hapus" data-hapus-temuan aria-label="Hapus harga ini" title="Hapus harga ini">×</button>
  <div class="t-catatan"></div>
  <div class="rinci-temuan" hidden><label>Pajak<select class="t-ppn"><option value="ya">Sudah termasuk PPN</option><option value="tidak" ${t.ppn_termasuk === false ? 'selected' : ''}>Belum termasuk PPN</option></select></label>
    <label>Ongkos kirim seluruhnya (Rp)<input class="t-ongkir" type="number" min="0" step="any" value="${Number(t.ongkir) ? esc(Number(t.ongkir)) : ''}" placeholder="kosongkan bila tidak ada"></label>
    <label>Tanggal cek<input class="t-dicek_tanggal" type="date" max="${isoHariIni()}" value="${esc(t.dicek_tanggal || isoHariIni())}"></label>
    <div class="t-abaikan"><label class="centang"><input type="checkbox" class="t-tidak" ${t.layak === false ? 'checked' : ''}> Jangan dihitung</label>
    <input class="t-alasan" maxlength="500" value="${esc(t.alasan_tidak_layak)}" placeholder="alasan, mis. spesifikasi berbeda" aria-label="Alasan tidak dihitung" ${t.layak === false ? '' : 'hidden'}></div></div></div>`;
function bukaRinci(el, buka) { $('.rinci-temuan', el).hidden = !buka; $('.t-rinci', el).setAttribute('aria-expanded', !!buka); catatRinci(el); }
// Isian yang terlipat tetap disebut di bawah barisnya bila berbeda dari biasanya
function catatRinci(el) {
  const v = n => $('.t-' + n, el).value.trim(), c = [];
  if (v('ppn') === 'tidak') c.push('belum termasuk PPN');
  if (Number(v('ongkir'))) c.push('ongkos kirim ' + rp(v('ongkir')));
  if (v('dicek_tanggal') && v('dicek_tanggal') !== isoHariIni()) c.push('dicek ' + tgl(v('dicek_tanggal')));
  if ($('.t-tidak', el).checked) c.push('tidak dihitung' + (v('alasan') ? ': ' + v('alasan') : ''));
  $('.t-catatan', el).textContent = $('.rinci-temuan', el).hidden ? c.join(' · ') : '';
}
const jumlahItem = i => Number(i.jumlah_disetujui ?? i.jumlah_diminta);
const isianTemuan = (item, temuan, { judul = 'Survei harga per barang', ket = 'Isi 3 sampai 5 harga untuk setiap barang. Satu atau dua harga boleh bila alasannya ditulis.', acuan = 'Calon penyedia', minimal = 3 } = {}) => `<h4>${judul}</h4>${ket ? `<p class="kecil">${ket}</p>` : ''}<details class="jelas"><summary>Cara mengisi</summary><div>Satu baris untuk satu harga. Pajak, ongkos kirim, tanggal cek, dan pilihan "Jangan dihitung" ada di tombol Rincian. Kalau tidak dibuka, harganya dianggap sudah termasuk PPN, tanpa ongkos kirim, dan dicek hari ini. Baris yang kosong tidak ikut disimpan.</div></details>
  ${item.map(i => { const t = temuan.filter(x => x.item_id === i.id); return `<div class="temuan-barang" data-item="${i.id}" data-acuan="${esc(acuan)}" data-minimal="${minimal}"><b>${esc(i.nama)}</b> <span class="kecil">${angka(jumlahItem(i))} ${esc(i.satuan)}${Number(i.harga_satuan) ? ` · perkiraan ${rp(i.harga_satuan)}` : ''}${i.spesifikasi ? ' · ' + esc(i.spesifikasi) : ''}</span>
    ${kepalaTemuan(acuan)}<div class="daftar-temuan">${[...t, ...Array(Math.max(0, minimal - t.length)).fill({})].map(x => barisTemuan(x, acuan)).join('')}</div><button type="button" class="kedua kecil-tombol" data-tambah-temuan>+ Tambah harga</button><div class="ringkas-harga kecil"></div></div>`; }).join('')}`;
function pasangTemuan(wadah, berubah = () => { }) {
  wadah.querySelectorAll('.temuan-barang').forEach(b => {
    const daftar = $('.daftar-temuan', b), tambah = $('[data-tambah-temuan]', b);
    const batas = () => { tambah.hidden = daftar.children.length >= 5; };
    tambah.onclick = () => { daftar.insertAdjacentHTML('beforeend', barisTemuan({}, b.dataset.acuan)); batas(); $('.baris-temuan:last-child .t-produk', daftar).focus(); berubah(); };
    daftar.querySelectorAll('.baris-temuan').forEach(catatRinci);
    daftar.addEventListener('click', e => { const r = e.target.closest('.t-rinci'); if (r) { const el = r.closest('.baris-temuan'); bukaRinci(el, $('.rinci-temuan', el).hidden); }
      if (e.target.closest('[data-hapus-temuan]')) { e.target.closest('.baris-temuan').remove(); batas(); berubah(); } });
    daftar.addEventListener('change', e => {
      if (e.target.matches('.t-acuan') && e.target.checked) daftar.querySelectorAll('.t-acuan').forEach(x => { if (x !== e.target) x.checked = false; });
      if (e.target.matches('.t-tidak')) $('.t-alasan', e.target.closest('.baris-temuan')).hidden = !e.target.checked;
      berubah();
    });
    daftar.addEventListener('input', () => berubah()); batas();
  });
  berubah();
}
const bacaBaris = el => { const v = n => $('.t-' + n, el).value.trim(); return { item_id: el.closest('.temuan-barang').dataset.item, sumber: v('sumber'), produk: v('produk'), penyedia: v('penyedia'), harga: v('harga'), tautan: v('tautan'), dicek_tanggal: v('dicek_tanggal'),
  acuan: $('.t-acuan', el).checked, ppn_termasuk: v('ppn') === 'ya', ongkir: v('ongkir') || 0, layak: !$('.t-tidak', el).checked, alasan_tidak_layak: v('alasan') }; };
// Membaca isian; baris yang kosong sama sekali diabaikan. Mengembalikan null bila ada yang perlu dibetulkan.
function bacaTemuan(wadah) {
  const hasil = [];
  for (const el of wadah.querySelectorAll('.baris-temuan')) {
    const t = bacaBaris(el);
    if (![t.produk, t.penyedia, t.harga, t.tautan].some(Boolean)) continue;
    const salah = (n, teks) => { if ($('.t-' + n, el).closest('.rinci-temuan')) bukaRinci(el, true); $('.t-' + n, el).focus(); pesan(teks, true); return null; };
    if (!t.produk) return salah('produk', 'Isi nama produk atau pekerjaan pada survei harga.');
    if (t.sumber === 'lain' && !t.penyedia) return salah('penyedia', 'Tulis nama penyedia atau toko untuk harga di luar INAPROC.');
    if (t.harga && !(Number(t.harga) > 0)) return salah('harga', 'Harga satuan harus lebih dari 0.');
    if (Number(t.ongkir) < 0) return salah('ongkir', 'Ongkos kirim tidak boleh negatif.');
    if (t.tautan && !/^https?:\/\//i.test(t.tautan)) return salah('tautan', 'Tautan harus diawali https://');
    if (!t.dicek_tanggal || t.dicek_tanggal > isoHariIni()) return salah('dicek_tanggal', 'Isi tanggal cek, tidak melewati hari ini.');
    if (!t.layak && !t.alasan_tidak_layak) return salah('alasan', 'Tulis alasan harga ini tidak dihitung.');
    hasil.push(t);
  }
  return hasil;
}
const samaTemuan = (baru, lama) => { const s = d => JSON.stringify(d.map(t => [t.item_id, t.sumber, t.produk || '', t.penyedia || '', t.harga ? Number(t.harga) : '', t.tautan || '', t.dicek_tanggal || isoHariIni(), !!t.acuan, t.ppn_termasuk !== false, Number(t.ongkir) || 0, t.layak !== false, t.layak === false ? t.alasan_tidak_layak || '' : ''])); return s(baru) === s(lama); };
const tabelTemuan = (item, temuan) => !temuan.length ? '' : `<table class="tabel-kartu"><thead><tr><th>Barang</th><th>Produk</th><th>Penyedia/toko</th><th class="angka">Harga satuan</th><th>Tautan</th></tr></thead><tbody>${item.flatMap(i => temuan.filter(t => t.item_id === i.id).map((t, n) => { const setara = t.harga ? hargaBanding(t, jumlahItem(i)) : 0; return `<tr class="${t.layak === false ? 'tak-dihitung' : ''}"><td data-label="Barang">${n ? '' : esc(i.nama)}</td><td data-label="Produk"><div>${esc(t.produk)}${t.acuan ? ' <span class="label hijau">calon penyedia</span>' : ''}${t.layak === false ? `<div class="kecil">Tidak dihitung: ${esc(t.alasan_tidak_layak)}</div>` : ''}</div></td>
   <td data-label="Penyedia"><div>${esc(t.penyedia || '-')}<div class="kecil">${t.sumber === 'lain' ? 'di luar INAPROC' : 'INAPROC'}</div></div></td><td class="angka" data-label="Harga satuan"><div>${t.harga ? rp(Math.round(setara)) : '-'}${t.harga && Math.round(setara) !== Math.round(t.harga) ? `<div class="kecil">${rp(t.harga)}${t.ppn_termasuk === false ? ' + PPN' : ''}${Number(t.ongkir) ? ' + ongkos kirim' : ''}</div>` : ''}</div></td>
   <td data-label="Tautan"><div>${bukaTautan(t.tautan, 'Buka produk') || '-'}<div class="kecil">dicek ${tgl(t.dicek_tanggal)}</div></div></td></tr>`; })).join('')}</tbody></table>`;

// Pratinjau usulan harga; perhitungan resminya hitung_usulan di basis data
function pratinjauUsulan(item, baris, { disetujui, sisa, bobot }) {
  const h = item.map(i => { const v = baris.filter(t => t.item_id === i.id && Number(t.harga) > 0 && t.layak !== false).map(t => hargaBanding(t, jumlahItem(i))); return { i, n: v.length, rata: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null, hi: v.length ? Math.max(...v) : null }; });
  const jml = f => h.reduce((t, x) => t + jumlahItem(x.i) * (x[f] ?? Number(x.i.harga_satuan)), 0), rata = jml('rata'), hi = jml('hi');
  const batas = rata <= disetujui ? Math.min(disetujui, Math.max(sisa, rata)) : rata <= sisa ? sisa : rata;
  const w = hi <= rata ? 0 : Math.min(bobot, Math.max(0, (batas - rata) / (hi - rata)));
  h.forEach(x => { x.usulan = x.n ? Math.floor(x.rata + w * (x.hi - x.rata) + 1e-6) : null; });
  return { h, total: h.reduce((t, x) => t + jumlahItem(x.i) * (x.usulan ?? Number(x.i.harga_satuan)), 0), lengkap: h.every(x => x.n), kurang: h.filter(x => x.n < 3).map(x => x.i.nama) };
}
const JELAS_USULAN = 'Usulan sistem adalah rata-rata survei yang didekatkan ke harga tertinggi, selama masih dalam nilai yang disetujui dan sisa pagu.';

// ---------- penetapan harga oleh PPK ----------
const LABEL_HPS = wajib => wajib ? 'HPS' : 'Harga referensi';
const hpsWajib = (metode, nilai) => Number(nilai || 0) > (metode === 'e_purchasing' ? 100000000 : 10000000);
async function gambarPenetapan(wadah, { k, item, temuan, usulan, harga, bisa, ulang, sebelum }) {
  const u = new Map(usulan.map(x => [x.item_id, x])), h = new Map(harga.map(x => [x.item_id, Number(x.harga)]));
  const awal = i => h.get(i.id) ?? (u.get(i.id)?.usulan != null ? Number(u.get(i.id).usulan) : ''), adaNilai = k.nilai_hps != null && item.every(i => h.has(i.id));
  if (!bisa) {
    wadah.innerHTML = adaNilai || k.nilai_hps ? kotak('2. Tetapkan harga', `<p class="tanda-simpan">✓ Ditetapkan PPK ${tgl(k.tanggal_hps)}</p>${isiTabel([['Nilai yang ditetapkan', rp(k.nilai_hps)], ['Nilai yang disetujui KPA', rp(k.nilai_perkiraan)], ['Alasan', esc(k.alasan_harga), true]])}`, 'PPK') : kotak('2. Tetapkan harga', '<p class="kecil">Belum ditetapkan PPK.</p>', 'PPK');
    return;
  }
  wadah.innerHTML = kotak('2. Tetapkan harga', `<p class="kecil">${JELAS_USULAN} PPK boleh mengubahnya dengan alasan.</p>
    <table class="tabel-kartu tabel-harga"><thead><tr><th>Barang/jasa</th><th class="angka">Jumlah</th><th class="angka">Rata-rata</th><th class="angka">Tertinggi</th><th class="angka">Usulan</th><th class="angka">Harga ditetapkan</th></tr></thead><tbody>${item.map(i => { const x = u.get(i.id) || {}; return `<tr><td data-label="Barang/jasa"><div>${esc(i.nama)}<div class="kecil">${x.pembanding || 0} harga pembanding</div></div></td><td class="angka" data-label="Jumlah">${angka(i.jumlah_disetujui)} ${esc(i.satuan)}</td>
      <td class="angka" data-label="Rata-rata">${x.rata != null ? rp(Math.round(x.rata)) : '-'}</td><td class="angka" data-label="Tertinggi">${x.tertinggi != null ? rp(Math.round(x.tertinggi)) : '-'}</td><td class="angka" data-label="Usulan">${x.usulan != null ? rp(x.usulan) : '-'}</td>
      <td class="angka" data-label="Harga ditetapkan"><input class="h-item" data-item="${i.id}" type="number" min="1" step="any" value="${esc(awal(i))}" aria-label="Harga ditetapkan ${esc(i.nama)}"></td></tr>`; }).join('')}</tbody></table>
    <p class="total">Nilai: <span id="h-total"></span> <span class="kecil">dari ${rp(k.nilai_perkiraan)} yang disetujui KPA</span></p><div id="h-ingat"></div>
    <div class="grid"><label>Tanggal penetapan <span class="wajib">*</span><input type="date" id="h-tgl" max="${isoHariIni()}" value="${esc(k.tanggal_hps || isoHariIni())}"></label>
      <label>PPN<select id="h-ppn"><option value="ya">Harga di atas sudah termasuk PPN ${angka(PPN.persen)}%</option><option value="tidak" ${k.hps_ppn === false ? 'selected' : ''}>Tidak dikenai PPN</option></select></label>
      <label class="penuh">Alasan <span class="kecil">(wajib bila berbeda dari usulan atau belum ada survei)</span><textarea id="h-alasan">${esc(k.alasan_harga)}</textarea></label></div>
    <div class="aksi-utama"><button id="h-simpan" class="besar">Tetapkan harga</button></div>`, 'PPK');
  const isian = [...wadah.querySelectorAll('.h-item')], tombol = $('#h-simpan'), total = () => isian.reduce((t, x) => t + (+x.value || 0) * jumlahItem(item.find(i => i.id === x.dataset.item)), 0);
  const hitung = () => {
    const t = total(), lewat = t > Number(k.nilai_perkiraan), ingat = [];
    $('#h-total').textContent = rp(t);
    const sama = isian.flatMap(x => { const i = item.find(y => y.id === x.dataset.item); return temuan.filter(z => z.item_id === i.id && z.harga && +x.value && Math.round(hargaBanding(z, jumlahItem(i))) === Math.round(+x.value)).map(z => `${i.nama} (${z.penyedia || z.produk})`); });
    if (sama.length) ingat.push(`<div class="notis kuning"><b>Harga sama persis dengan harga satu penyedia:</b> ${esc(sama.join('; '))}. Pastikan harga ini memang hasil pertimbangan PPK, bukan salinan harga calon penyedia.</div>`);
    if (lewat) ingat.push(`<div class="notis merah"><b>Lebih tinggi ${rp(t - k.nilai_perkiraan)} dari nilai yang disetujui KPA.</b> Turunkan harga, atau ajukan persetujuan ulang lewat Perencana.</div>`);
    $('#h-ingat').innerHTML = ingat.join(''); tombol.textContent = lewat ? 'Ajukan persetujuan ulang' : 'Tetapkan harga';
  };
  isian.forEach(x => x.oninput = hitung); hitung();
  tekan(tombol, async () => {
    const lewat = total() > Number(k.nilai_perkiraan);
    if (lewat && !confirm('Nilai melebihi yang disetujui KPA. Ajukan persetujuan ulang? Paket akan tertahan sampai KPA menyetujui kembali.')) return;
    if (!await sebelum()) return;
    const st = await rpc('ppk_tetapkan_harga', { p_paket: k.id, p_harga: Object.fromEntries(isian.map(x => [x.dataset.item, +x.value || 0])), p_alasan: $('#h-alasan').value.trim(), p_tanggal: $('#h-tgl').value || null, p_ppn: $('#h-ppn').value === 'ya', p_ajukan_ulang: lewat });
    setNotis(st === 'persetujuan_ulang' ? 'Paket diajukan untuk persetujuan ulang. Sekarang ditelaah Perencana.' : '✓ Harga sudah ditetapkan. Dokumennya bisa diunduh di tab HPS & spesifikasi. Berikutnya, lengkapi metode dan kode RUP.', st === 'persetujuan_ulang' ? 'kuning' : 'hijau'); ulang();
  });
  if (adaNilai) tampilTersimpan(wadah, isiTabel([['Nilai yang ditetapkan', rp(k.nilai_hps)], ['Tanggal', tgl(k.tanggal_hps)], ['Nilai yang disetujui KPA', rp(k.nilai_perkiraan)], ['Alasan', esc(k.alasan_harga), true]]), null, ulang, 'Harga sudah ditetapkan');
}

// ---------- dokumen persiapan ----------
const BAGIAN_SPEK = [['latar', 'Latar belakang'], ['tujuan', 'Tujuan'], ['dasar', 'Dasar hukum'], ['ruang', 'Ruang lingkup'], ['keluaran', 'Indikator keluaran'], ['syarat', 'Persyaratan penyedia'], ['barang', 'Spesifikasi barang/jasa'], ['pelaksanaan', 'Pelaksanaan pekerjaan'], ['pembiayaan', 'Pembiayaan'], ['penutup', 'Penutup']];
const DAFTAR_SPEK = ['tujuan', 'dasar', 'ruang', 'syarat']; // satu baris menjadi satu butir
const namaPekerjaan = k => k.induk_paket_id ? k.nama_paket : k.mata_anggaran.pekerjaan;
function spekBawaan(k, item, keperluan) {
  const nama = namaPekerjaan(k), th = k.mata_anggaran.tahun, jasa = /pemeliharaan|perbaikan|jasa|servis|service|kalibrasi|langganan|sewa/i.test([nama, ...item.map(i => i.nama)].join(' ')) || !['barang_jasa', 'makmin_harian', 'makmin_rapat', 'bbm'].includes(k.jenis_belanja), hal = jasa ? 'pekerjaan' : 'barang';
  return { kegiatan: 'Pelayanan dan Penunjang Pelayanan BLUD', lokasi: 'Puskesmas Menteng',
    latar: `Untuk menunjang kelancaran pelayanan dan kegiatan operasional Puskesmas Menteng, diperlukan ${nama}.${keperluan ? ` Kebutuhan ini diajukan untuk ${keperluan.trim().replace(/[.]$/, '').replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase())}.` : ''}\nSehubungan dengan hal tersebut, perlu dilaksanakan pengadaan sesuai dengan kebutuhan dan spesifikasi teknis yang ditetapkan.`,
    tujuan: jasa ? 'Menjaga sarana dan layanan tetap berfungsi dengan baik.\nMendukung kelancaran pelayanan dan kegiatan operasional.' : 'Memenuhi kebutuhan barang sesuai jumlah dan spesifikasi yang ditetapkan.\nMendukung kelancaran pelayanan dan kegiatan operasional.',
    dasar: 'Peraturan Presiden Nomor 16 Tahun 2018 tentang Pengadaan Barang/Jasa Pemerintah sebagaimana telah beberapa kali diubah, terakhir dengan Peraturan Presiden Nomor 46 Tahun 2025.\nPeraturan Menteri Dalam Negeri Nomor 79 Tahun 2018 tentang Badan Layanan Umum Daerah.\nPeraturan Menteri Kesehatan Nomor 19 Tahun 2024 tentang Penyelenggaraan Pusat Kesehatan Masyarakat.',
    ruang: jasa ? 'Pelaksanaan pekerjaan sesuai spesifikasi teknis.\nPenyediaan tenaga, peralatan, dan bahan yang diperlukan.\nPemeriksaan hasil pekerjaan bersama Puskesmas saat serah terima.' : 'Penyediaan barang sesuai spesifikasi teknis.\nPengiriman barang ke Puskesmas Menteng.\nPenyerahan dokumen pendukung, termasuk faktur dan kartu garansi bila ada.\nPemeriksaan jumlah, spesifikasi, dan kondisi barang saat serah terima.',
    keluaran: jasa ? 'Pekerjaan selesai sesuai spesifikasi teknis dan hasilnya dapat digunakan dengan baik.' : 'Tersedianya barang sesuai spesifikasi teknis dan dapat digunakan dengan baik.',
    syarat: `Memiliki Nomor Induk Berusaha (NIB) sesuai bidang usahanya.\n${jasa ? 'Memiliki tenaga yang mampu melaksanakan pekerjaan.\nBertanggung jawab atas hasil pekerjaan dan memperbaikinya bila tidak sesuai.' : 'Menyediakan barang baru, asli, dan bukan barang rekondisi.\nMengganti barang yang rusak atau tidak sesuai saat diterima.'}`,
    pelaksanaan: `Jangka waktu pelaksanaan mengikuti tanggal yang ditetapkan dalam surat pesanan atau kontrak, terhitung sejak tanggal pesanan.`,
    pembiayaan: `Biaya pengadaan ${hal} ini dibebankan pada anggaran BLUD Puskesmas Menteng Tahun Anggaran ${th}, Nomor RBA ${k.mata_anggaran.no_rba || '-'}, dengan pagu ${rp(k.mata_anggaran.pagu)}.`,
    penutup: `Demikian dokumen ini disusun sebagai pedoman pelaksanaan ${nama} agar pengadaan berjalan tertib, efisien, transparan, dan akuntabel.`, tanggal: k.tanggal_hps || isoHariIni() };
}
async function gambarDokumen(wadah, { k, item, temuan, harga, keperluan, ulang }) {
  if (!wadah) return;
  const h = new Map(harga.map(x => [x.item_id, Number(x.harga)])), lengkap = k.nilai_hps != null && item.length && item.every(i => h.has(i.id)), nilai = Math.max(Number(k.nilai_hps) || 0, Number(k.nilai_perkiraan) || 0), wajib = hpsWajib(k.metode, nilai), ep = k.metode === 'e_purchasing', akun = Number(k.nilai_hps) > 200000000 ? 'PPK' : 'PP';
  const spek = { ...spekBawaan(k, item, keperluan), ...(k.spek_teknis || {}) }, bisa = ['ppk', 'pp', 'tenaga_pendukung_pp'].some(punya), belum = '<span class="kecil">Bisa diunduh setelah PPK menetapkan harga.</span>';
  wadah.innerHTML = kotak('Dokumen untuk paket ini', `<p class="kecil">${k.metode ? `Menurut cara beli <b>${esc(NAMA_METODE[k.metode])}</b> dan nilai ${rp(k.nilai_hps ?? k.nilai_perkiraan)}.` : `Metode belum dipilih, jadi daftar ini memakai batas pengadaan selain E-Purchasing.`}</p>
    <ul class="daftar-dok"><li><div><b>HPS (Excel)</b> <span class="label ${wajib ? 'kuning' : ''}">${wajib ? 'wajib' : 'tidak wajib'}</span><div class="kecil">Lembar HPS dan Referensi Harga, ditandatangani PPK.${ep && wajib && lengkap ? ` Diunggah ke INAPROC dari akun <b>${akun}</b> (nilai HPS ${akun === 'PPK' ? 'di atas' : 'sampai dengan'} Rp200 juta).` : ''} ${wajib ? '' : `HPS wajib untuk E-Purchasing di atas Rp100 juta dan cara lain di atas Rp10 juta.`}</div></div>${lengkap ? '<button id="d-xlsx" class="' + (wajib ? '' : 'kedua') + '">Unduh HPS</button>' : belum}</li>
    <li><div><b>Dokumen Persiapan Pengadaan (Word)</b><div class="kecil">Spesifikasi teknis dan tabel referensi harga dalam satu berkas, ditandatangani PPK.${ep ? ' Bisa ikut diunggah ke INAPROC.' : ''}</div></div>${lengkap ? '<button id="d-docx">Unduh Word</button>' : belum}</li>
    <li><div><b>Lampiran Spesifikasi</b><div class="kecil">Rincian volume, harga, PPN, dan total menurut Format 3 SE Sekda 84/SE/2019. Ikut tercetak bersama Surat PPK kepada PP.</div></div><span class="kecil">Otomatis di tab Dokumen</span></li></ul>`) +
    `<details class="kartu lipat" id="d-isi"><summary><b>Isi spesifikasi teknis</b> <span class="kecil">(${k.spek_teknis ? 'sudah disesuaikan' : 'masih naskah bawaan'})</span></summary><p class="kecil">Naskah bawaan sudah siap pakai.</p><details class="jelas"><summary>Penjelasan</summary><div>Sesuaikan bila perlu; satu baris pada Tujuan, Dasar hukum, Ruang lingkup, dan Persyaratan penyedia menjadi satu butir. Bagian 7 diambil dari daftar barang.</div></details>
    <div class="grid"><label>Kegiatan<input data-sp="kegiatan" value="${esc(spek.kegiatan)}"></label><label>Lokasi<input data-sp="lokasi" value="${esc(spek.lokasi)}"></label><label>Tanggal dokumen<input type="date" data-sp="tanggal" value="${esc(spek.tanggal)}"></label>
    ${BAGIAN_SPEK.map(([a, t], n) => a === 'barang' ? '' : `<label class="penuh">${n + 1}. ${t}<textarea data-sp="${a}" data-ingat="1" rows="${DAFTAR_SPEK.includes(a) ? 4 : 3}">${esc(spek[a])}</textarea></label>`).join('')}</div>${bisa ? '<button id="d-simpan">Simpan isi</button>' : ''}</details>`;
  const baca = () => Object.fromEntries([...wadah.querySelectorAll('[data-sp]')].map(x => [x.dataset.sp, x.value.trim()]));
  if (!bisa) wadah.querySelectorAll('[data-sp]').forEach(x => { x.disabled = true; });
  tekan($('#d-simpan'), async () => { await rpc('simpan_dokumen_persiapan', { p_paket: k.id, p_data: baca() }); pesan('Isi dokumen tersimpan.'); });
  const data = async () => { const t = [...item].sort((a, b) => (a.formulir?.nomor || '').localeCompare(b.formulir?.nomor || '') || a.urut - b.urut); return { k, temuan, item: gabungItem(t, h), spek: baca(), ppk: await rpc('penandatangan_ppk'), wajib }; };
  tekan($('#d-xlsx'), async () => { try { await unduhHps(await data()); } catch (e) { pesan(e.message || 'Excel gagal dibuat.', true); } });
  tekan($('#d-docx'), async () => { try { await unduhPersiapan(await data()); } catch (e) { pesan(e.message || 'Word gagal dibuat.', true); } });
}
// Barang yang sama dari beberapa unit dijadikan satu baris
function gabungItem(item, h) {
  const m = new Map();
  item.forEach(i => { const kunci = JSON.stringify([i.nama, i.spesifikasi, i.satuan, h.get(i.id)]), x = m.get(kunci); if (x) { x.jumlah += jumlahItem(i); x.ids.push(i.id); } else m.set(kunci, { nama: i.nama, spesifikasi: i.spesifikasi, satuan: i.satuan, harga: h.get(i.id), jumlah: jumlahItem(i), ids: [i.id], jumlahAsal: new Map() }); m.get(kunci).jumlahAsal.set(i.id, jumlahItem(i)); });
  return [...m.values()];
}
const temuanItem = (x, temuan) => { const ada = new Set(); return x.ids.flatMap(id => temuan.filter(t => t.item_id === id && t.harga && t.layak !== false).map(t => ({ ...t, setara: hargaBanding(t, x.jumlahAsal.get(id)) }))).filter(t => { const s = [t.penyedia, t.produk, t.setara].join('|'); return ada.has(s) ? false : ada.add(s); }); };
const catatanHarga = t => [t.ppn_termasuk === false ? `harga ${rp(t.harga)} belum termasuk PPN` : '', Number(t.ongkir) ? `ongkos kirim ${rp(t.ongkir)}` : ''].filter(Boolean).join(', ');

function muatPustaka(ada, src, sri, nama) {
  if (ada()) return Promise.resolve();
  return new Promise((ok, gagal) => { const s = document.createElement('script'); s.src = src; s.integrity = sri; s.crossOrigin = 'anonymous'; s.onload = ok; s.onerror = () => { s.remove(); gagal(new Error(`Pembuat berkas ${nama} gagal dimuat. Periksa koneksi internet lalu coba lagi.`)); }; document.head.appendChild(s); });
}
const muatExcelJS = () => muatPustaka(() => window.ExcelJS, 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js', 'sha384-Pqp51FUN2/qzfxZxBCtF0stpc9ONI6MYZpVqmo8m20SoaQCzf+arZvACkLkirlPz', 'Excel');
const muatDocx = () => muatPustaka(() => window.docx, 'https://cdn.jsdelivr.net/npm/docx@9.5.1/dist/index.iife.js', 'sha384-HWC8sFPgg/WYrr43jIR6e0YIKgPkS3VLdteGgh9MFlUet3xdAVEM8YS69xP4Puse', 'Word');
function simpanBerkas(isi, nama, tipe) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(isi instanceof Blob ? isi : new Blob([isi], { type: tipe })); a.download = nama; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
const namaBerkas = (awal, k, ekor) => `${awal} ${namaPekerjaan(k)} ${k.nomor_paket}`.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').slice(0, 120) + ekor;
const ambilLogo = async () => { try { const r = await fetch('logo-jaya-raya.png'); return r.ok ? await r.arrayBuffer() : null; } catch (e) { return null; } };
const KOP_TEKS = ['PEMERINTAH PROVINSI DAERAH KHUSUS IBUKOTA JAKARTA', 'DINAS KESEHATAN', 'SUKU DINAS KESEHATAN KOTA ADMINISTRASI JAKARTA PUSAT', 'PUSAT KESEHATAN MASYARAKAT MENTENG', 'Jalan Pegangsaan Barat Nomor 14, Kecamatan Menteng, Jakarta Pusat, DKI Jakarta', 'Telepon (021) 3103439, Faksimile (021) 3103439', 'Email puskesmas.menteng@jakarta.go.id   |   Laman https://puskesmasmenteng.jakarta.go.id'];

// HPS 2 lembar. Isi mengikuti contoh HPS Relokasi Laboratorium; hitungannya rumus supaya bisa diperiksa.
async function bukuHps({ k, temuan, item, spek, ppk, logo }) {
  const wb = new ExcelJS.Workbook(), persen = k.hps_ppn === false ? 0 : PPN.persen, F = { name: 'Arial', size: 10 }, garis = { style: 'thin' }, KOTAK = { top: garis, left: garis, bottom: garis, right: garis }, RP = '#,##0', VOL = '#,##0.##;-#,##0.##';
  const ws = wb.addWorksheet('HPS', { pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true, margins: { left: 0.5, right: 0.5, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } } });
  [6, 48, 10, 11, 18, 20].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  const set = (s, sel, v, o = {}) => { const c = s.getCell(sel); c.value = v; c.font = { ...F, ...(o.font || {}) }; c.alignment = { vertical: 'top', wrapText: true, ...(o.rata || {}) }; if (o.format) c.numFmt = o.format; if (o.kotak) c.border = KOTAK; if (o.isi) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE7E6E6' } }; return c; };
  const tengah = { horizontal: 'center', vertical: 'middle' };
  KOP_TEKS.forEach((t, i) => { ws.mergeCells(i + 1, 2, i + 1, 6); set(ws, `B${i + 1}`, t, { font: { bold: i === 3, size: i === 3 ? 13 : i > 3 ? 8 : 10 }, rata: { ...tengah, wrapText: false } }); });
  if (logo) ws.addImage(wb.addImage({ buffer: logo, extension: 'png' }), { tl: { col: 0.15, row: 0.4 }, ext: { width: 66, height: 78 } });
  for (let c = 1; c <= 6; c++) ws.getCell(7, c).border = { bottom: { style: 'medium' } };
  ws.mergeCells('A9:F9'); set(ws, 'A9', 'HARGA PERKIRAAN SENDIRI (HPS)', { font: { bold: true, size: 12 }, rata: tengah });
  const kepala = [['KEGIATAN', spek.kegiatan], ['PEKERJAAN', namaPekerjaan(k)], ['KODE REKENING', k.mata_anggaran.kode_rekening || '-'], ['NOMOR RBA', k.mata_anggaran.no_rba || '-'], ['PAGU ANGGARAN', rp(k.mata_anggaran.pagu)], ['RUP', k.kode_rup || '-'], ['ANGGARAN', `BLUD Tahun ${k.mata_anggaran.tahun}`], ['LOKASI', spek.lokasi]];
  let r = 11;
  kepala.forEach(([a, b]) => { ws.mergeCells(r, 1, r, 2); ws.mergeCells(r, 3, r, 6); set(ws, `A${r}`, a); set(ws, `C${r}`, ': ' + b); if (String(b).length > 55) ws.getRow(r).height = 27; r++; });
  r++; ['No', 'Uraian Pekerjaan', 'Volume', 'Satuan', 'Harga Satuan (Rp)', 'Total Harga (Rp)'].forEach((t, i) => set(ws, `${'ABCDEF'[i]}${r}`, t, { font: { bold: true }, rata: tengah, kotak: true, isi: true })); ws.getRow(r).height = 30;
  const mulai = ++r;
  item.forEach((x, n) => {
    const uraian = x.nama + (x.spesifikasi ? '\n' + x.spesifikasi : '');
    set(ws, `A${r}`, n + 1, { kotak: true, rata: { horizontal: 'center' } }); set(ws, `B${r}`, uraian, { kotak: true }); set(ws, `C${r}`, x.jumlah, { kotak: true, format: Number.isInteger(x.jumlah) ? RP : VOL, rata: { horizontal: 'center' } }); set(ws, `D${r}`, x.satuan, { kotak: true, rata: { horizontal: 'center' } });
    // harga yang ditetapkan PPK termasuk PPN, jadi harga satuan di sini adalah harga sebelum PPN
    set(ws, `E${r}`, persen ? { formula: `${x.harga}/(1+${persen}%)`, result: x.harga / (1 + persen / 100) } : x.harga, { kotak: true, format: RP });
    set(ws, `F${r}`, { formula: `C${r}*E${r}`, result: x.jumlah * x.harga / (1 + persen / 100) }, { kotak: true, format: RP });
    ws.getRow(r).height = 13.5 * uraian.split('\n').reduce((t, b) => t + Math.max(1, Math.ceil(b.length / 46)), 0) + 3; r++;
  });
  const total = item.reduce((t, x) => t + x.jumlah * x.harga, 0), bulat = Math.round(total), sub = total / (1 + persen / 100), akhir = r - 1;
  const jumlah = (t, f, hasil) => { ws.mergeCells(r, 1, r, 5); set(ws, `A${r}`, t, { font: { bold: true }, rata: { horizontal: 'right' }, kotak: true }); set(ws, `F${r}`, { formula: f, result: hasil }, { font: { bold: true }, format: RP, kotak: true }); return r++; };
  const s1 = jumlah('Sub Total', `SUM(F${mulai}:F${akhir})`, sub), s2 = r;
  jumlah(persen ? `PPN ${angka(persen)}%` : 'PPN (tidak dikenai)', `F${r + 1}-F${s1}`, bulat - sub); jumlah('TOTAL', `ROUND(F${s1}*(1+${persen}%),0)`, bulat);
  ws.mergeCells(r, 1, r, 6); set(ws, `A${r}`, 'Terbilang : ' + terbilang(bulat), { font: { italic: true }, kotak: true }); ws.getRow(r).height = 28; r++;
  if (temuan.length) { const t = temuan.map(x => x.dicek_tanggal).filter(Boolean).sort(); ws.mergeCells(r, 1, r, 6); set(ws, `A${r}`, `HPS ditetapkan berdasarkan survei harga pada ${t[0] === t[t.length - 1] ? tgl(t[0]) : tgl(t[0]) + ' sampai ' + tgl(t[t.length - 1])} sebagaimana lembar Referensi Harga.`, { font: { size: 9 } }); ws.getRow(r).height = 26; r++; }
  r++; ['Jakarta, ' + tgl(k.tanggal_hps), 'Pejabat Pembuat Komitmen', 'Puskesmas Menteng', '', '', '', ppk?.nama || '', 'NIP ' + (ppk?.nip || '')].forEach((t, i) => { ws.mergeCells(r, 4, r, 6); set(ws, `D${r}`, t, { rata: { ...tengah, wrapText: false }, font: i === 6 ? { bold: true, underline: true } : {} }); r++; });
  ws.pageSetup.printArea = `A1:F${r}`;

  const w2 = wb.addWorksheet('Referensi Harga', { views: [{ state: 'frozen', ySplit: 4 }], pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '4:4', margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } } });
  [6, 42, 9, 10, 17, 30, 15, 44].forEach((w, i) => { w2.getColumn(i + 1).width = w; });
  w2.mergeCells('A1:H1'); set(w2, 'A1', 'REFERENSI HARGA', { font: { bold: true, size: 12 }, rata: tengah }); w2.mergeCells('A2:H2'); set(w2, 'A2', `${namaPekerjaan(k)}. Harga satuan sudah disetarakan: termasuk PPN dan bagian ongkos kirim.`, { font: { size: 9 }, rata: tengah });
  ['No', 'Uraian Pekerjaan dan Spesifikasi', 'Volume', 'Satuan', 'Harga (Rp)', 'PENYEDIA', 'Tanggal cek', 'Keterangan dan tautan'].forEach((t, i) => set(w2, `${'ABCDEFGH'[i]}4`, t, { font: { bold: true }, rata: tengah, kotak: true, isi: true }));
  let b = 5;
  item.forEach((x, n) => {
    const t = temuanItem(x, temuan), a = b;
    (t.length ? t : [null]).forEach((z, j) => {
      const beda = z && z.produk && z.produk.toLowerCase() !== x.nama.toLowerCase(), uraian = j ? (beda ? z.produk : '') : x.nama + (x.spesifikasi ? '\n' + x.spesifikasi : '') + (beda ? '\nProduk: ' + z.produk : ''), ket = z ? [catatanHarga(z), z.tautan].filter(Boolean).join('\n') : 'Tidak ada harga pembanding';
      set(w2, `A${b}`, j ? '' : n + 1, { kotak: true, rata: { horizontal: 'center' } }); set(w2, `B${b}`, uraian, { kotak: true }); set(w2, `C${b}`, j ? '' : x.jumlah, { kotak: true, format: Number.isInteger(x.jumlah) ? RP : VOL, rata: { horizontal: 'center' } }); set(w2, `D${b}`, j ? '' : x.satuan, { kotak: true, rata: { horizontal: 'center' } });
      set(w2, `E${b}`, z ? Math.round(z.setara) : '', { kotak: true, format: RP }); set(w2, `F${b}`, z ? z.penyedia || 'Katalog INAPROC' : '', { kotak: true, rata: { indent: 1 } }); set(w2, `G${b}`, z ? tgl(z.dicek_tanggal) : '', { kotak: true, rata: { horizontal: 'center' } }); set(w2, `H${b}`, ket, { kotak: true, font: { size: 8 } });
      w2.getRow(b).height = Math.max(15, 13 * Math.max(uraian.split('\n').reduce((s, y) => s + Math.max(1, Math.ceil(y.length / 40)), 0), Math.min(6, ket.split('\n').reduce((s, y) => s + Math.max(1, Math.ceil(y.length / 48)), 0)))); b++;
    });
    const baris = (teks, nilai) => { w2.mergeCells(b, 1, b, 4); set(w2, `A${b}`, teks, { kotak: true, font: { bold: true }, rata: { horizontal: 'right' } }); set(w2, `E${b}`, nilai, { kotak: true, format: RP, font: { bold: true } }); w2.mergeCells(b, 6, b, 8); set(w2, `F${b}`, '', { kotak: true }); b++; };
    if (t.length) baris('Rata-rata', { formula: `AVERAGE(E${a}:E${b - 1})`, result: t.reduce((s, z) => s + Math.round(z.setara), 0) / t.length });
    baris('Harga satuan yang digunakan (termasuk PPN)', x.harga);
  });
  return wb;
}
async function unduhHps(d) {
  await muatExcelJS(); const wb = await bukuHps({ ...d, logo: await ambilLogo() });
  simpanBerkas(await wb.xlsx.writeBuffer(), namaBerkas('HPS', d.k, '.xlsx'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

// Dokumen Persiapan Pengadaan: spesifikasi teknis 10 bagian dan tabel referensi harga
function dokumenPersiapan({ k, temuan, item, spek, ppk, logo }) {
  const D = docx, ID = 'Arial', p = (t, o = {}) => new D.Paragraph({ spacing: { after: 100, line: 264 }, alignment: D.AlignmentType.JUSTIFIED, ...o, children: (Array.isArray(t) ? t : [t]).map(x => typeof x === 'string' ? new D.TextRun({ text: x, ...(o.teks || {}) }) : x) });
  const T = D.AlignmentType, tak = { style: D.BorderStyle.NONE, size: 0, color: 'auto' }, polos = { top: tak, bottom: tak, left: tak, right: tak, insideHorizontal: tak, insideVertical: tak }, LEBAR = 9356;
  const sel = (isi, w, o = {}) => new D.TableCell({ width: { size: w, type: D.WidthType.DXA }, margins: { top: 50, bottom: 50, left: 80, right: 80 }, verticalAlign: o.tengah ? D.VerticalAlign.CENTER : D.VerticalAlign.TOP, columnSpan: o.span, rowSpan: o.baris, shading: o.kepala ? { type: D.ShadingType.CLEAR, color: 'auto', fill: 'E7E6E6' } : undefined,
    children: (Array.isArray(isi) ? isi : [isi]).map(x => typeof x === 'object' ? x : p(String(x ?? ''), { alignment: o.rata || T.LEFT, spacing: { after: 0 }, teks: { bold: o.tebal || o.kepala, size: o.ukuran || 19 } })) });
  const tabel = (kol, baris, o = {}) => new D.Table({ width: { size: LEBAR, type: D.WidthType.DXA }, columnWidths: kol, layout: D.TableLayoutType.FIXED, rows: baris, ...o });
  const kop = tabel([1300, 8056], [new D.TableRow({ children: [sel(logo ? new D.Paragraph({ children: [new D.ImageRun({ type: 'png', data: logo, transformation: { width: 68, height: 80 } })] }) : '', 1300, { tengah: true }),
    sel(KOP_TEKS.map((t, i) => p(t, { alignment: T.CENTER, spacing: { after: 0 }, teks: { bold: i === 3, size: i === 3 ? 26 : i > 3 ? 16 : 20 } })), 8056)] })], { borders: { ...polos, bottom: { style: D.BorderStyle.SINGLE, size: 12, color: '000000' } } });
  const judul = (t, o = {}) => p(t, { alignment: T.CENTER, spacing: { before: 160, after: 60 }, teks: { bold: true, size: 24 }, ...o });
  const nama = namaPekerjaan(k), data = [['Unit Kerja', 'Puskesmas Menteng'], ['Kegiatan', spek.kegiatan], ['Nama Paket', nama], ['Kode Rekening', k.mata_anggaran.kode_rekening || '-'], ['Nomor RBA', k.mata_anggaran.no_rba || '-'], ['Kode RUP', k.kode_rup || '-'], ['Pagu Anggaran', rp(k.mata_anggaran.pagu)], ['Tahun Anggaran', String(k.mata_anggaran.tahun)], ['Lokasi', spek.lokasi]];
  const identitas = tabel([2400, 6956], data.map(([a, b]) => new D.TableRow({ children: [sel(a, 2400), sel(': ' + b, 6956)] })), { borders: polos });
  const baris = (isi, kepala, tinggi) => new D.TableRow({ cantSplit: true, tableHeader: kepala, children: isi });
  const kb = [600, 5956, 1400, 1400], tabelBarang = tabel(kb, [baris(['No', 'Nama Barang/Jasa dan Spesifikasi', 'Volume', 'Satuan'].map((t, i) => sel(t, kb[i], { kepala: true, rata: T.CENTER })), true),
    ...item.map((x, n) => baris([sel(n + 1, kb[0], { rata: T.CENTER }), sel([p(x.nama, { alignment: T.LEFT, spacing: { after: 0 }, teks: { bold: true, size: 19 } }), ...(x.spesifikasi ? x.spesifikasi.split('\n').map(s => p(s, { alignment: T.LEFT, spacing: { after: 0 }, teks: { size: 19 } })) : [])], kb[1]), sel(angka(x.jumlah), kb[2], { rata: T.CENTER }), sel(x.satuan, kb[3], { rata: T.CENTER })]))]);
  const isiBagian = BAGIAN_SPEK.flatMap(([a, t], n) => [new D.Paragraph({ heading: D.HeadingLevel.HEADING_2, keepNext: true, spacing: { before: 200, after: 80 }, children: [new D.TextRun({ text: `${n + 1}. ${t.toUpperCase()}`, bold: true, size: 21, color: '000000', font: ID })] }),
    ...(a === 'barang' ? [tabelBarang] : (spek[a] || '-').split('\n').map(x => x.trim()).filter(Boolean).map(x => DAFTAR_SPEK.includes(a) ? p(x.replace(/^(\d+[.)]|[-•])\s*/, ''), { numbering: { reference: 'butir', level: 0, instance: n + 1 }, spacing: { after: 50, line: 264 } }) : p(x)))]);
  const ttd = () => ['Jakarta, ' + tgl(spek.tanggal), 'Pejabat Pembuat Komitmen', '', '', '', ppk?.nama || '', 'NIP ' + (ppk?.nip || '')].map((t, i) => p(t, { alignment: T.CENTER, indent: { left: 4900 }, keepNext: i < 6, keepLines: true, spacing: { before: i ? 0 : 240, after: 0 }, teks: i === 5 ? { bold: true, underline: {} } : {} }));
  const kr = [500, 2500, 1500, 1350, 3506], barisRef = item.flatMap((x, n) => {
    const t = temuanItem(x, temuan), uraian = [p(x.nama, { alignment: T.LEFT, spacing: { after: 0 }, teks: { bold: true, size: 17 } }), ...(x.spesifikasi ? [p(x.spesifikasi, { alignment: T.LEFT, spacing: { after: 0 }, teks: { size: 17 } })] : []), p(`${angka(x.jumlah)} ${x.satuan}`, { alignment: T.LEFT, spacing: { after: 0 }, teks: { size: 17 } })], n1 = Math.max(1, t.length);
    const sumber = z => { const c = catatanHarga(z), k1 = [p(z.produk, { alignment: T.LEFT, spacing: { after: 0 }, teks: { size: 17 } })]; if (c) k1.push(p(c.charAt(0).toUpperCase() + c.slice(1), { alignment: T.LEFT, spacing: { after: 0 }, teks: { size: 15 } }));
      if (/^https?:/i.test(z.tautan || '')) k1.push(new D.Paragraph({ children: [new D.ExternalHyperlink({ link: z.tautan, children: [new D.TextRun({ text: z.tautan.length > 90 ? z.tautan.slice(0, 87) + '...' : z.tautan, style: 'Hyperlink', size: 14 })] })] })); return k1; };
    return [...(t.length ? t : [null]).map((z, j) => baris([...(j ? [] : [sel(n + 1, kr[0], { rata: T.CENTER, baris: n1, ukuran: 17 }), sel(uraian, kr[1], { baris: n1 })]), ...(z ? [sel([p(z.penyedia || 'Katalog INAPROC', { alignment: T.LEFT, spacing: { after: 0 }, teks: { size: 17 } }), p(tgl(z.dicek_tanggal), { alignment: T.LEFT, spacing: { after: 0 }, teks: { size: 15 } })], kr[2]), sel(rp(Math.round(z.setara)), kr[3], { rata: T.RIGHT, ukuran: 17 }), sel(sumber(z), kr[4])] : [sel('Tidak ada harga pembanding', kr[2] + kr[3] + kr[4], { span: 3, ukuran: 17 })])])),
      baris([sel('Referensi harga yang digunakan', kr[0] + kr[1] + kr[2], { span: 3, tebal: true, rata: T.RIGHT, ukuran: 17 }), sel(rp(x.harga), kr[3], { tebal: true, rata: T.RIGHT, ukuran: 17 }), sel(t.length ? `Rata-rata ${rp(Math.round(t.reduce((s, z) => s + z.setara, 0) / t.length))}` : '', kr[4], { ukuran: 17 })])];
  });
  const total = item.reduce((t, x) => t + x.jumlah * x.harga, 0);
  const alasan = [k.alasan_pembanding && `Harga pembanding kurang dari tiga: ${k.alasan_pembanding}`, k.alasan_harga && `Pertimbangan PPK: ${k.alasan_harga}`].filter(Boolean);
  return new D.Document({ creator: 'SAPI Puskesmas Menteng', title: 'Dokumen Persiapan Pengadaan', styles: { default: { document: { run: { font: ID, size: 21 } } } },
    numbering: { config: [{ reference: 'butir', levels: [{ level: 0, format: D.LevelFormat.LOWER_LETTER, text: '%1.', alignment: T.LEFT, style: { paragraph: { indent: { left: 500, hanging: 360 } } } }] }] },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 850, bottom: 1000, left: 1275, right: 1275 } } }, footers: { default: new D.Footer({ children: [new D.Paragraph({ alignment: T.CENTER, children: [new D.TextRun({ size: 16, children: ['Halaman ', D.PageNumber.CURRENT, ' dari ', D.PageNumber.TOTAL_PAGES] })] })] }) },
      children: [kop, judul('DOKUMEN PERSIAPAN PENGADAAN'), judul('SPESIFIKASI TEKNIS', { spacing: { after: 160 } }), identitas, ...isiBagian, ...ttd(),
        judul('REFERENSI HARGA', { pageBreakBefore: true }), judul(nama.toUpperCase(), { spacing: { after: 100 }, teks: { bold: true, size: 20 } }), p(`Harga satuan di bawah ini sudah disetarakan, yaitu termasuk PPN dan bagian ongkos kirim.`, { teks: { size: 18 } }),
        tabel(kr, [baris(['No', 'Barang/jasa dan volume', 'Penyedia dan tanggal cek', 'Harga satuan', 'Produk dan tautan'].map((t, i) => sel(t, kr[i], { kepala: true, rata: T.CENTER, ukuran: 17 })), true), ...barisRef]),
        p([new D.TextRun({ text: `Jumlah seluruhnya ${rp(total)} (${terbilang(Math.round(total))}).`, bold: true })], { spacing: { before: 140, after: 80 } }), ...alasan.map(x => p(x)), ...ttd()] }] });
}
async function unduhPersiapan(d) {
  await muatDocx(); simpanBerkas(await docx.Packer.toBlob(dokumenPersiapan({ ...d, logo: await ambilLogo() })), namaBerkas('Dokumen Persiapan', d.k, '.docx'));
}

// Lampiran "SPESIFIKASI" (Format 3 SE Sekda 84/SE/2019) pada Surat PPK kepada PP
function lampiranSpesifikasi(s, ttd, KOP) {
  const d = s.isi, x = d.spesifikasi; if (!x?.item?.length) return '';
  const p = 1 + Number(x.ppn_persen || 0) / 100, total = Math.round(x.item.reduce((t, i) => t + i.jumlah * i.harga, 0)), sub = Math.round(total / p);
  return `<div class="surat halaman-baru">${KOP}<p class="tengah"><b>SPESIFIKASI</b><br><span class="kecil-cetak">Lampiran Surat Nomor ${esc(s.nomor)} tanggal ${tgl(s.tanggal)}</span></p>
    <table class="tanpa-garis identitas"><tr><td>Pekerjaan</td><td>: ${esc(d.anggaran?.pekerjaan)}</td></tr><tr><td>Paket</td><td>: ${esc(d.paket?.nomor_paket)}</td></tr><tr><td>Tahun Anggaran</td><td>: ${esc(d.anggaran?.tahun)}</td></tr></table>
    <table class="rincian"><tr><th style="width:28px">No</th><th>Uraian</th><th>Volume</th><th>Harga Satuan (Rp)</th><th>Jumlah (Rp)</th></tr>
    ${x.item.map((i, n) => `<tr><td class="tengah">${n + 1}</td><td>${esc(i.nama)}${i.spesifikasi ? `<br>${esc(i.spesifikasi)}` : ''}</td><td class="tengah">${angka(i.jumlah)} ${esc(i.satuan)}</td><td class="angka">${angka(i.harga / p)}</td><td class="angka">${angka(i.jumlah * i.harga / p)}</td></tr>`).join('')}
    <tr><td colspan="4" class="angka">Jumlah</td><td class="angka">${angka(sub)}</td></tr><tr><td colspan="4" class="angka">PPN ${Number(x.ppn_persen) ? angka(x.ppn_persen) + '%' : '(tidak dikenai)'}</td><td class="angka">${angka(total - sub)}</td></tr><tr><td colspan="4" class="angka"><b>Total</b></td><td class="angka"><b>${angka(total)}</b></td></tr>
    <tr><td colspan="5"><i>Terbilang : ${esc(terbilang(total))}</i></td></tr></table>${ttd('Pejabat Pembuat Komitmen', d.ppk)}</div>`;
}
// Kalimat pada Nota Dinas dan Surat KPA pengganti
function alineaPengganti(s) {
  const u = s.isi.persetujuan_ulang; if (!u) return '';
  const lama = (u.surat_lama || []).filter(x => x.jenis === s.jenis), nama = s.jenis === 'nota_dinas_pptk' ? 'Nota Dinas' : 'Surat';
  return `<p>${nama} ini ${u.sebagian ? 'mengubah sebagian' : 'menggantikan'} ${nama} ${lama.map(x => `Nomor ${esc(x.nomor)} tanggal ${tgl(x.tanggal)}`).join(' dan ') || 'sebelumnya'}. Nilai yang disetujui pada ${tgl(u.tanggal_setuju)} sebesar ${rp(u.nilai_lama)} disesuaikan menjadi ${rp(u.nilai_baru)} berdasarkan hasil survei harga pada ${tgl(u.tanggal_survei)}.${u.penyesuaian ? ` Penyesuaian: ${esc(u.penyesuaian.replace(/[.]$/, ''))}.` : ''}</p>`;
}
// ---------- tambahan pada halaman formulir ----------
function pasangMintaHarga(id, tombol, ulang) {
  const b = document.createElement('button'); b.className = 'besar'; b.id = 'minta-harga'; b.textContent = 'Kirim ke PP untuk harga penawaran'; tombol.before(b, ' ');
  tekan(b, async () => {
    const c = prompt('Pesan untuk PP (boleh kosong), mis. mohon cek kerusakan AC ruang gizi:'); if (c === null) return;
    await rpc('perencana_minta_harga', { p_id: id, p_catatan: c.trim() || null }); setNotis('Formulir ditahan dan dikirim ke PP untuk diisi harga penawarannya.', 'kuning'); ulang();
  });
}
async function panelAnggaranFormulir(f, item, ulang) {
  const m = new Map(); item.filter(i => i.mata_anggaran_id).forEach(i => m.set(i.mata_anggaran_id, (m.get(i.mata_anggaran_id) || 0) + jumlahItem(i) * Number(i.harga_satuan)));
  await panelAnggaran($('#anggaran'), m, { formulir: f.id, ulang: ['menunggu_perencana', 'ditahan'].includes(f.status) ? ulang : null });
}
async function bagianTambahanFormulir({ f, item, giliran, peranLangkah, ulang }) {
  const pp = punya('pp') || punya('tenaga_pendukung_pp'), dalamParaf = (f.status || '').startsWith('menunggu_');
  // Ketersediaan anggaran untuk para pemeriksa
  if (['perencana', 'pptk', 'ka_tu', 'kapus', 'ppk', 'admin'].some(punya) && (dalamParaf || f.status === 'ditahan')) {
    await panelAnggaranFormulir(f, item, ulang);
  }
  // Sifat mendesak disahkan Ka TU (atau Kapus bila Ka TU sendiri pemohonnya)
  if (f.mendesak && !f.mendesak_putusan && dalamParaf && (punya('ka_tu') || punya('kapus')) && ((giliran && peranLangkah === 'ka_tu') || (await rpc('daftar_kerja')).some(d => d.id === f.id && d.kelompok === 'sahkan_mendesak' && d.giliran))) {
    $('#aksi-lain').insertAdjacentHTML('beforeend', kotak('Pengesahan sifat mendesak', `<p>Alasan pemohon: ${esc(f.alasan_mendesak || '(belum ditulis)')}</p><details class="jelas"><summary>Akibat bila disahkan</summary><div>Bila disahkan, PP bisa menyurvei harga lebih awal. Paraf tetap lengkap, dan pesanan tetap menunggu cek pagu serta persetujuan Kapus.</div></details>
      <label>Catatan (wajib bila tidak disahkan)<textarea id="cat-mendesak"></textarea></label><div class="baris-tombol"><button id="sah-ya">Sahkan mendesak</button><button class="kedua" id="sah-tidak">Tidak disahkan</button></div>`, 'Ka TU'));
    $('#aksi-lain').lastElementChild.classList.add('sorot');
    const putus = async ya => { const c = $('#cat-mendesak').value.trim(); if (!ya && !c) return pesan('Tulis alasan tidak mengesahkan.', true); await rpc('putuskan_mendesak', { p_id: f.id, p_sah: ya, p_catatan: c || null }); setNotis(ya ? '✓ Sifat mendesak disahkan.' : 'Permintaan diproses seperti permintaan biasa.', ya ? 'hijau' : 'kuning'); ulang(); };
    tekan($('#sah-ya'), () => putus(true)); tekan($('#sah-tidak'), () => putus(false));
  }
  // Harga penawaran (perbaikan dan pemeliharaan) atau survei lebih awal (mendesak) oleh PP
  const isiHarga = f.status === 'ditahan' && f.harga_diminta_pada, dini = dalamParaf && f.mendesak && f.mendesak_putusan === 'disahkan';
  if (!pejabat()) return;
  await ambilPpn();
  const temuan = item.length ? await q(sb.from('temuan_katalog').select('*').in('item_id', item.map(i => i.id)).order('urut')) : [];
  if (!(pp && (isiHarga || dini))) { if (temuan.length && f.status !== 'disetujui') $('#survei').innerHTML = kotak(f.harga_diisi_pada ? 'Harga penawaran dari PP' : 'Survei harga', tabelTemuan(item, temuan)); return; }
  $('#aksi-lain').insertAdjacentHTML('beforeend', kotak(isiHarga ? 'Harga penawaran' : 'Survei harga lebih awal', `<div id="isian-pp">${isianTemuan(item, temuan, isiHarga ? { judul: 'Harga penawaran per pekerjaan', ket: 'Isi harga dari penyedia yang sudah memeriksa kerusakannya. Pilih satu harga yang dipakai di formulir untuk setiap pekerjaan; pembanding lain boleh ditambahkan.', acuan: 'Pakai harga ini', minimal: 0 } : { ket: 'Permintaan ini sudah disahkan mendesak, jadi harganya bisa disurvei sambil menunggu paraf. Hasilnya terbawa ke paket setelah Kapus menyetujui.' })}</div>
    ${isiHarga ? '<label>Catatan untuk Perencana<textarea id="cat-harga" placeholder="mis. teknisi sudah memeriksa, kompresor perlu diganti"></textarea></label>' : ''}<button id="kirim-harga" class="besar">${isiHarga ? 'Simpan & kembalikan ke Perencana' : 'Simpan survei'}</button>`, 'PP / Tenaga Pendukung PP'));
  if (isiHarga || !temuan.length) $('#aksi-lain').lastElementChild.classList.add('sorot');
  pasangTemuan($('#isian-pp'));
  if (isiHarga) $('#isian-pp').querySelectorAll('.temuan-barang').forEach(b => { if (!$('.baris-temuan', b)) { $('.daftar-temuan', b).innerHTML = barisTemuan({ sumber: 'lain', acuan: true }, b.dataset.acuan); } });
  tekan($('#kirim-harga'), async () => {
    const t = bacaTemuan($('#isian-pp')); if (!t) return;
    if (!isiHarga) { if (!t.length) return pesan('Isi minimal satu harga.', true); await rpc('simpan_survei_dini', { p_formulir: f.id, p_temuan: t }); setNotis('✓ Survei harga tersimpan.'); return ulang(); }
    const kurang = item.filter(i => !t.some(x => x.item_id === i.id && x.acuan && Number(x.harga) > 0)).map(i => i.nama);
    if (kurang.length) return pesan('Pilih harga yang dipakai untuk: ' + kurang.join(', ') + '.', true);
    await rpc('pp_isi_harga', { p_id: f.id, p_temuan: t, p_catatan: $('#cat-harga').value.trim() || null }); setNotis('✓ Harga sudah masuk ke formulir dan kembali ke Perencana.'); ulang();
  });
}

// ---------- halaman Anggaran ----------
async function halamanAnggaran(idAwal) {
  const isi = $('#isi'); isi.innerHTML = '<p>Memuat…</p>';
  if (!bisaBukaAnggaran()) { isi.innerHTML = judulHalaman('Anggaran', [['', 'Anggaran']]) + '<p>Halaman ini untuk pejabat pengelola anggaran.</p>'; return; }
  const tahun = KONFIG.tahunAnggaranBawaan, ma = await q(sb.from('mata_anggaran').select('id').eq('tahun', tahun).eq('aktif', true));
  const [pos, geser] = await Promise.all([rpc('anggaran_pos', { p_ma: ma.map(m => m.id) }), q(sb.from('pergeseran_anggaran').select('*, dari:mata_anggaran!pergeseran_anggaran_dari_id_fkey(kode,pekerjaan), ke:mata_anggaran!pergeseran_anggaran_ke_id_fkey(kode,pekerjaan), pegawai(nama)').eq('tahun', tahun).order('pada', { ascending: false }).limit(100))]);
  const jml = f => pos.reduce((t, p) => t + Number(p[f]), 0), sel = n => Number(n) < 0 ? `<span class="teks-merah">−${rp(-n)} ⚠</span>` : rp(n);
  isi.innerHTML = `${judulHalaman('Anggaran BLUD ' + tahun, [['', 'Anggaran']])}${ambilNotis()}
    <div class="ubin">${[['pagu', 'pagu'], ['terpakai', 'sudah terpakai'], ['akan', 'akan terpakai'], ['sisa', 'sisa']].map(([k, t]) => `<div><b class="uang">${rp(jml(k))}</b><span>${t}</span></div>`).join('')}</div>
    ${kotak('Per pos anggaran', `<p class="kecil">Tekan nama pos untuk melihat dipakai apa saja.</p><label>Cari pos<input id="a-cari" placeholder="kode atau nama pos"></label><table class="tabel-kartu"><thead><tr><th>Pos</th><th class="angka">Pagu</th><th class="angka">Sudah terpakai</th><th class="angka">Akan terpakai</th><th class="angka">Sisa</th></tr></thead><tbody>${pos.map(p => `<tr data-cari="${esc((p.kode + ' ' + p.pekerjaan).toLowerCase())}"><td data-label="Pos"><button class="sebagai-tautan" data-pos="${p.id}" aria-expanded="false">${esc(p.kode)} ${esc(p.pekerjaan)}</button></td><td class="angka" data-label="Pagu">${rp(p.pagu)}</td><td class="angka" data-label="Sudah terpakai">${rp(p.terpakai)}</td><td class="angka" data-label="Akan terpakai">${rp(p.akan)}</td><td class="angka" data-label="Sisa">${sel(p.sisa)}</td></tr>`).join('')}</tbody></table>`)}
    ${kotak('Riwayat pergeseran', geser.length ? `<table class="tabel-kartu"><thead><tr><th>Waktu</th><th>Dari</th><th>Ke</th><th class="angka">Nilai</th><th>Alasan</th></tr></thead><tbody>${geser.map(g => `<tr><td data-label="Waktu"><div>${waktu(g.pada)}<div class="kecil">${esc(g.pegawai?.nama)}</div></div></td><td data-label="Dari">${esc(g.dari?.kode)} ${esc(g.dari?.pekerjaan)}</td><td data-label="Ke">${esc(g.ke?.kode)} ${esc(g.ke?.pekerjaan)}</td><td class="angka" data-label="Nilai">${rp(g.nilai)}</td><td data-label="Alasan"><div>${esc(g.alasan)}${g.lintas_jenis ? '<div class="kecil teks-merah">antara modal dan non-modal</div>' : ''}</div></td></tr>`).join('')}</tbody></table>` : '<p class="kecil">Belum ada pergeseran.</p>')}`;
  $('#a-cari').oninput = e => { const c = e.target.value.trim().toLowerCase(); tutup(); isi.querySelectorAll('[data-cari]').forEach(r => { r.hidden = !r.dataset.cari.includes(c); }); };
  // Rincian dibuka tepat di bawah baris yang ditekan (v24), jadi terlihat walaupun daftarnya panjang
  const tutup = () => { isi.querySelectorAll('.rinci-pos').forEach(r => r.remove()); isi.querySelectorAll('[data-pos]').forEach(b => b.setAttribute('aria-expanded', 'false')); };
  const buka = async b => {
    const sudah = b.getAttribute('aria-expanded') === 'true'; tutup(); if (sudah) return;
    const baris = document.createElement('tr'); baris.className = 'rinci-pos'; baris.innerHTML = '<td colspan="5"><div><p class="kecil">Memuat rincian…</p></div></td>';
    b.closest('tr').after(baris); b.setAttribute('aria-expanded', 'true');
    const wadah = $('div', baris), id = b.dataset.pos;
    try {
      const ada = await panelAnggaran(wadah, new Map([[id, 0]]), { judul: 'Rincian pos', ulang: () => halamanAnggaran(id) });
      if (ada.length) { await $('[data-rinci]', wadah).onclick(); baris.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } else wadah.innerHTML = '<p class="kecil">Rincian pos ini tidak tersedia untuk peran Anda.</p>';
    } catch (e) { tutup(); throw e; }
  };
  isi.querySelectorAll('[data-pos]').forEach(b => tekan(b, () => buka(b)));
  const awal = idAwal && isi.querySelector(`[data-pos="${CSS.escape(idAwal)}"]`);
  if (awal) { await buka(awal); awal.closest('tr').scrollIntoView({ block: 'center' }); }
}
