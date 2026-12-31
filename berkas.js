/* Berkas pesanan: surat jalan, nota, foto, atau berkas bertanda tangan, disimpan di Supabase Storage (versi 26, 31 Des 2026; masukan No. 86).
   Embernya privat. Hak melihat dan mengunggah dijaga basis data (migrasi 0046). Dimuat sebelum pesanan.js. */
'use strict';

const EMBER = 'berkas-pesanan', BATAS_BERKAS = 5 * 1024 * 1024, JENIS_BERKAS = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const bisaUnggah = c => c.status !== 'batal' && ['pemeriksa', 'pengadministrasi', 'pp', 'tenaga_pendukung_pp', 'ppk', 'admin'].some(punya);
const ukuranBerkas = n => n >= 1048576 ? `${angka(Math.round(n / 104857.6) / 10)} MB` : `${angka(Math.max(1, Math.round(n / 1024)))} KB`;
const judulBerkas = n => n.replace(/^\d{17}-(foto_[0-9a-f-]{36}-)?/, '');
// Foto barang ditandai id barang pesanannya pada nama berkas (masukan No. 92)
const fotoUntuk = n => n.match(/^\d{17}-foto_([0-9a-f-]{36})-/)?.[1];
// Foto dikecilkan di perangkat ini sebelum dikirim
async function kecilkanFoto(f, sisi = 1600, mutu = 0.8) {
  if (!f.type.startsWith('image/') || f.size < (sisi < 1600 ? 200 : 400) * 1024) return f;
  const g = await createImageBitmap(f, { imageOrientation: 'from-image' }), s = Math.min(1, sisi / Math.max(g.width, g.height)), k = document.createElement('canvas');
  k.width = Math.round(g.width * s); k.height = Math.round(g.height * s); const x = k.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, k.width, k.height); x.drawImage(g, 0, 0, k.width, k.height);
  const b = await new Promise(r => k.toBlob(r, 'image/jpeg', mutu)); return b && b.size < f.size ? new File([b], f.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : f;
}
async function bukaBerkas(letak) {
  const jendela = window.open('', '_blank'); // dibuka lebih dulu supaya tidak diblokir peramban
  const { data, error } = await sb.storage.from(EMBER).createSignedUrl(letak, 300);
  if (error || !data) { jendela?.close(); return pesan('Berkas tidak bisa dibuka.', true); }
  if (jendela) { jendela.opener = null; jendela.location.href = data.signedUrl; } else location.href = data.signedUrl;
}
const bagianBerkas = c => `<div class="berkas-pesanan" data-berkas="${c.id}"><div class="galeri"></div><h4>Berkas</h4><div class="daftar-berkas kecil">Memuat…</div>
  ${bisaUnggah(c) ? `<label class="tombol kedua kecil-tombol unggah-berkas">+ Unggah berkas<input type="file" class="sr" accept="${JENIS_BERKAS.join(',')}" multiple></label>
  <p class="kecil">Surat jalan, nota, atau berkas yang sudah ditandatangani. PDF atau foto, paling besar 5 MB. Foto dikecilkan otomatis. Jangan unggah KTP atau data pasien.</p>` : ''}</div>`;
async function pasangBerkas(c) {
  const w = $(`[data-berkas="${c.id}"]`); if (!w) return;
  const ember = sb.storage.from(EMBER), daftar = $('.daftar-berkas', w), isian = $('.unggah-berkas input', w), kartu = w.closest('[data-kontrak]'), boleh = bisaUnggah(c), galeri = $('.galeri', w);
  // Barang yang tidak punya slot di formulir pemeriksaan ditampilkan di galeri
  const tanpaSlot = c.kontrak_item.filter(x => !kartu.querySelector(`tr [data-foto="${x.id}"]`));
  const gambarFoto = async foto => {
    const url = new Map(); if (foto.length) { const { data } = await ember.createSignedUrls(foto.map(b => `${c.id}/${b.name}`), 3600); (data || []).forEach((x, i) => url.set(foto[i].name, x.signedUrl)); }
    const slot = x => `<div class="foto-barang" data-foto="${x.id}"></div>`, tanpaFoto = c.kontrak_item.filter(x => !foto.some(b => fotoUntuk(b.name) === x.id)).length, ada = foto.some(b => tanpaSlot.some(x => x.id === fotoUntuk(b.name)));
    galeri.innerHTML = tanpaSlot.length && (ada || boleh) ? `<details class="lipat" ${ada ? 'open' : ''}><summary><b>Foto barang</b> <span class="kecil">${foto.length ? `${foto.length} foto${tanpaFoto ? `, ${tanpaFoto} barang belum ada fotonya` : ''}` : 'belum ada'}</span></summary>${tanpaSlot.filter(x => boleh || foto.some(b => fotoUntuk(b.name) === x.id)).map(x => `<div class="baris-foto"><span>${esc(c.namaBarang[x.id])}</span>${slot(x)}</div>`).join('')}</details>` : '';
    if (foto.length && pejabat()) galeri.insertAdjacentHTML('beforeend', `<p><a href="#/dokumentasi/${c.id}">Lembar dokumentasi berkop (${foto.length} foto)</a></p>`);
    kartu.querySelectorAll('[data-foto]').forEach(s => { const id = s.dataset.foto, nama = esc(c.namaBarang[id]);
      s.innerHTML = foto.filter(b => fotoUntuk(b.name) === id).map(b => `<span class="satu-foto"><button type="button" data-buka-berkas="${esc(b.name)}" aria-label="Buka foto ${nama}"><img src="${esc(url.get(b.name) || '')}" alt="Foto ${nama}" loading="lazy"></button>${boleh && c.status === 'berjalan' ? `<button type="button" class="hapus-foto" data-hapus-berkas="${esc(b.name)}" aria-label="Hapus foto ${nama}">×</button>` : ''}</span>`).join('')
        + (boleh ? `<label class="tombol kedua kecil-tombol tambah-foto">+ Foto<input type="file" class="sr" accept="image/jpeg,image/png,image/webp" multiple aria-label="Tambah foto ${nama}"></label>` : '');
      const i = $('input', s); if (i) i.onchange = () => kirim(i, `foto_${id}-`); });
  };
  const muat = async () => {
    const { data, error } = await ember.list(c.id, { limit: 1000, sortBy: { column: 'name', order: 'asc' } });
    if (error) { daftar.textContent = 'Berkas belum bisa dimuat.'; return; }
    const foto = data.filter(b => fotoUntuk(b.name)), lain = data.filter(b => !fotoUntuk(b.name));
    await gambarFoto(foto);
    daftar.innerHTML = lain.length ? `<ul>${lain.map(b => `<li><button type="button" class="tautan" data-buka-berkas="${esc(b.name)}">${esc(judulBerkas(b.name))}</button> <span class="kecil">${ukuranBerkas(b.metadata?.size || 0)}, ${tgl(b.created_at)}</span>${isian && c.status === 'berjalan' ? ` <button type="button" class="tautan teks-merah" data-hapus-berkas="${esc(b.name)}">hapus</button>` : ''}</li>`).join('')}</ul>` : 'Belum ada berkas.';
    kartu.querySelectorAll('[data-buka-berkas]').forEach(b => { b.onclick = () => bukaBerkas(`${c.id}/${b.dataset.bukaBerkas}`); });
    kartu.querySelectorAll('[data-hapus-berkas]').forEach(b => tekan(b, async () => {
      if (!confirm(`Hapus ${judulBerkas(b.dataset.hapusBerkas)}?`)) return;
      const { data: d, error: e } = await ember.remove([`${c.id}/${b.dataset.hapusBerkas}`]);
      if (e || !d?.length) return pesan('Berkas hanya bisa dihapus oleh yang mengunggahnya, selama pesanan masih berjalan.', true);
      pesan('Berkas dihapus.'); await muat();
    }));
  };
  const kirim = async (isian, awalan = '') => {
    const pilihan = [...isian.files]; if (!pilihan.length) return;
    const label = isian.closest('label'); label.classList.add('sibuk'); isian.disabled = true; let jadi = 0; const gagal = [];
    for (const asli of pilihan) {
      if (!JENIS_BERKAS.includes(asli.type) || (awalan && !asli.type.startsWith('image/'))) { gagal.push(`${asli.name}: hanya ${awalan ? '' : 'PDF, '}JPG, PNG, atau WebP`); continue; }
      let f = asli; try { f = awalan ? await kecilkanFoto(asli, 1280, 0.75) : await kecilkanFoto(asli); } catch (e) { /* foto dikirim apa adanya */ }
      if (f.size > BATAS_BERKAS) { gagal.push(`${asli.name}: lebih dari 5 MB`); continue; }
      const akhiran = f.name.match(/\.\w{2,5}$/)?.[0].toLowerCase() || '', dasar = jadiSlug(f.name.replace(/\.\w{2,5}$/, '')).slice(0, 60) || 'berkas', cap = new Date().toISOString().replace(/\D/g, '').slice(0, 17);
      const { error } = await ember.upload(`${c.id}/${cap}-${awalan}${dasar}${akhiran}`, f, { contentType: f.type, upsert: false });
      if (error) gagal.push(`${asli.name}: ${/row-level|unauthorized/i.test(error.message) ? 'ditolak, ruang penyimpanan penuh atau Anda tidak berhak mengunggah' : 'gagal dikirim, coba lagi'}`); else jadi++;
    }
    isian.value = ''; isian.disabled = false; label.classList.remove('sibuk');
    pesan(gagal.length ? `${jadi ? jadi + ' berkas terunggah. ' : ''}Tidak terunggah: ${gagal.join('; ')}.` : `${jadi} berkas terunggah.`, gagal.length > 0); await muat();
  };
  if (isian) isian.onchange = () => kirim(isian);
  await muat();
}
// Sisa ruang untuk admin; unggahan berhenti di 900 MB dari kuota gratis 1 GB
async function infoRuang() {
  const { data, error } = await sb.rpc('ruang_berkas'); if (error || data == null) return '';
  return `<div class="notis ${data > 700 * 1048576 ? 'kuning' : ''}">Ruang berkas terpakai <b>${ukuranBerkas(data)}</b> dari 900 MB yang boleh dipakai.</div>`;
}
