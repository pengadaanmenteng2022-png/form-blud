/* Pesanan sampai BAPP, penyedia, dan penggabungan mingguan (versi 22, 30 Des 2026: PDF INAPROC, batas harga PPK, dan satu tombol terbitkan dokumen; versi 13: awal).
   Dimuat sebelum aplikasi.js dan memakai alat bantu di sana. Aturan dijaga di basis data (migrasi 0015 dan 0044). */
'use strict';

const NAMA_BENTUK = { surat_pesanan: 'Surat Pesanan', inaproc: 'Pesanan INAPROC', spk: 'SPK', surat_perjanjian: 'Surat Perjanjian' };
const NAMA_SERAH = { ba: 'BAHP dan BAST', bast: 'BAST', surat_jalan: 'Surat jalan/nota pengiriman yang ditandatangani PPK', tanda_terima: 'Tanda tangan PPK pada bukti pembelian' };
const ASPEK_KINERJA = [['Kualitas dan Kuantitas', 30], ['Biaya', 20], ['Waktu', 30], ['Layanan', 20]];
const KRITERIA_KINERJA = { 1: 'Cukup', 2: 'Baik', 3: 'Sangat Baik' };
const predikatKinerja = n => n >= 3 ? 'Sangat Baik' : n >= 2 ? 'Baik' : n >= 1 ? 'Cukup' : 'Buruk';
const bisaKelolaPenyedia = () => ['pp', 'ppk', 'pengadministrasi', 'admin'].some(punya);
const isoHariIni = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
const buka = u => /^https?:\/\//i.test(u || '') ? `<a href="${esc(u)}" target="_blank" rel="noopener">buka berkas</a>` : '';
const dppDari = (total, persen) => Math.round(total * 100 / (100 + Number(persen || 0)));

// Tombol yang tidak bisa terklik ganda (nomor dokumen tidak boleh terambil dua kali)
function tekan(el, kerja) {
  if (!el) return;
  el.onclick = async () => {
    el.disabled = true;
    try { await kerja(); } catch (e) { console.error(e); } finally { el.disabled = false; }
  };
}

// ---------- bagian pesanan pada halaman paket ----------
// Mengembalikan daftar langkah yang sedang berjalan untuk kartu "Langkah Anda sekarang"
const KOLOM_KONTRAK = '*, penyedia(*), kontrak_item(*), pemeriksaan(*, pemeriksaan_item(*), pemeriksa:pegawai(nama)), kedatangan(*, kedatangan_item(*), pemeriksa:pegawai(nama)), petugas_pemeriksa(pegawai_id, pegawai!petugas_pemeriksa_pegawai_id_fkey(nama)), penilaian_kinerja(*), surat(id,jenis,nomor,tanggal,status,alasan_batal,ttd_basah_pada,pemeriksaan_id,sumber)';
const ambilPesanan = id => Promise.all([q(sb.from('kontrak').select(KOLOM_KONTRAK).eq('paket_id', id).order('dibuat_pada')), rpc('info_pesanan', { p_paket: id })]);
async function gambarPesanan(k, item, ulang, suratPaket = [], harga = [], data = ambilPesanan(k.id)) {
  const wadah = $('#pesanan');
  if (!['pemilihan', 'kontrak', 'diterima', 'selesai'].includes(k.status)) return [];
  const [kontrak, { bentuk, pemesan: pembuat, wajib, tim: timPeriksa }] = await data, aktif = kontrak.filter(c => c.status !== 'batal');
  aktif.forEach(c => { c.tim = timPeriksa; c.satuanBarang = Object.fromEntries(c.kontrak_item.map(x => [x.id, item.find(z => z.id === x.item_id)?.satuan || ''])); c.namaBarang = Object.fromEntries(c.kontrak_item.map(x => { const i = item.find(z => z.id === x.item_id); return [x.id, i ? i.nama + (i.formulir?.unit && c.kontrak_item.filter(z => item.find(y => y.id === z.item_id)?.nama === i.nama).length > 1 ? ` (${i.formulir.unit.nama})` : '') : 'Barang']; })); });
  const dipesan = {};
  aktif.forEach(c => c.kontrak_item.forEach(x => { dipesan[x.item_id] = (dipesan[x.item_id] || 0) + Number(x.jumlah); }));
  const sisa = item.map(i => ({ ...i, sisa: Number(i.jumlah_disetujui) - (dipesan[i.id] || 0) })).filter(i => i.sisa > 0);
  const bolehBuat = sisa.length && !k.sisa_ditutup_alasan && ['pemilihan', 'kontrak'].includes(k.status);
  wadah.innerHTML = `${bolehBuat && !aktif.length ? '<div id="buat-pesanan"></div>' : ''}${aktif.map(c => kartuKontrak(c, item, wajib[c.id], suratPaket, pembuat)).join('')}${bolehBuat && aktif.length ? '<div id="buat-pesanan"></div>' : ''}
    ${bolehBuat && aktif.length && punya('ppk') ? kotak('Barang yang belum dipesan', `<p>${sisa.map(i => `${esc(i.nama)} (${angka(i.sisa)} ${esc(i.satuan)})`).join(', ')}</p>
      <button class="kedua" id="tutup-sisa">Tutup sisa (tidak jadi dibeli)</button>`, 'PPK') : ''}
    ${k.sisa_ditutup_alasan ? `<div class="notis kuning">Sisa barang tidak jadi dibeli: ${esc(k.sisa_ditutup_alasan)}</div>` : ''}
    ${kontrak.length > aktif.length ? `<details class="lipat kartu"><summary>Pesanan yang dibatalkan (${kontrak.length - aktif.length})</summary>${kontrak.filter(c => c.status === 'batal').map(c => `<p>${esc(c.nomor)} · ${esc(c.penyedia?.nama)} · ${esc(c.alasan_batal)}</p>`).join('')}</details>` : ''}`;
  aktif.forEach(c => pasangKontrak(c, item, wajib[c.id], ulang));
  if ($('#cetak-semua')) $('#cetak-semua').innerHTML = aktif.map(c => bagianCetak(c, wajib[c.id], suratPaket)).join('');
  tekan($('#tutup-sisa'), async () => {
    const alasan = prompt('Alasan sisa barang tidak jadi dibeli?'); if (alasan === null) return;
    await rpc('tutup_sisa_pesanan', { p_paket: k.id, p_alasan: alasan }); setNotis('Sisa barang ditutup.', 'kuning'); ulang();
  });
  if (bolehBuat && punya(pembuat)) await formPesanan(k, sisa, bentuk, aktif, ulang, harga, pembuat, suratPaket.find(s => s.jenis === 'surat_ppk_pp' && s.status === 'terbit'));
  const langkah = aktif.flatMap(c => langkahKontrak(c, wajib[c.id], suratPaket, k, pembuat).map(x => ({ ...x, kontrak: c })));
  if (bolehBuat) langkah[aktif.length ? 'push' : 'unshift']({ no: 5, peran: [pembuat], judul: aktif.length ? `Pesan ${sisa.length} barang yang belum dipesan` : bentuk === 'surat_pesanan' ? 'Buat Surat Pesanan' : bentuk === 'inaproc' ? 'Pesan di INAPROC, lalu catat di sini' : `Catat ${NAMA_BENTUK[bentuk]}`,
    info: bentuk !== 'inaproc' ? '' : pembuat === 'pp' ? 'Nilainya sampai Rp200 juta, jadi Pejabat Pengadaan yang memesan di INAPROC.' : 'Nilainya di atas Rp200 juta, jadi PPK yang memesan di INAPROC.',
    apa: bentuk === 'inaproc' ? `${pembuat === 'pp' ? 'Anda yang memesan, dengan akun PP, karena nilainya sampai Rp200 juta.' : 'Anda yang memesan, dengan akun PPK, karena nilainya di atas Rp200 juta.'} Setelah Surat Pesanannya terbit di INAPROC, unggah PDF-nya di bawah. Isiannya terisi sendiri.` : bentuk === 'surat_pesanan' ? 'Pilih penyedia dan isi harga hasil negosiasi. Nomor Surat Pesanan terbit otomatis.' : 'Pilih penyedia dan isi harga hasil negosiasi.',
    cek: ['Nama penyedia sudah benar.', 'Jumlah dan harga setiap barang sudah sama dengan pesanan.', 'Total tidak melebihi harga yang ditetapkan PPK.'] });
  return langkah;
}

async function formPesanan(k, sisa, bentuk, aktif, ulang, harga, pembuat, suratPpk) {
  let [penyedia, atur, belanja] = await Promise.all([q(sb.from('penyedia').select('*').eq('aktif', true).order('nama')), q(sb.from('pengaturan').select('*').eq('kunci', 'ppn_persen')),
    q(sb.from('kontrak').select('penyedia_id,nilai_total,paket!inner(mata_anggaran_id)').neq('status', 'batal').eq('paket.mata_anggaran_id', k.mata_anggaran_id))]);
  const luar = bentuk === 'inaproc', tetap = new Map(harga.map(h => [h.item_id, Number(h.harga)])), sudahDipesan = aktif.reduce((t, c) => t + Number(c.nilai_total), 0);
  const hargaAwal = i => tetap.get(i.id) ?? Number(i.harga_satuan);
  let pdf = null;
  $('#buat-pesanan').innerHTML = kotak(`5. ${bentuk === 'surat_pesanan' ? 'Buat Surat Pesanan' : 'Catat ' + NAMA_BENTUK[bentuk]}`, `
    ${aktif.length ? '<div class="notis kuning">Paket ini sudah punya pesanan. Satu surat PPK diusahakan untuk satu toko, jadi buat pesanan tambahan hanya bila memang terpaksa.</div>' : ''}
    ${luar ? `<div class="unggah"><label for="k-pdf"><b>Unggah PDF Surat Pesanan dari INAPROC</b></label><input id="k-pdf" type="file" accept="application/pdf,.pdf">
      <p class="kecil">Nomor, tanggal, penyedia, jumlah, dan harga terisi dari PDF.</p><details class="jelas"><summary>Penjelasan</summary><div>Berkasnya hanya dibaca di perangkat ini dan tidak disimpan di SAPI. Kalau PDF-nya belum ada, isi sendiri di bawah.</div></details><div id="k-hasil-pdf"></div></div>` : ''}
    ${['spk', 'surat_perjanjian'].includes(bentuk) ? `<p class="kecil">Nomor terbit di sini. Naskah ${esc(NAMA_BENTUK[bentuk])} masih disusun sendiri, belum dibuatkan SAPI.</p>` : ''}
    <div class="grid"><label>Penyedia <span class="wajib">*</span><select id="k-penyedia"></select><button type="button" class="tautan kecil" id="k-tambah">+ Penyedia belum ada di daftar</button></label>
    ${luar ? `<label>Nomor pesanan INAPROC <span class="wajib">*</span><input id="k-nomor"></label><label>Tanggal pesanan INAPROC <span class="wajib">*</span><input id="k-tanggal" type="date" max="${isoHariIni()}"></label>` : ''}
    <fieldset class="rentang penuh"><legend>${untukJasa(k) ? 'Jasa disediakan' : 'Barang dikirim'} antara tanggal <span class="wajib">*</span></legend><div><input id="k-mulai" type="date" value="${luar ? '' : isoHariIni()}" ${luar ? '' : `min="${isoHariIni()}"`} aria-label="Paling awal"> <span>sampai</span> <input id="k-batas" type="date" ${luar ? '' : `min="${isoHariIni()}"`} aria-label="Paling lambat"></div>
      <p class="kecil">Tanggal akhir adalah batas pesanan, yaitu hari terakhir ${untukJasa(k) ? 'penyedia menyediakan jasanya. Ini bukan akhir masa sewa atau langganan.' : 'penyedia mengirim barang.'} Lewat dari tanggal itu dihitung terlambat dan bisa dikenai denda 1/1000 per hari. Tanggal awal terisi tanggal pesanan dan boleh diganti.</p></fieldset>
    <label id="wadah-ppn" hidden>PPN (%)<input id="k-ppn" type="number" step="any" min="0" max="20" value="${esc(atur[0]?.nilai || '')}"></label></div>
    <div id="k-data-penyedia"></div>
    <table class="tabel-kartu"><thead><tr><th>Barang/jasa</th><th class="angka">Belum dipesan</th><th>Jumlah dipesan</th><th>Harga akhir per satuan (termasuk pajak)</th><th class="angka">Total</th></tr></thead><tbody>
    ${sisa.map(i => `<tr data-item="${i.id}"><td data-label="Barang"><div>${esc(i.nama)}<br><span class="kecil">${esc([i.spesifikasi, k.gabungan ? i.formulir?.unit?.nama : ''].filter(Boolean).join(' · '))}</span><div class="dari-pdf"></div></div></td><td class="angka" data-label="Belum dipesan">${angka(i.sisa)} ${esc(i.satuan)}</td>
      <td data-label="Jumlah"><input class="j" type="number" step="any" min="0" max="${i.sisa}" value="${i.sisa}" aria-label="Jumlah ${esc(i.nama)}"></td><td data-label="Harga akhir"><div><input class="h" type="number" step="any" min="0" value="${esc(hargaAwal(i))}" aria-label="Harga ${esc(i.nama)}">${tetap.has(i.id) ? `<span class="kecil">harga PPK ${rp(tetap.get(i.id))}</span>` : ''}</div></td><td class="angka t" data-label="Total"></td></tr>`).join('')}</tbody></table>
    <p class="kecil">Isi 0 untuk barang yang tidak dipesan ke toko ini.</p><p class="total" id="k-total"></p><div id="k-ingat"></div>
    <details class="lipat"><summary class="kecil">Alamat kirim (boleh dilewati)</summary><div class="grid"><label class="penuh">Alamat kirim<input id="k-alamat" value="Puskesmas Menteng, Jalan Pegangsaan Barat Nomor 14, Jakarta Pusat"></label></div></details><p class="kecil">Berkas pesanan bisa diunggah setelah pesanannya tersimpan.</p>
    <button class="besar" id="k-simpan">${bentuk === 'surat_pesanan' ? 'Terbitkan Surat Pesanan' : 'Simpan pesanan'}</button>
    ${aktif.length ? '' : `<details class="lipat"><summary class="kecil">Harga atau barangnya perlu diubah? Kembalikan ke PPK</summary><p class="kecil">Paket kembali ke tahap PPK. Setelah harganya ditetapkan lagi, PPK mengirimkannya ke PP seperti biasa.</p>
      <label>Alasan <span class="wajib">*</span><textarea id="k-alasan-kembali" maxlength="500" placeholder="mis. harga penyedia terendah masih di atas harga yang ditetapkan"></textarea></label><button class="kedua" id="k-kembali">Kembalikan ke PPK</button></details>`}`, NAMA_PERAN[pembuat]);
  const wadah = $('#buat-pesanan'); wadah.firstElementChild.classList.add('sorot');
  const isiPilihan = id => { $('#k-penyedia').innerHTML = `<option value="">(pilih)</option>${penyedia.map(p => `<option value="${p.id}" ${p.id === id ? 'selected' : ''}>${esc(p.nama)}</option>`).join('')}`; };
  isiPilihan();
  const pilihan = () => penyedia.find(p => p.id === $('#k-penyedia').value);
  const wadahBaris = () => [...wadah.querySelectorAll('tr[data-item]')];
  // Harga dari PDF disimpan utuh supaya totalnya sama persis; yang tampil dibulatkan dua angka
  const hargaBaris = tr => { const h = $('.h', tr); return h.dataset.tepat && h.value === h.dataset.tampil ? Number(h.dataset.tepat) : Number(h.value); };
  const totalBaris = tr => Math.round(Number($('.j', tr).value) * hargaBaris(tr) * 100) / 100;
  const baris = () => wadahBaris().map(tr => ({ item_id: tr.dataset.item, jumlah: Number($('.j', tr).value), harga_satuan: hargaBaris(tr) }));
  // Tanggal awal mengikuti tanggal pesanan sampai diganti sendiri
  let mulaiSendiri = false; const isiMulai = () => { if (luar && !mulaiSendiri) $('#k-mulai').value = $('#k-tanggal').value; };
  const hitung = () => {
    let total = 0; isiMulai();
    wadahBaris().forEach(tr => { const t = totalBaris(tr); total += t; $('.t', tr).textContent = rp(t); });
    total = Math.round(total * 100) / 100;
    const pkp = !!pilihan()?.pkp; $('#wadah-ppn').hidden = !pkp;
    const dpp = dppDari(total, pkp ? $('#k-ppn').value : 0);
    $('#k-total').innerHTML = `Total ${rp(total)}${pkp ? `<br><span class="kecil">DPP ${rp(dpp)} + PPN ${rp(total - dpp)}</span>` : ''}`;
    // Batas yang sama dijaga di basis data
    const dipesan = baris().filter(b => b.jumlah > 0), bertetap = dipesan.length && dipesan.every(b => tetap.has(b.item_id));
    const batasBarang = bertetap ? Math.round(dipesan.reduce((t, b) => t + b.jumlah * tetap.get(b.item_id), 0) * 100) / 100 : Infinity, batasPaket = Number(k.nilai_hps || k.nilai_perkiraan) - sudahDipesan, batas = Math.min(batasBarang, batasPaket), mendahului = luar && suratPpk && $('#k-tanggal').value && $('#k-tanggal').value < suratPpk.tanggal;
    const setahun = total + belanja.filter(b => b.penyedia_id === $('#k-penyedia').value).reduce((t, b) => t + Number(b.nilai_total), 0);
    const semua = total + belanja.reduce((t, b) => t + Number(b.nilai_total), 0), pagu = Number(k.mata_anggaran.pagu), lewat = total > batas;
    const hariBatas = $('#k-batas').value ? Math.round((new Date($('#k-batas').value) - new Date(isoHariIni())) / 864e5) : 0;
    $('#k-ingat').innerHTML = (k.keadaan_mendesak && hariBatas > 30 ? `<div class="notis kuning">Permintaan ini mendesak, tetapi batas pesanannya masih ${angka(hariBatas)} hari lagi (${tgl($('#k-batas').value)}). Pastikan tanggalnya benar.</div>` : '') + (mendahului ? `<div class="notis merah"><b>Belum bisa disimpan. Tanggal pesanan INAPROC (${tgl($('#k-tanggal').value)}) mendahului Surat PPK kepada PP (${tgl(suratPpk.tanggal)}).</b> Pastikan PDF yang diunggah memang untuk paket ini.</div>` : '') + (lewat ? `<div class="notis merah"><b>Belum bisa disimpan. Total lebih tinggi ${rp(Math.round((total - batas) * 100) / 100)} dari ${k.nilai_hps ? 'harga yang ditetapkan PPK' : 'nilai yang disetujui KPA'} (${rp(batas)}).</b> Negosiasikan harganya${aktif.length ? '.' : ', atau kembalikan paket ke PPK lewat pilihan di bawah tombol.'}</div>` : '')
      + (pdf?.total && Math.abs(total - pdf.total) >= 1 ? `<div class="notis kuning">Total di sini ${rp(total)}, sedangkan di PDF ${rp(pdf.total)}. Periksa jumlah dan harga setiap barang.</div>` : '')
      + (pagu && semua > pagu ? `<div class="notis merah">Seluruh pesanan pada mata anggaran ini menjadi ${rp(semua)}, melebihi pagu ${rp(pagu)}.</div>` : '')
      + ($('#k-penyedia').value && setahun > 2e8 ? `<div class="notis kuning">Belanja mata anggaran ini ke penyedia yang sama menjadi ${rp(setahun)} setahun, melewati Rp200 juta. PPK dan PP perlu menilai dugaan pemecahan paket.</div>` : '');
    $('#k-simpan').disabled = !!(lewat || mendahului);
  };
  // Data penyedia dilengkapi di sini supaya tidak perlu pindah halaman
  const formPenyedia = (awal, id, ket) => {
    const w = $('#k-data-penyedia');
    w.innerHTML = `<div class="kotak-kembalikan"><p><b>${id ? 'Lengkapi data ' + esc(awal.nama) : 'Penyedia baru'}</b></p>${ket ? `<p class="kecil">${ket}</p>` : ''}<div class="grid"><label>Nama usaha <span class="wajib">*</span><input data-y="nama" value="${esc(awal.nama)}"></label><label>Nama penanda tangan <span class="wajib">*</span><input data-y="pemilik" value="${esc(awal.pemilik)}"></label>
      <label>Jabatan penanda tangan <span class="wajib">*</span><input data-y="jabatan_pemilik" value="${esc(awal.jabatan_pemilik)}"></label><label>NPWP usaha<input data-y="npwp" value="${esc(awal.npwp)}"></label><label class="penuh">Alamat usaha <span class="wajib">*</span><input data-y="alamat" value="${esc(awal.alamat)}"></label>
      <label class="centang"><input type="checkbox" data-pkp ${awal.pkp ? 'checked' : ''}> Pengusaha Kena Pajak (PKP)</label></div><button type="button" id="k-y-simpan">Simpan data penyedia</button> <button type="button" class="kedua" id="k-y-batal">Batal</button></div>`;
    $('#k-y-batal').onclick = () => { w.innerHTML = ''; };
    tekan($('#k-y-simpan'), async () => {
      const d = Object.fromEntries([...w.querySelectorAll('[data-y]')].map(x => [x.dataset.y, x.value.trim()]));
      if (!d.nama || !d.pemilik || !d.jabatan_pemilik || !d.alamat) return pesan('Isi nama usaha, penanda tangan, jabatan, dan alamat.', true);
      const baru = await rpc('simpan_penyedia', { p_id: id || null, p_data: { ...d, pkp: $('[data-pkp]', w).checked } });
      penyedia = await q(sb.from('penyedia').select('*').eq('aktif', true).order('nama')); isiPilihan(baru); w.innerHTML = ''; pesan('Data penyedia tersimpan.'); hitung();
    });
  };
  const periksaPenyedia = () => {
    const p = pilihan(); $('#k-data-penyedia').innerHTML = ''; if (!p) return;
    const dari = pdf?.penyedia || {}, kurang = !p.pemilik || !p.jabatan_pemilik || !p.alamat, belumPkp = pdf?.ppn > 0 && !p.pkp;
    if (kurang || belumPkp) formPenyedia({ nama: p.nama, pemilik: p.pemilik || dari.pemilik, jabatan_pemilik: p.jabatan_pemilik || dari.jabatan_pemilik, npwp: p.npwp || dari.npwp, alamat: p.alamat || dari.alamat, pkp: p.pkp || belumPkp }, p.id,
      [kurang ? 'Nama penanda tangan, jabatan, dan alamat tercetak di berita acara, jadi perlu diisi sebelum pesanan disimpan.' : '', belumPkp ? 'Pesanan ini memuat PPN, sedangkan penyedianya belum ditandai PKP.' : '', pdf ? 'Isian diambil dari PDF, periksa dulu.' : ''].filter(Boolean).join(' '));
  };
  $('#k-tambah').onclick = () => formPenyedia({ ...(pdf?.penyedia || {}), jabatan_pemilik: pdf?.penyedia.jabatan_pemilik || 'Direktur', pkp: pdf?.ppn > 0 }, null, 'Jangan isi NIK, nomor rekening, atau alamat rumah pribadi.');
  const pakaiPenyedia = id => { $('#k-penyedia').value = id; periksaPenyedia(); hitung(); };

  const pasangBarang = pilih => {
    const sisaPdf = pdf.barang.map(b => b.jumlah);
    wadahBaris().forEach((tr, n) => {
      const c = pilih[n], i = sisa[n], h = $('.h', tr);
      $('.dari-pdf', tr).innerHTML = `<label class="kecil">Di PDF<select class="p" aria-label="Barang di PDF untuk ${esc(i.nama)}"><option value="-1">(tidak ada di pesanan ini)</option>${pdf.barang.map((b, x) => `<option value="${x}" ${x === c ? 'selected' : ''}>${esc(b.nama)} · ${angka(b.jumlah)} ${esc(b.satuan)}</option>`).join('')}</select></label>`;
      const b = pdf.barang[c];
      if (!b) { $('.j', tr).value = 0; delete h.dataset.tepat; h.value = hargaAwal(i); return; }
      const terakhir = !pilih.slice(n + 1).includes(c), ambil = terakhir ? sisaPdf[c] : Math.min(sisaPdf[c], Number(i.sisa)); sisaPdf[c] -= ambil;
      $('.j', tr).value = ambil; h.dataset.tepat = b.total / b.jumlah; h.dataset.tampil = h.value = String(Math.round(b.total / b.jumlah * 100) / 100);
      if (ambil > Number(i.sisa)) $('.dari-pdf', tr).insertAdjacentHTML('beforeend', `<div class="teks-merah kecil">Jumlah di PDF lebih banyak daripada yang belum dipesan (${angka(i.sisa)} ${esc(i.satuan)}).</div>`);
    });
    const lepas = pdf.barang.filter((_, x) => !pilih.includes(x));
    $('#k-lepas').innerHTML = lepas.length ? `<div class="notis merah"><b>Belum dipasangkan dengan barang di paket:</b> ${lepas.map(b => `${esc(b.nama)} (${angka(b.jumlah)} ${esc(b.satuan)})`).join('; ')}. Pilih pasangannya di kolom Barang.</div>` : '';
    hitung();
  };
  if (luar) $('#k-pdf').onchange = async e => {
    e.stopPropagation();
    const berkas = e.target.files[0], hasil = $('#k-hasil-pdf'); if (!berkas) return;
    hasil.innerHTML = '<p>Membaca PDF…</p>';
    try { pdf = await bacaPdfPesanan(berkas); } catch (x) { pdf = null; hasil.innerHTML = `<div class="notis merah">${esc(x.message || 'PDF gagal dibaca.')} Pesanan tetap bisa diisi sendiri di bawah.</div>`; return; }
    if (pdf.nomor) $('#k-nomor').value = pdf.nomor; if (pdf.tanggal) $('#k-tanggal').value = pdf.tanggal; if (pdf.batas) $('#k-batas').value = pdf.batas; if (pdf.ppn_persen) $('#k-ppn').value = pdf.ppn_persen;
    const cocok = cariPenyedia(pdf.penyedia.nama, penyedia);
    hasil.innerHTML = `<div class="notis ${pdf.catatan.length ? 'kuning' : 'hijau'}"><b>${pdf.catatan.length ? 'PDF terbaca sebagian.' : 'PDF terbaca.'}</b> ${esc(pdf.penyedia.nama)}, ${pdf.barang.length} barang${pdf.total ? `, total ${rp(pdf.total)}${pdf.ppn ? ` (termasuk PPN ${rp(pdf.ppn)})` : ''}` : ''}. ${pdf.catatan.length ? `Yang perlu diisi atau diperiksa sendiri: ${esc(pdf.catatan.join(', '))}.` : 'Periksa isinya, lalu simpan.'}${pdf.tambahan > 0 ? ` Ongkos kirim atau layanan tambahan ${rp(pdf.tambahan)} sudah dibagi ke harga barang.` : ''}</div>
      ${cocok.pasti || !pdf.penyedia.nama ? '' : `<div class="notis kuning"><b>${esc(pdf.penyedia.nama)}</b> belum ada di daftar penyedia SAPI.${cocok.mirip.length ? ` Yang namanya mirip: ${cocok.mirip.map(p => `<button type="button" class="kedua kecil-tombol" data-pakai="${p.id}">${esc(p.nama)}</button>`).join(' ')}. Tekan bila memang penyedia yang sama, atau simpan sebagai penyedia baru di bawah.` : ' Periksa datanya di bawah, lalu simpan.'}</div>`}<div id="k-lepas"></div>`;
    hasil.querySelectorAll('[data-pakai]').forEach(b => { b.onclick = () => { pakaiPenyedia(b.dataset.pakai); b.closest('.notis').remove(); }; });
    if (cocok.pasti) pakaiPenyedia(cocok.pasti.id); else { $('#k-penyedia').value = ''; if (pdf.penyedia.nama) $('#k-tambah').onclick(); }
    if (pdf.barang.length && pdf.barang.every(b => b.total > 0)) pasangBarang(padankanBarang(sisa, pdf.barang)); else hitung();
  };
  wadah.oninput = e => { if (e.target.id === 'k-mulai') mulaiSendiri = !!e.target.value;
    // Harga barang yang sama dari unit lain ikut terisi, supaya di surat tetap menjadi satu baris
    if (e.target.matches('.h')) { const trs = wadahBaris(), n = trs.indexOf(e.target.closest('tr')); trs.forEach((tr, x) => { if (x !== n && kunciKembar(sisa[x]) === kunciKembar(sisa[n])) { const h = $('.h', tr); h.value = e.target.value; delete h.dataset.tepat; } }); }
 if (!e.target.matches('.p')) hitung(); };
  wadah.onchange = e => {
    if (e.target.matches('.p')) return pasangBarang(wadahBaris().map(tr => +$('.p', tr).value));
    if (e.target.id === 'k-penyedia') periksaPenyedia();
    hitung();
  };
  hitung();
  tekan($('#k-kembali'), async () => {
    const a = $('#k-alasan-kembali').value.trim(); if (!a) return pesan('Tulis alasan pengembalian.', true);
    await rpc('kembalikan_ke_ppk', { p_paket: k.id, p_alasan: a }); setNotis('Paket dikembalikan ke PPK untuk ditetapkan lagi harganya.', 'kuning'); ulang();
  });
  tekan($('#k-simpan'), async () => {
    const y = pilihan(), d = { penyedia_id: y?.id, kirim_mulai: $('#k-mulai').value || null, batas_selesai: $('#k-batas').value || null, alamat_kirim: $('#k-alamat').value, tautan_berkas: '',
      ppn_persen: y?.pkp ? Number($('#k-ppn').value || 0) : 0, item: baris().filter(x => x.jumlah > 0) };
    if (!y) return pesan('Pilih penyedia.', true);
    if (!y.pemilik || !y.jabatan_pemilik || !y.alamat) { periksaPenyedia(); return pesan('Lengkapi dan simpan data penyedia dulu.', true); }
    if (luar) { d.nomor = $('#k-nomor').value.trim(); d.tanggal = $('#k-tanggal').value || null; if (!d.nomor || !d.tanggal) return pesan('Isi nomor dan tanggal pesanan INAPROC.', true); }
    if (!d.batas_selesai) return pesan('Isi tanggal paling lambat barang dikirim.', true);
    if (d.kirim_mulai && (d.kirim_mulai > d.batas_selesai || d.kirim_mulai < (d.tanggal || isoHariIni()))) return pesan('Tanggal awal pengiriman harus di antara tanggal pesanan dan tanggal akhirnya.', true);
    if (!d.item.length) return pesan('Isi jumlah barang yang dipesan.', true);
    if (!confirm(`${bentuk === 'surat_pesanan' ? 'Terbitkan Surat Pesanan' : 'Simpan ' + NAMA_BENTUK[bentuk]} kepada ${y.nama}, ${$('#k-total').firstChild.textContent.toLowerCase().replace('rp', 'Rp')}?${luar ? '' : ' Nomor dan tanggal hari ini langsung terpakai.'}`)) return;
    const baru = await rpc('buat_kontrak', { p_paket: k.id, p_data: d }), denganBa = perluBa(await rpc('dokumen_wajib', { p_kontrak: baru }));
    setNotis(`✓ ${esc(NAMA_BENTUK[bentuk])} untuk <b>${esc(y.nama)}</b> tersimpan. Berikutnya, Tim Pemeriksa memeriksa barang/jasanya saat diterima, lalu PPK menyetujui.${denganBa ? '' : ' Belanja ini tidak memerlukan berita acara.'}`); ulang();
  });
}

const satu = x => Array.isArray(x) ? x[0] : x;
// Pesanan lama hanya punya tanggal akhir
const rentangKirim = c => c.kirim_mulai && c.kirim_mulai !== c.batas_selesai ? `${tgl(c.kirim_mulai)} sampai ${tgl(c.batas_selesai)}` : `paling lambat ${tgl(c.batas_selesai)}`;
function sisaTerima(c) {
  const baik = {};
  c.pemeriksaan.filter(x => ['sesuai', 'diterima'].includes(x.status)).forEach(x => x.pemeriksaan_item.forEach(i => { baik[i.kontrak_item_id] = (baik[i.kontrak_item_id] || 0) + Number(i.jumlah_baik); }));
  return ki => Number(ki.jumlah) - (baik[ki.id] || 0);
}
// Barang bisa datang di hari berbeda; tiap kedatangan dicatat sendiri, lalu digabung setelah lengkap (masukan No. 94)
const urutDatang = c => c.kedatangan.slice().sort((a, b) => a.tanggal < b.tanggal ? -1 : a.tanggal > b.tanggal ? 1 : a.urut - b.urut);
const statusDatang = (c, d) => c.pemeriksaan.find(x => x.id === d.pemeriksaan_id)?.status;
const datangBaru = c => urutDatang(c).filter(d => !['sesuai', 'diterima'].includes(statusDatang(c, d)));
const bisaUbahDatang = (c, d) => c.status === 'berjalan' && !d.terkunci && [undefined, 'diisi', 'dikembalikan'].includes(statusDatang(c, d));
function sisaDatang(c) {
  const st = sisaTerima(c), baik = {}; datangBaru(c).forEach(d => d.kedatangan_item.forEach(i => { baik[i.kontrak_item_id] = (baik[i.kontrak_item_id] || 0) + Number(i.jumlah_baik); }));
  return ki => st(ki) - (baik[ki.id] || 0);
}
const isiDatang = (c, d) => d.kedatangan_item.map(i => `${esc(c.namaBarang[i.kontrak_item_id])} ${angka(i.jumlah_baik)} ${esc(c.satuanBarang[i.kontrak_item_id])} baik${Number(i.jumlah_tidak_baik) ? `, <b>${angka(i.jumlah_tidak_baik)} tidak baik</b> (${esc(i.catatan)})` : ''}`).join('; ');
const belumDatang = c => { const st = sisaDatang(c); return c.kontrak_item.filter(x => st(x) > 0).map(x => `${esc(c.namaBarang[x.id])} ${angka(st(x))} ${esc(c.satuanBarang[x.id])}`).join('; '); };
// Barang tidak baik yang belum diganti penyedia
const adaRusak = c => { const st = sisaDatang(c); return datangBaru(c).some(d => d.kedatangan_item.some(i => Number(i.jumlah_tidak_baik) > 0 && st(c.kontrak_item.find(x => x.id === i.kontrak_item_id)) > 0)); };
const urutPeriksa = c => c.pemeriksaan.slice().sort((a, b) => a.urut - b.urut);
// Petugas yang ditunjuk PPK; kosong berarti semua anggota Tim Pemeriksa (masukan No. 93)
const bertugas = c => punya('pemeriksa') && (!c.petugas_pemeriksa.length || c.petugas_pemeriksa.some(p => p.pegawai_id === S.saya.id));
const namaPetugas = c => c.petugas_pemeriksa.map(p => p.pegawai.nama).sort();
const sebutPemeriksa = c => c.petugas_pemeriksa.length ? `Tim Pemeriksa (${namaPetugas(c).join(', ')})` : 'Tim Pemeriksa';
const perluBa = w => ['ba', 'bast'].includes(w.serah_terima);
// Seluruh barang baik dan lengkap: semua dokumen bisa terbit sekaligus
function barangLengkap(c) {
  const akhir = urutPeriksa(c).pop(), st = sisaTerima(c); if (!akhir || !['diisi', 'sesuai'].includes(akhir.status) || akhir.pemeriksaan_item.some(i => Number(i.jumlah_tidak_baik) > 0)) return false;
  const baik = ki => akhir.status === 'diisi' ? Number(akhir.pemeriksaan_item.find(i => i.kontrak_item_id === ki.id)?.jumlah_baik || 0) : 0;
  return c.kontrak_item.every(ki => st(ki) - baik(ki) <= 0);
}
const suratPokok = (c, surat) => surat.filter(s => s.status === 'terbit' && !s.ttd_basah_pada && (['nota_dinas_pptk', 'surat_kpa_ppk', 'surat_ppk_pp'].includes(s.jenis) || (s.kontrak_id === c.id && ['surat_pesanan', 'spk', 'surat_perjanjian'].includes(s.jenis))));
const adaPb = c => c.surat.some(s => s.jenis === 'bast_pengurus_barang' && s.status === 'terbit');
// Dokumen yang masih akan terbit untuk pesanan ini
const akanTerbit = (c, w) => { const ada = j => c.surat.some(s => s.jenis === j && s.status === 'terbit'), akhir = urutPeriksa(c).pop();
  return [w.serah_terima === 'ba' && akhir?.status === 'diisi' && c.status === 'berjalan' && 'BAHP', c.status === 'berjalan' && c.bentuk !== 'inaproc' && 'BAST', !ada('bast_kpa') && 'BAST ke KPA', w.bapp && !ada('bapp') && 'BAPP', w.modal && !adaPb(c) && 'BAST ke Pengurus Barang'].filter(Boolean); };
// Sewa, langganan, pemeliharaan, dan sejenisnya tidak disebut "barang datang"
const untukJasa = k => /\b(jasa|sewa|langganan|pemeliharaan|perbaikan|kalibrasi|pelatihan)\b/i.test(k.mata_anggaran?.pekerjaan || '') || ['konsultan', 'konstruksi'].includes(k.jenis_belanja);
// Urutan pekerjaan sesudah pesanan: siapa, mengerjakan apa, dan kapan (masukan No. 85)
function alurPesanan(c, w, k, belum, siapaTtd) {
  const akhir = urutPeriksa(c).pop(), nilai = satu(c.penilaian_kinerja), jasa = untukJasa(k), usai = c.status !== 'berjalan', ba = perluBa(w), lengkap = barangLengkap(c);
  const target = belum.map(s => s.batas_ttd_basah).filter(Boolean).sort()[0], diperiksa = usai || lengkap, belumDok = c.surat.filter(s => s.status === 'terbit' && !s.ttd_basah_pada).length;
  const urut = [
    [siapaTtd || 'PPTK, KPA, PPK, dan PP', 'Menandatangani surat di kertas, lalu tanggalnya dicatat di SAPI', belum.length ? `${belum.length} surat${target ? `, target ${tgl(target)}` : ''}` : '', !belum.length, true],
    [c.penyedia.nama, jasa ? 'Menyediakan jasa sesuai pesanan' : 'Mengirim barang sesuai pesanan', rentangKirim(c), diperiksa || (akhir && ['diisi', 'sesuai'].includes(akhir.status)), true],
    [sebutPemeriksa(c), `Memeriksa ${jasa ? 'hasil pekerjaan' : 'barang'}, mengisi catatan penerimaan, dan mengunggah berkasnya`, datangBaru(c).length && !['diisi', 'sesuai'].includes(akhir?.status) ? 'sebagian sudah dicatat, sisanya menyusul' : 'saat diterima', diperiksa],
    ['PPK', ba ? `Menyetujui, sekaligus menerbitkan berita acara${c.bentuk === 'inaproc' ? ', mencatat BAST dari INAPROC,' : ''} dan menilai kinerja penyedia` : 'Menyetujui penerimaan dan menilai kinerja penyedia', 'setelah diperiksa', c.status === 'selesai' && !!nilai],
    ...(ba ? [['Pengadministrasi', 'Mencetak dokumen dan meminta tanda tangan', 'setelah dokumen terbit', c.status === 'selesai' && !belumDok]] : []),
    ['Pengadaan/PPTK', 'Menyerahkan berkas pembayaran untuk Verifikator dan Bendahara', 'setelah semuanya lengkap', false]];
  return `<div class="alur-pesanan"><p class="lk-cek">Urutannya sampai selesai:</p><ol>${urut.map(([siapa, apa, kapan, sudah, awal], n) => { const kini = !sudah && (awal || urut.slice(0, n).every(x => x[3]));
    return `<li class="${sudah ? 'sudah' : kini ? 'kini' : ''}"><b>${esc(siapa)}</b> <span>${esc(apa)}${kapan && !sudah ? `, ${esc(kapan)}` : ''}</span>${sudah ? ' <span class="label hijau">✓ selesai</span>' : kini ? ' <span class="label kuning">sekarang</span>' : ''}</li>`; }).join('')}</ol></div>`;
}
// Siapa mengerjakan apa sekarang, dipakai kartu "Langkah Anda sekarang"
function langkahKontrak(c, w, suratPaket, k, pemesan) {
  const akhir = urutPeriksa(c).pop(), nilai = satu(c.penilaian_kinerja), hasil = [], belum = suratPokok(c, suratPaket), jasa = untukJasa(k), benda = jasa ? 'jasa' : 'barang';
  const penanda = s => s.jenis === 'surat_pesanan' ? [pemesan] : (TTD_SIAPA[s.jenis] || []), siapaTtd = daftarKata([...new Set(belum.flatMap(penanda))].map(p => pelaku([p])));
  const milik = belum.filter(s => penanda(s).some(punya)), urus = punya('pengadministrasi'), sebut = d => daftarKata(d.map(s => `${NAMA_SURAT[s.jenis]} ${s.nomor}`));
  const ttd = { no: 6, peran: ['pengadministrasi'], giliran: urus || milik.length > 0, menunggu: `tanda tangan ${siapaTtd}`, tab: 'surat', judul: urus || !milik.length ? `Tanda tangani ${belum.length} surat` : `Tanda tangani ${sebut(milik)}`,
    info: `${esc(sebut(belum))} belum dicatat bertanda tangan. PPK baru bisa menyetujui penerimaan setelah itu.`,
    apa: urus ? `Mintakan tanda tangan ${esc(siapaTtd)} di kertas, lalu catat tanggalnya.` : 'Tanda tangani di kertas, lalu catat tanggalnya. Pengadministrasi juga bisa mencatatkannya. PPK baru bisa menyetujui penerimaan setelah surat ini bertanda tangan.', cek: urus ? belum.map(s => `${esc(NAMA_SURAT[s.jenis])} ${esc(s.nomor)} (${esc(daftarKata(penanda(s).map(p => pelaku([p]))))})`) : [] };
  const petugas = { giliran: bertugas(c), ...(c.petugas_pemeriksa.length ? { menunggu: sebutPemeriksa(c) } : {}) };
  const tunggu = { no: 6, giliran: bertugas(c), menunggu: `penyedia, ${c.penyedia.nama}`, atas: `Menunggu penyedia, lalu giliran Anda` }, batas = c.kirim_mulai && c.kirim_mulai !== c.batas_selesai ? `Dijadwalkan ${rentangKirim(c)}.` : `Paling lambat ${tgl(c.batas_selesai)}.`;
  // Pemeriksaan tidak menunggu tanda tangan; yang menunggu adalah persetujuan PPK
  if (c.status === 'berjalan' && belum.length) hasil.push(['diisi', 'sesuai'].includes(akhir?.status) ? { ...ttd, no: 7 } : ttd);
  if (c.status === 'berjalan') {
    if (['diisi', 'sesuai'].includes(akhir?.status)) {
      hasil.push(!perluBa(w) ? { no: 7, peran: ['ppk'], terhalang: !!w.belum, judul: 'Setujui penerimaan', apa: 'Tim Pemeriksa sudah mengisi catatan penerimaan. Setujui, atau kembalikan bila ada yang keliru.', cek: ['Nomor bukti, tanggal, dan jumlahnya sesuai.', 'Berkas yang diunggah terbaca.', 'Penilaian kinerja penyedia sudah tepat.'] }
        : barangLengkap(c) ? { no: 7, peran: ['ppk'], terhalang: !!w.belum, judul: 'Setujui dan terbitkan semua dokumen', apa: `Tim Pemeriksa menyatakan ${benda} lengkap dan baik. Satu tombol menerbitkan ` + daftarKata(akanTerbit(c, w)) + '.', cek: [`Hasil pemeriksaan sesuai dengan ${benda} yang diterima.`, ...(c.bentuk === 'inaproc' ? ['BAST dengan penyedia sudah dibuat di INAPROC, dan nomornya siap dicatat.'] : []), 'Penilaian kinerja penyedia sudah tepat.', ...(w.belum ? ['Tanggal tanda tangan surat di bawah sudah dicatat.'] : [])] }
        : { no: 7, peran: ['ppk'], terhalang: akhir.status === 'sesuai' && !!w.belum, judul: akhir.status === 'diisi' ? 'Putuskan hasil pemeriksaan' : `${c.bentuk === 'inaproc' ? 'Catat BAST INAPROC' : 'Terbitkan BAST'} untuk ${benda} yang sudah diterima`, apa: 'Penerimaannya belum lengkap atau ada yang tidak baik, jadi dokumennya terbit bertahap.', cek: akhir.status === 'diisi' ? [`Tekan Sesuai bila ${benda} yang sudah diterima memenuhi pesanan.`, 'Tekan Tidak sesuai bila penyedia perlu memperbaiki atau mengganti.'] : [] });
    } else if (akhir?.status === 'dikembalikan') hasil.push({ no: 6, peran: ['pemeriksa'], ...petugas, judul: 'Perbaiki catatan penerimaan', info: `Dikembalikan PPK: <b>${esc(akhir.alasan_kembali)}</b>`, apa: `PPK mengembalikan catatan penerimaan: <b>${esc(akhir.alasan_kembali)}</b>`, cek: [] });
    else if (datangBaru(c).length) hasil.push({ ...tunggu, peran: ['pemeriksa'], judul: jasa ? 'Catat hasil pekerjaan berikutnya' : 'Catat barang yang datang berikutnya', info: `Sebagian sudah diterima. Yang belum: ${belumDatang(c)}. Setelah lengkap, catatannya diteruskan ke PPK untuk disetujui sekali.`, apa: `Yang belum diterima: ${belumDatang(c)}. Catat saat ${benda}nya datang. Setelah lengkap, semua catatan digabung dan diteruskan ke PPK.`, cek: [] });
    else hasil.push({ ...tunggu, peran: ['pemeriksa'], judul: jasa ? (akhir ? 'Periksa lagi hasil pekerjaan' : 'Periksa hasil pekerjaan') : akhir ? 'Periksa kiriman berikutnya' : 'Periksa barang saat datang', info: `${batas} Setelah itu ${esc(sebutPemeriksa(c))} memeriksa dan mengisi catatan penerimaan, lalu PPK menyetujuinya.`, apa: `${batas} Setelah ${benda} diterima, isi catatan di bawah dan unggah berkasnya. PPK tinggal menyetujui.`, cek: jasa ? ['Hasil pekerjaan sesuai pesanan.', 'Jumlah dan spesifikasinya sesuai.'] : ['Jumlah barang sesuai pesanan.', 'Merek dan spesifikasi sesuai.', 'Barang tidak rusak.'] });
  }
  if (c.status === 'diterima') hasil.push({ no: 7, peran: ['ppk'], judul: 'Terbitkan ' + daftarKata(akanTerbit(c, w)), apa: 'Seluruhnya sudah diterima.' });
  if (c.status === 'selesai' && w.modal && !adaPb(c)) hasil.push({ no: 7, peran: ['pengurus_barang', 'pengadministrasi', 'ppk'], judul: 'Terbitkan BAST ke Pengurus Barang', apa: 'Diperlukan karena ada barang modal.' });
  if (c.status === 'selesai') {
    const tersisa = c.surat.filter(s => s.status === 'terbit' && !s.ttd_basah_pada).length;
    if (tersisa) hasil.push({ no: 8, peran: ['pengadministrasi', 'ppk'], cetak: c.id, judul: 'Cetak dan mintakan tanda tangan', apa: `Semua dokumen sudah terbit. ${tersisa} di antaranya belum dicatat bertanda tangan basah.`, cek: ['Cetak semua dokumen sekaligus.', 'Mintakan tanda tangan.', 'Catat tanggal tanda tangannya di tab Dokumen.'] });
    if (!nilai) hasil.push({ no: 7, peran: ['ppk'], judul: 'Nilai kinerja penyedia', apa: 'Tinggal penilaian ini yang belum ada.' });
  }
  const alur = hasil.length ? alurPesanan(c, w, k, c.status === 'berjalan' ? belum : [], siapaTtd) : '';
  return hasil.map(x => ({ ...x, alur }));
}
const daftarKata = d => d.length < 2 ? d.join('') : d.slice(0, -1).join(', ') + (d.length > 2 ? ', dan ' : ' dan ') + d[d.length - 1];
// Isian awal mengikuti generator BAST lama; PPK memeriksanya sebelum menerbitkan
const KINERJA_AWAL = { skor: [2, 3, 3, 3], keterangan: ['Barang yang dikirimkan sesuai dengan Surat Pesanan tetapi produk belum PDN/TKDN.', 'Biaya sesuai dengan Surat Pesanan', 'Waktu penyelesaian pekerjaan sesuai dengan Surat Pesanan', 'Komunikasi tentang pelaksanaan dan penyelesaian pekerjaan'] };
const isianKinerja = n => ASPEK_KINERJA.map(([a, b], i) => `<div class="grid"><label>${a} (${b}%)<select data-skor="${i}"><option value="">(pilih)</option>${[1, 2, 3].map(x => `<option value="${x}" ${n?.skor[i] === x ? 'selected' : ''}>${x} · ${KRITERIA_KINERJA[x]}</option>`).join('')}</select></label><label>Keterangan<input data-ket="${i}" value="${esc(n?.keterangan[i])}"></label></div>`).join('');
// Kedaluwarsa hanya untuk obat, BMHP, reagen, bahan gigi, dan makanan (masukan No. 71)
const berKedaluwarsa = i => ['farmasi', 'alkes', 'lab', 'dapur'].includes(i.formulir?.gudang) && !i.modal;
const bagianCetak = (c, w, suratPaket) => {
  const ba = c.surat.some(s => ['bahp', 'bast', 'bapp'].includes(s.jenis) && s.status === 'terbit');
  return kotak(`Cetak semua dokumen <span class="kecil">${esc(NAMA_BENTUK[c.bentuk])} ${esc(c.nomor)}</span>`, `<p>${ba ? 'Dari Nota Dinas sampai checklist pembayaran, sekali cetak.' : perluBa(w) ? 'BAHP, BAST, dan BAPP belum terbit karena barangnya belum selesai diperiksa. Surat yang sudah ada tetap bisa dicetak.' : 'Belanja ini tidak memerlukan BAHP, BAST, dan BAPP. Yang tercetak hanya surat, formulir evaluasi, dan checklist.'}</p>
    <a class="tombol besar" href="#/cetak/${c.id}">Cetak semua dokumen</a>`);
};
function kartuKontrak(c, item, w, suratPaket, pembuat) {
  const nm = id => item.find(i => i.id === id) || {};
  const NM = { berjalan: ['diisi', 'sesuai'].includes(urutPeriksa(c).pop()?.status) ? ['kuning', 'Sudah diperiksa'] : ['kuning', 'Menunggu penyedia'], diterima: ['hijau', 'Sudah diterima'], selesai: ['hijau', 'Selesai'] }[c.status];
  const surat = c.surat.slice().sort((a, b) => a.tanggal < b.tanggal ? -1 : a.tanggal > b.tanggal ? 1 : a.nomor.localeCompare(b.nomor, 'id', { numeric: true }));
  const berjalan = c.status === 'berjalan', perluBA = perluBa(w);
  const periksa = urutPeriksa(c), akhir = periksa[periksa.length - 1];
  const nilai = satu(c.penilaian_kinerja);
  const bolehBatal = s => s.status === 'terbit' && !s.ttd_basah_pada && (punya('ppk') || (s.jenis === 'surat_pesanan' && punya('pp')));
  const belumTtd = w.belum ? `<div class="notis kuning">Belum bisa diterbitkan. Surat berikut belum dicatat bertanda tangan basah: <b>${esc(w.belum)}</b>. ${bisaCatatTtd() ? '' : 'Mintakan tanda tangannya, lalu tim pengadaan atau penandatangannya mencatat tanggalnya di menu Tanda tangan basah.'}</div>${bisaCatatTtd() ? tabelTtd(suratPokok(c, suratPaket)) : ''}` : '';
  const langkah = [];
  // Terlambat dihitung dari hari tiap barang datang
  const datang = urutDatang(c), tiba = [...datang.map(d => ({ tanggal: d.tanggal, isi: d.kedatangan_item })), ...periksa.filter(x => !datang.some(d => d.pemeriksaan_id === x.id)).map(x => ({ tanggal: x.tanggal_periksa, isi: x.pemeriksaan_item }))].sort((a, b) => a.tanggal < b.tanggal ? -1 : 1);
  const telat = tiba.some(p => p.tanggal > c.batas_selesai), kinerjaAwal = telat ? { skor: [2, 3, null, 3], keterangan: KINERJA_AWAL.keterangan.map((x, i) => i === 2 ? '' : x) } : KINERJA_AWAL;
  const hasilAkhir = akhir ? `<p><b>Hasil pemeriksaan ${tgl(akhir.tanggal_periksa)}:</b> ${akhir.pemeriksaan_item.map(p => { const i = nm(c.kontrak_item.find(x => x.id === p.kontrak_item_id)?.item_id); return `${esc(i.nama)} ${angka(p.jumlah_baik)} ${esc(i.satuan)} baik${Number(p.jumlah_tidak_baik) ? `, <b>${angka(p.jumlah_tidak_baik)} tidak baik</b>` : ''}${p.catatan ? ` (${esc(p.catatan)})` : ''}`; }).join('; ')}</p>${datang.filter(d => d.pemeriksaan_id === akhir.id).length > 1 ? `<details class="lipat" open><summary>Diterima dalam ${datang.filter(d => d.pemeriksaan_id === akhir.id).length} kali kedatangan</summary><ul class="riwayat datang">${datang.filter(d => d.pemeriksaan_id === akhir.id).map(d => `<li><b>${tgl(d.tanggal)}</b> oleh ${esc(d.pemeriksa?.nama)}${d.bukti_nomor ? ` · bukti ${esc(d.bukti_nomor)}` : ''}<br>${isiDatang(c, d)}</li>`).join('')}</ul></details>` : ''}` : '';
  if (berjalan && ['diisi', 'sesuai'].includes(akhir?.status)) { if (!punya('ppk') && bisaCatatTtd()) langkah.push(belumTtd); }
  const baruDatang = datangBaru(c), kembali = akhir?.status === 'dikembalikan', stDatang = sisaDatang(c), buatDicatat = c.kontrak_item.filter(x => stDatang(x) > 0);
  const daftarDatang = (daftar, aksi) => `<ul class="riwayat datang">${daftar.map(d => `<li><b>${tgl(d.tanggal)}</b> oleh ${esc(d.pemeriksa?.nama)}${d.bukti_nomor ? ` · bukti ${esc(d.bukti_nomor)}` : ''}<br>${isiDatang(c, d)}${d.catatan ? `<br><span class="kecil">Catatan: ${esc(d.catatan)}</span>` : ''}${aksi ? aksi(d) : ''}</li>`).join('')}</ul>`;
  if (berjalan && akhir?.status !== 'sesuai') {
    const formPeriksa = d => {
      const sisa = x => stDatang(x) + Number(d?.kedatangan_item.find(z => z.kontrak_item_id === x.id)?.jumlah_baik || 0), dicek = c.kontrak_item.filter(x => sisa(x) > 0), adaKd = dicek.some(x => berKedaluwarsa(nm(x.item_id)));
      return `<div data-form-periksa="${d?.id || ''}"><div class="grid"><label>Tanggal diterima dan diperiksa<input data-e="pr-tanggal" type="date" min="${c.tanggal}" max="${isoHariIni()}" value="${d?.tanggal || isoHariIni()}"></label>
      <label>Nomor surat jalan, nota, atau bukti pembelian ${perluBA ? '<span class="kecil">(bila ada)</span>' : '<span class="wajib">*</span>'}<input data-e="pr-bukti" maxlength="100" value="${esc(d?.bukti_nomor)}"></label></div>
      <table class="tabel-kartu"><thead><tr><th>Barang</th><th class="angka">Belum diterima</th><th>Baik</th><th>Tidak baik</th>${adaKd ? '<th>Kedaluwarsa terdekat</th>' : ''}${d ? '' : '<th>Foto</th>'}<th>Catatan</th></tr></thead><tbody>${dicek.map(x => {
        const i = nm(x.item_id), lama = d?.kedatangan_item.find(z => z.kontrak_item_id === x.id);
        return `<tr data-ki="${x.id}"><td data-label="Barang">${esc(i.nama)}<br><span class="kecil">${esc(i.spesifikasi)}${i.formulir?.unit ? ' · ' + esc(i.formulir.unit.nama) : ''}</span></td><td class="angka" data-label="Belum diterima">${angka(sisa(x))} ${esc(i.satuan)}</td>
          <td data-label="Baik"><input class="b" type="number" step="any" min="0" max="${sisa(x)}" value="${d ? Number(lama?.jumlah_baik || 0) : sisa(x)}" aria-label="Jumlah baik ${esc(i.nama)}"></td><td data-label="Tidak baik"><input class="tb" type="number" step="any" min="0" value="${Number(lama?.jumlah_tidak_baik || 0)}" aria-label="Jumlah tidak baik ${esc(i.nama)}"></td>
          ${adaKd ? `<td data-label="Kedaluwarsa terdekat">${berKedaluwarsa(i) ? `<input class="kd" type="date" value="${lama?.kedaluwarsa || ''}" aria-label="Kedaluwarsa ${esc(i.nama)}">` : '-'}</td>` : ''}${d ? '' : `<td data-label="Foto"><div class="foto-barang" data-foto="${x.id}"></div></td>`}<td data-label="Catatan"><input class="ct" value="${esc(lama?.catatan)}" aria-label="Catatan ${esc(i.nama)}"></td></tr>`; }).join('')}</tbody></table>
      ${d ? '' : `<p class="kecil">Barang yang belum datang diisi 0, lalu dicatat lagi pada hari datangnya. Foto langsung tersimpan begitu dipilih.</p><details class="jelas"><summary>Penjelasan</summary><div>Selama barangnya belum lengkap, catatan ini disimpan dulu. Setelah lengkap, semua catatan digabung dan diteruskan ke PPK untuk disetujui sekali.${adaKd ? ' Bila satu barang punya beberapa tanggal kedaluwarsa, isi yang paling dekat.' : ''}</div></details>`}
      <label>Catatan umum<input data-e="pr-catatan" value="${esc(d?.catatan)}"></label><button class="${d && !kembali ? '' : 'besar'}" data-e="pr">${kembali ? 'Simpan dan kirim lagi ke PPK' : d ? 'Simpan perubahan' : 'Simpan catatan pemeriksaan'}</button></div>`; };
    if (punya('pemeriksa') && !bertugas(c)) langkah.push(`<p>PPK menugaskan <b>${esc(daftarKata(namaPetugas(c)))}</b> untuk memeriksa pesanan ini.</p>`);
    if (bertugas(c)) {
      const terbuka = baruDatang.filter(d => bisaUbahDatang(c, d)), milik = d => d.pemeriksa_id === S.saya.id;
      langkah.push(`${kembali ? `<div class="notis merah"><b>Dikembalikan PPK:</b> ${esc(akhir.alasan_kembali)}</div>` : akhir?.status === 'diisi' ? '<p class="tanda-simpan">✓ Catatan penerimaan sudah lengkap <span class="kecil">menunggu persetujuan PPK</span></p>' : ''}
        ${baruDatang.length ? `<h4>Yang sudah dicatat</h4>${daftarDatang(baruDatang, d => !terbuka.includes(d) ? '' : `<div class="baris-tombol">${milik(d) ? '' : `<span class="kecil">Yang bisa mengubahnya ${esc(d.pemeriksa?.nama)}.</span>`}<button type="button" class="tautan teks-merah" data-hapus-datang="${d.id}" data-tanggal="${tgl(d.tanggal)}">Hapus catatan ini</button></div>${milik(d) ? `<details class="lipat" ${kembali && terbuka.length === 1 ? 'open' : ''}><summary>Ubah</summary>${formPeriksa(d)}</details>` : ''}`)}` : ''}
        ${buatDicatat.length ? `<h4>${baruDatang.length ? 'Barang yang datang berikutnya' : 'Pemeriksaan dan penerimaan' + (periksa.length ? ' berikutnya' : '')} <span class="untuk">Tim Pemeriksa</span></h4>${formPeriksa(null)}` : ''}`);
    }
    // PPK tidak harus menunggu sisanya
    if (punya('ppk') && baruDatang.some(d => !d.pemeriksaan_id && !d.terkunci) && !['diisi', 'dikembalikan'].includes(akhir?.status)) langkah.push(`<h4>Sebagian sudah diterima</h4>${daftarDatang(baruDatang)}<p>Belum diterima: ${belumDatang(c)}.</p>
      <details class="lipat" ${adaRusak(c) ? 'open' : ''}><summary>${adaRusak(c) ? 'Ada barang yang tidak baik' : 'Tidak ingin menunggu sisanya?'}</summary><p class="kecil">${adaRusak(c) ? 'Anda bisa menunggu penyedia menggantinya, atau memutuskan sekarang supaya ada berita acara "tidak sesuai" dengan batas perbaikan.' : `Biasanya cukup ditunggu, supaya berita acaranya satu. Bila perlu, yang sudah diterima bisa diproses sekarang dengan berita acara sendiri.`}</p><button class="kedua" data-e="sebagian">Proses yang sudah diterima</button></details>`);
  }
  if (berjalan && punya('ppk')) langkah.push(`<details class="lipat petugas"><summary><b>Tim Pemeriksa yang bertugas</b>: ${c.petugas_pemeriksa.length ? esc(namaPetugas(c).join(', ')) : 'semua anggota'}</summary>
    <p class="kecil">Centang yang bertugas, boleh lebih dari satu. Bila tidak ada yang dicentang, semua anggota bisa memeriksa. Bisa diganti kapan saja selama pesanan berjalan.</p>
    ${c.tim.map(p => `<label class="centang"><input type="checkbox" data-petugas="${p.id}" ${c.petugas_pemeriksa.some(x => x.pegawai_id === p.id) ? 'checked' : ''}> ${esc(p.nama)}</label>`).join('') || '<p>Belum ada pegawai berperan Tim Pemeriksa. Admin menambahkannya di menu Pegawai & peran.</p>'}
    ${c.tim.length ? '<button class="kedua" data-e="tunjuk">Simpan petugas</button>' : ''}</details>`);
  const lengkap = berjalan && perluBA && barangLengkap(c), luar = c.bentuk === 'inaproc';
  // BAST pesanan INAPROC dibuat di INAPROC; SAPI hanya mencatatnya (masukan No. 88)
  const isianBast = luar && berjalan && akhir ? `<h4>BAST dari INAPROC</h4><p class="kecil">Buat BAST-nya di INAPROC, lalu catat nomor dan tanggalnya di sini. Unggah juga tangkapan layar BAST dan penilaian kinerjanya di bagian Berkas.</p>
    <div class="grid"><label>Nomor BAST <span class="wajib">*</span><input data-e="bl-nomor" maxlength="100"></label><label>Tanggal BAST <span class="wajib">*</span><input data-e="bl-tanggal" type="date" min="${akhir.tanggal_periksa}" max="${isoHariIni()}"></label></div>` : '';
  if (punya('ppk') && (lengkap || c.status === 'diterima')) langkah.push(`${belumTtd}
    ${hasilAkhir}${nilai ? '' : `<h4>Penilaian kinerja penyedia</h4><p class="kecil">Isian awalnya sama dengan generator BAST lama. Periksa dan ubah bila perlu, karena ikut tercetak di formulir evaluasi.${telat ? ' <b>Barang diterima setelah batas pesanan, jadi skor waktu perlu Anda pilih sendiri.</b>' : ''}</p>${isianKinerja(kinerjaAwal)}`}${isianBast}
    <button class="besar" data-e="sepaket" data-nilai="${nilai ? '' : 'ya'}" ${berjalan && w.belum ? 'disabled' : ''}>${lengkap ? 'Setujui dan terbitkan semua dokumen' : 'Terbitkan ' + daftarKata(akanTerbit(c, w))}</button>
    <p class="kecil">Terbit dengan nomor dan tanggal hari ini: ${daftarKata(akanTerbit(c, w))}${nilai ? '' : ', beserta formulir evaluasi kinerja'}. Pengadministrasi diberi tahu untuk mencetaknya.</p>`);
  const kembaliPeriksa = '<details class="lipat"><summary class="kecil">Catatannya keliru? Kembalikan ke Tim Pemeriksa</summary><label>Alasan <span class="wajib">*</span><input data-e="alasan-periksa" maxlength="500" placeholder="mis. nomor nota tidak sama dengan berkasnya"></label><button class="kedua" data-e="kembali-periksa">Kembalikan ke Tim Pemeriksa</button></details>';
  if (punya('ppk') && !perluBA && berjalan && akhir?.status === 'diisi') {
    const buruk = akhir.pemeriksaan_item.some(i => Number(i.jumlah_tidak_baik) > 0), habis = barangLengkap(c);
    langkah.push(`${belumTtd}<h4>Penerimaan ke-${akhir.urut}</h4>${hasilAkhir}<p><b>Nomor bukti:</b> ${esc(akhir.bukti_nomor)}. Berkasnya ada di bagian Berkas di bawah.</p>
      ${buruk ? '' : `${nilai || !habis ? '' : `<h4>Penilaian kinerja penyedia</h4><p class="kecil">Sudah terisi seperti generator BAST lama. Ubah bila perlu.${telat ? ' <b>Penerimaannya melewati batas pesanan, jadi skor waktu perlu Anda pilih sendiri.</b>' : ''}</p>${isianKinerja(kinerjaAwal)}`}
      <button class="besar" data-e="setuju-terima" data-nilai="${nilai || !habis ? '' : 'ya'}" ${w.belum ? 'disabled' : ''}>Setujui penerimaan</button>${habis ? '' : '<p class="kecil">Kirimannya belum lengkap. Sisanya diperiksa saat kiriman berikutnya.</p>'}`}
      ${kembaliPeriksa}<details class="lipat" ${buruk ? 'open' : ''}><summary class="kecil">Barang/jasanya tidak sesuai? Minta penyedia memperbaiki</summary><div class="baris-tombol"><label>Batas perbaikan oleh penyedia<input type="date" data-e="batas-perbaikan" min="${isoHariIni()}"></label><button class="bahaya" data-e="tidak">Tidak sesuai</button></div></details>`);
  }
  if (punya('ppk') && perluBA && akhir?.status === 'diisi') {
    const tidak = `<div class="baris-tombol"><label>Batas perbaikan oleh penyedia<input type="date" data-e="batas-perbaikan" min="${isoHariIni()}"></label><button class="bahaya" data-e="tidak">Tidak sesuai</button></div>`;
    langkah.push(lengkap ? `<details class="lipat"><summary class="kecil">Tidak setuju dengan hasil pemeriksaan?</summary>${tidak}</details>${kembaliPeriksa}`
      : `<h4>Putusan hasil pemeriksaan ke-${akhir.urut}</h4>${hasilAkhir}<p class="kecil">${w.serah_terima === 'ba' ? 'BAHP terbit dengan nomor dan tanggal hari ini.' : 'Belanja ini tidak memerlukan BAHP. Hasil cukup dicatat.'}</p>${akhir.pemeriksaan_item.some(i => Number(i.jumlah_tidak_baik) > 0) ? '' : '<button class="besar" data-e="sesuai">Sesuai</button>'}${tidak}${kembaliPeriksa}`);
  }
  if (punya('ppk') && akhir?.status === 'sesuai' && !lengkap) langkah.push(`${belumTtd}${isianBast}<button class="besar" data-e="bast" ${w.belum ? 'disabled' : ''}>${luar ? 'Catat BAST INAPROC' : 'Terbitkan BAST'}</button><p class="kecil">Untuk barang yang sudah diterima. Sisanya menyusul setelah kiriman berikutnya diperiksa.</p>`);
  if (c.status === 'selesai') langkah.push(`<p><a class="tombol besar" href="#/cetak/${c.id}">Cetak semua dokumen</a></p>`);
  if (c.status === 'selesai' && perluBA && punya('ppk') && !surat.some(s => s.jenis === 'bast_kpa' && s.status === 'terbit')) langkah.push('<details class="lipat"><summary class="kecil">BAST PPK ke KPA belum ada</summary><p class="kecil">Pesanan ini selesai sebelum SAPI membuat BAST ke KPA. Terbitkan bila diperlukan untuk berkas pembayaran.</p><button class="kedua" data-e="kpa">Terbitkan BAST ke KPA</button></details>');
  if (c.status === 'selesai' && w.modal && !adaPb(c) && ['pengurus_barang', 'pengadministrasi', 'ppk', 'kapus'].some(punya))
    langkah.push('<h4>BAST KPA ke Pengurus Barang</h4><p class="kecil">Diperlukan karena ada barang modal.</p><button data-e="pb">Terbitkan BAST ke Pengurus Barang</button>');
  if (c.status === 'selesai' && punya('ppk')) langkah.push(`<details class="lipat" ${nilai ? '' : 'open'}><summary><b>Penilaian kinerja penyedia</b>${nilai ? ` · ${angka(nilai.nilai)} (${predikatKinerja(nilai.nilai)})` : ''}</summary>
    ${isianKinerja(nilai || kinerjaAwal)}<button data-e="nilai">Simpan penilaian</button> ${nilai ? `<a class="tombol kedua" href="#/nilai/${c.id}">Cetak formulir evaluasi</a>` : ''}</details>`);
  if (perluBA && !c.permohonan_nomor && ['pengadministrasi', 'ppk', 'pp'].some(punya)) langkah.push(`<details class="lipat"><summary class="kecil">Surat permohonan serah terima dari penyedia <span class="kecil">(boleh menyusul)</span></summary>
    <p class="kecil">Catat nomor suratnya setelah penyedia mengirimkannya. <a href="#/contoh/${c.id}">Cetak contoh surat untuk penyedia</a></p>
    <div class="grid"><label>Nomor surat<input data-e="pm-nomor"></label><label>Tanggal surat<input data-e="pm-tanggal" type="date" min="${c.tanggal}" max="${isoHariIni()}" value="${isoHariIni()}"></label></div><button class="kedua" data-e="pm">Catat permohonan</button></details>`);
  const terlambat = tiba.map(x => {
    const hari = Math.round((new Date(x.tanggal) - new Date(c.batas_selesai)) / 864e5), nil = x.isi.reduce((t, i) => t + Number(i.jumlah_baik) * Number(c.kontrak_item.find(z => z.id === i.kontrak_item_id)?.harga_satuan || 0), 0);
    return hari <= 0 || !nil ? '' : `<div class="notis kuning">Yang diterima ${tgl(x.tanggal)} terlambat ${hari} hari dari batas pesanan. Perkiraan denda 1/1000 per hari dari nilai sebelum PPN: <b>${rp(Math.round(dppDari(nil, c.ppn_persen) * hari / 1000))}</b>. PPK yang menetapkan.</div>`; }).join('');
  const STATUS_PR = { diisi: ['kuning', 'menunggu PPK'], dikembalikan: ['merah', 'dikembalikan PPK'], sesuai: ['hijau', 'sesuai'], tidak_sesuai: ['merah', 'tidak sesuai'], diterima: ['hijau', 'diterima'] };
  const bisaBetul = punya('ppk') && (c.terima_tanggal || (!perluBA && akhir?.status === 'diterima') || (akhir && ((akhir.status === 'diterima' && c.bentuk === 'inaproc' && !surat.some(s => s.pemeriksaan_id === akhir.id && s.jenis === 'bast' && s.status === 'terbit')) || ['sesuai', 'tidak_sesuai'].includes(akhir.status)) && !surat.some(s => s.pemeriksaan_id === akhir.id && s.jenis === 'bahp' && s.status === 'terbit' && akhir.status !== 'diterima')))
    && !surat.some(s => ['bapp', 'bast_kpa', 'bast_pengurus_barang'].includes(s.jenis) && s.status === 'terbit');
  return `<div data-kontrak="${c.id}">${kotak(`${esc(NAMA_BENTUK[c.bentuk])} ${esc(c.nomor)} <span class="label ${NM[0]}">${NM[1]}</span>`, `${langkah.length ? `<div class="kerja">${langkah.join('')}</div>` : ''}
    <dl class="data"><div><dt>Penyedia</dt><dd>${esc(c.penyedia.nama)}</dd></div><div><dt>Nilai (termasuk pajak)</dt><dd>${rp(c.nilai_total)}${Number(c.nilai_ppn) ? `<br><span class="kecil">termasuk PPN ${rp(c.nilai_ppn)}</span>` : ''}</dd></div>
    <div><dt>Tanggal pesanan</dt><dd>${tgl(c.tanggal)}</dd></div><div><dt>${c.kirim_mulai && c.kirim_mulai !== c.batas_selesai ? 'Dikirim antara' : 'Batas pesanan'}</dt><dd>${c.kirim_mulai && c.kirim_mulai !== c.batas_selesai ? rentangKirim(c) : tgl(c.batas_selesai)}</dd></div><div><dt>Dokumen yang diperlukan</dt><dd>${esc(NAMA_SERAH[w.serah_terima])}${perluBA ? `${luar ? ' (BAST dari INAPROC)' : ''}, BAST ke KPA` : ''}${w.bapp ? ', BAPP' : ''}${w.modal ? ', BAST ke Pengurus Barang' : ''}</dd></div>
    ${c.permohonan_nomor ? `<div><dt>Permohonan penyedia</dt><dd>${esc(c.permohonan_nomor)}, ${tgl(c.permohonan_tanggal)}</dd></div>` : ''}${c.terima_nomor ? `<div><dt>Surat jalan/bukti</dt><dd>${esc(c.terima_nomor)}, ${tgl(c.terima_tanggal)} ${buka(c.terima_tautan)}</dd></div>` : ''}${buka(c.tautan_berkas) ? `<div><dt>Berkas</dt><dd>${buka(c.tautan_berkas)}</dd></div>` : ''}</dl>
    <details class="lipat"><summary class="kecil">Rincian ${c.kontrak_item.length} barang</summary><div class="tabel-gulir"><table><tr><th>Barang</th><th class="angka">Jumlah</th><th class="angka">Harga akhir</th><th class="angka">Total</th></tr>${c.kontrak_item.map(x => { const i = nm(x.item_id); return `<tr><td>${esc(i.nama)}</td><td class="angka">${angka(x.jumlah)} ${esc(i.satuan)}</td><td class="angka">${rp(x.harga_satuan)}</td><td class="angka">${rp(x.jumlah * x.harga_satuan)}</td></tr>`; }).join('')}</table></div></details>
    ${periksa.length ? `<ul class="riwayat">${periksa.map(x => `<li><b>Pemeriksaan ke-${x.urut}</b>, ${tgl(x.tanggal_periksa)} oleh ${esc(x.pemeriksa?.nama)} <span class="label ${STATUS_PR[x.status][0]}">${STATUS_PR[x.status][1]}</span>${x.bast_nomor ? ` · ${perluBA ? 'BAST' : 'bukti'} ${esc(x.bast_nomor)} ${buka(x.bast_tautan)}` : ''}${x.batas_perbaikan ? ` · perbaikan paling lambat ${tgl(x.batas_perbaikan)}` : ''}
      <br><span class="kecil">${x.pemeriksaan_item.map(i => `${esc(nm(c.kontrak_item.find(z => z.id === i.kontrak_item_id)?.item_id).nama)}: baik ${angka(i.jumlah_baik)}${Number(i.jumlah_tidak_baik) ? `, tidak baik ${angka(i.jumlah_tidak_baik)} (${esc(i.catatan)})` : ''}`).join('; ')}</span></li>`).join('')}</ul>` : ''}
    ${datang.length > 1 || datang.some(d => !d.pemeriksaan_id) ? (h => berjalan && akhir?.status !== 'sesuai' && (bertugas(c) || punya('ppk')) ? '' : h)(`<details class="lipat" ${berjalan ? 'open' : ''}><summary class="kecil">Tanggal kedatangan barang (${datang.length})</summary>${daftarDatang(datang)}</details>`) : ''}
    ${terlambat}
    ${bagianBerkas(c)}
    ${surat.length ? `<details class="lipat"><summary class="kecil">Dokumen pesanan ini (${surat.filter(s => s.status === 'terbit').length})</summary><div class="tabel-gulir"><table><tr><th>Dokumen</th><th>Nomor</th><th></th></tr>${surat.map(s => `<tr><td>${esc(NAMA_SURAT[s.jenis])}</td><td>${esc(s.nomor)}${s.status === 'batal' ? ` <span class="label merah">batal</span><br><span class="kecil">${esc(s.alasan_batal)}</span>` : ''}</td>
      <td>${s.sumber === 'luar' ? '' : `<a class="tombol kecil-tombol" href="#/s/${s.id}">Lihat & cetak</a>`}${bolehBatal(s) ? ` <button class="kedua-bahaya kecil-tombol" data-batal-dok="${s.id}" data-nomor="${esc(s.nomor)}">Batalkan</button>` : ''}</td></tr>`).join('')}</table></div></details>` : ''}
    <div class="baris-tombol">${c.bentuk === 'inaproc' && berjalan && !periksa.some(x => x.status !== 'diisi') && (punya('ppk') || punya(pembuat)) ? '<button class="kedua-bahaya kecil-tombol" data-e="batal-kontrak">Batalkan pesanan ini</button>' : ''}
    ${bisaBetul ? '<button class="kedua kecil-tombol" data-e="betul">Betulkan catatan terakhir</button>' : ''}</div>`)}</div>`;
}

function pasangKontrak(c, item, w, ulang) {
  const kartu = $(`[data-kontrak="${c.id}"]`), e = n => $(`[data-e="${n}"]`, kartu), v = n => e(n)?.value || null;
  const jalan = (n, fn, arg, notis, tanya) => tekan(e(n), async () => {
    if (tanya && !confirm(tanya)) return;
    await rpc(fn, typeof arg === 'function' ? arg() : arg); setNotis(notis); ulang();
  });
  const alasanLalu = (el, tanya, fn, arg, notis) => tekan(el, async () => {
    const a = prompt(tanya); if (a === null) return; if (!a.trim()) return pesan('Alasan wajib diisi.', true);
    await rpc(fn, { ...arg, p_alasan: a }); setNotis(notis, 'kuning'); ulang();
  });
  const akhir = c.pemeriksaan.slice().sort((a, b) => b.urut - a.urut)[0];
  jalan('pm', 'catat_permohonan', () => ({ p_kontrak: c.id, p_nomor: v('pm-nomor'), p_tanggal: v('pm-tanggal') }), 'Surat permohonan tercatat.');
  kartu.querySelectorAll('[data-form-periksa]').forEach(f => { const nilai = n => $(`[data-e="${n}"]`, f).value || null; tekan($('[data-e="pr"]', f), async () => {
    const jadi = await rpc('isi_pemeriksaan', { p_kontrak: c.id, p_data: { kedatangan_id: f.dataset.formPeriksa || null, tanggal_periksa: nilai('pr-tanggal'), bukti_nomor: nilai('pr-bukti'), catatan: nilai('pr-catatan'),
      item: [...f.querySelectorAll('[data-ki]')].map(tr => ({ kontrak_item_id: tr.dataset.ki, jumlah_baik: Number($('.b', tr).value), jumlah_tidak_baik: Number($('.tb', tr).value), kedaluwarsa: $('.kd', tr)?.value || '', catatan: $('.ct', tr).value })) } });
    setNotis(jadi ? '✓ Catatan penerimaan tersimpan. Sekarang giliran PPK menyetujuinya.' : '✓ Catatan tersimpan. Barang yang belum diterima dicatat pada hari datangnya. Setelah lengkap, PPK diminta menyetujui.'); ulang(); }); });
  kartu.querySelectorAll('[data-hapus-datang]').forEach(b => tekan(b, async () => {
    if (!confirm(`Hapus catatan kedatangan ${b.dataset.tanggal}? Fotonya tidak ikut terhapus.`)) return;
    await rpc('hapus_kedatangan', { p_kedatangan: b.dataset.hapusDatang }); setNotis('Catatan kedatangan dihapus.', 'kuning'); ulang(); }));
  jalan('sebagian', 'ajukan_sebagian', { p_kontrak: c.id }, 'Barang yang sudah diterima diproses sekarang. Putuskan hasil pemeriksaannya di bawah.', 'Proses barang yang sudah diterima tanpa menunggu sisanya?');
  jalan('sesuai', 'putuskan_pemeriksaan', { p_pemeriksaan: akhir?.id, p_sesuai: true }, w.serah_terima === 'ba' ? 'BAHP terbit.' : 'Hasil pemeriksaan ditetapkan sesuai.', 'Tetapkan hasil pemeriksaan SESUAI?');
  jalan('tidak', 'putuskan_pemeriksaan', () => ({ p_pemeriksaan: akhir?.id, p_sesuai: false, p_batas_perbaikan: v('batas-perbaikan') }), 'Hasil ditetapkan tidak sesuai. Tim Pemeriksa memeriksa lagi setelah penyedia memperbaiki.', 'Tetapkan hasil pemeriksaan TIDAK SESUAI?');
  const bacaBast = () => c.bentuk !== 'inaproc' || c.status !== 'berjalan' ? { ada: true, isi: null } : { ada: !!(v('bl-nomor') || '').trim() && !!v('bl-tanggal'), isi: { nomor: (v('bl-nomor') || '').trim(), tanggal: v('bl-tanggal') } };
  tekan(e('bast'), async () => {
    const b = bacaBast(); if (!b.ada) return pesan('Isi nomor dan tanggal BAST dari INAPROC.', true);
    if (!confirm(b.isi ? `Catat BAST INAPROC nomor ${b.isi.nomor}?` : 'Terbitkan BAST dengan nomor dan tanggal hari ini?')) return;
    await rpc('terbitkan_bast', { p_pemeriksaan: akhir.id, p_luar: b.isi }); setNotis(b.isi ? 'BAST INAPROC tercatat.' : 'BAST terbit.'); ulang();
  });
  jalan('kpa', 'terbitkan_bast_kpa', { p_kontrak: c.id }, 'BAST PPK ke KPA terbit.', 'Terbitkan BAST PPK ke KPA dengan nomor dan tanggal hari ini?');
  pasangBerkas(c);
  jalan('tunjuk', 'tunjuk_pemeriksa', () => ({ p_kontrak: c.id, p_pegawai: [...kartu.querySelectorAll('[data-petugas]:checked')].map(x => x.dataset.petugas) }), '✓ Petugas pemeriksa tersimpan.');
  tekan(e('kembali-periksa'), async () => {
    const a = (v('alasan-periksa') || '').trim(); if (!a) return pesan('Tulis alasan pengembalian.', true);
    await rpc('kembalikan_pemeriksaan', { p_pemeriksaan: akhir.id, p_alasan: a }); setNotis('Catatan penerimaan dikembalikan ke Tim Pemeriksa.', 'kuning'); ulang();
  });
  const bacaKinerja = () => { const skor = [0, 1, 2, 3].map(n => Number($(`[data-skor="${n}"]`, kartu).value)); return skor.some(x => !x) ? null : { skor, ket: [0, 1, 2, 3].map(x => $(`[data-ket="${x}"]`, kartu).value) }; };
  tekan(e('setuju-terima'), async () => {
    const n = e('setuju-terima').dataset.nilai ? bacaKinerja() : { skor: null, ket: null }; if (!n) return pesan('Pilih skor keempat aspek penilaian.', true);
    if (!confirm(`Setujui penerimaan dengan bukti nomor ${akhir.bukti_nomor}?`)) return;
    const selesai = await rpc('setujui_penerimaan', { p_pemeriksaan: akhir.id, p_skor: n.skor, p_keterangan: n.ket });
    setNotis(selesai ? '✓ Penerimaan disetujui.' : '✓ Penerimaan disetujui. Sisanya menunggu kiriman berikutnya.'); ulang();
  });
  tekan(e('sepaket'), async () => {
    const n = e('sepaket').dataset.nilai ? bacaKinerja() : { skor: null, ket: null }; if (!n) return pesan('Pilih skor keempat aspek penilaian.', true);
    const b = bacaBast(); if (!b.ada) return pesan('Isi nomor dan tanggal BAST dari INAPROC.', true);
    if (!confirm('Terbitkan dokumen dengan nomor dan tanggal hari ini?')) return;
    const d = await rpc('terbitkan_sepaket', { p_kontrak: c.id, p_skor: n.skor, p_keterangan: n.ket, p_bast: b.isi });
    setNotis(`✓ ${d.length} dokumen terbit: ${d.map(x => `${esc(NAMA_SURAT[x.jenis])} ${esc(x.nomor)}`).join(', ')}. <a href="#/cetak/${c.id}">Cetak semua dokumen</a>`); ulang();
  });
  jalan('pb', 'terbitkan_bast_pengurus', { p_kontrak: c.id }, 'BAST KPA ke Pengurus Barang terbit.', 'Terbitkan BAST ke Pengurus Barang dengan nomor dan tanggal hari ini?');
  tekan(e('nilai'), async () => {
    const isian = bacaKinerja(); if (!isian) return pesan('Pilih skor keempat aspek.', true);
    const n = await rpc('isi_penilaian_kinerja', { p_kontrak: c.id, p_skor: isian.skor, p_keterangan: isian.ket });
    setNotis(`Penilaian tersimpan: <b>${angka(n)} (${predikatKinerja(n)})</b>.`); ulang();
  });
  alasanLalu(e('batal-kontrak'), `Alasan membatalkan pesanan ${c.nomor}?`, 'batalkan_kontrak', { p_kontrak: c.id }, 'Pesanan dibatalkan.');
  alasanLalu(e('betul'), 'Catatan serah terima terakhir akan dibuka lagi. Apa yang perlu dibetulkan?', 'batalkan_catatan_terima', { p_kontrak: c.id }, 'Catatan terakhir dibuka lagi. Silakan isi ulang.');
  kartu.querySelectorAll('[data-batal-dok]').forEach(b => alasanLalu(b, `Alasan membatalkan ${b.dataset.nomor}? Nomornya tidak dipakai lagi.`, 'batalkan_dokumen', { p_surat: b.dataset.batalDok }, `Dokumen ${esc(b.dataset.nomor)} dibatalkan.`));
}

// ---------- gabungan pada halaman paket ----------
async function gambarGabungan(k, ulang) {
  const wadah = $('#gabungan');
  if (k.status === 'digabung') { wadah.innerHTML = `<div class="notis kuning">Paket ini digabung dengan permintaan unit lain. Kelanjutannya ada di <a href="#/p/${k.gabungan_ke}">paket gabungan</a>.</div>`; return; }
  if (!k.gabungan) return;
  const asal = k.asal.filter(a => a.gabungan_ke === k.id);
  const bisaSusul = punya('ppk') && ['cek_katalog', 'persiapan', 'dikembalikan_ke_ppk', 'dikirim_ke_pp', 'pemilihan'].includes(k.status);
  const calon = bisaSusul ? (await rpc('calon_gabungan')).filter(x => !x.gabungan && x.mata_anggaran_id === k.mata_anggaran_id) : [];
  wadah.innerHTML = kotak('Gabungan permintaan', `<p>Berisi ${asal.length} permintaan: ${asal.map(a => `<a href="#/p/${a.id}">${esc(a.nomor_paket)}</a>`).join(', ')}.</p>
    <a class="tombol kedua" href="#/bagi/${k.id}">Daftar pembagian barang per unit</a>
    ${calon.length ? `<h4>Susulkan permintaan yang terlambat</h4><p class="kecil">Bisa selama PP belum memesan. ${['dikirim_ke_pp', 'pemilihan'].includes(k.status) ? 'Surat PPK kepada PP dibatalkan dan terbit lagi dengan nomor baru.' : ''}</p>
      <div class="baris-tombol"><select id="g-calon" aria-label="Permintaan susulan">${calon.map(x => `<option value="${x.paket_id}">${esc(x.nomor_paket)} · ${esc(x.unit)} · ${rp(x.nilai_perkiraan)}</option>`).join('')}</select><button id="g-susul">Susulkan</button></div>` : ''}
    ${punya('ppk') && ['cek_katalog', 'persiapan'].includes(k.status) ? '<p><button class="kedua-bahaya kecil-tombol" id="g-batal">Batalkan penggabungan</button></p>' : ''}`, 'PPK');
  tekan($('#g-susul'), async () => {
    if (!confirm('Masukkan permintaan ini ke paket gabungan?')) return;
    const st = await rpc('susulkan_ke_gabungan', { p_gabungan: k.id, p_paket: $('#g-calon').value });
    setNotis('Permintaan disusulkan.' + (st === 'dikembalikan_ke_ppk' ? ' HPS perlu dihitung ulang, lalu kirim lagi ke PP.' : st === 'dikirim_ke_pp' ? ' Surat PPK revisi terbit dan PP meninjau ulang.' : '')); ulang();
  });
  tekan($('#g-batal'), async () => {
    if (!confirm('Batalkan penggabungan? Setiap permintaan kembali menjadi paket sendiri.')) return;
    await rpc('batal_gabung', { p_gabungan: k.id }); setNotis('Penggabungan dibatalkan.', 'kuning'); location.hash = '#/gabung';
  });
}

async function halamanGabung() {
  const isi = $('#isi'), jejak = [['', 'Gabung mingguan']];
  if (!punya('ppk')) { isi.innerHTML = judulHalaman('Gabung mingguan', jejak) + '<p>Halaman ini untuk PPK.</p>'; return; }
  isi.innerHTML = '<p>Memuat…</p>';
  const semua = await rpc('calon_gabungan');
  const lepas = semua.filter(x => !x.gabungan), jadi = semua.filter(x => x.gabungan);
  const kelompok = new Map(); lepas.forEach(x => kelompok.set(x.mata_anggaran_id, [...(kelompok.get(x.mata_anggaran_id) || []), x]));
  const siap = [...kelompok.entries()].filter(([, d]) => d.length > 1);
  const terdekat = lepas.map(x => x.siklus_kamis).sort()[0];
  isi.innerHTML = `${judulHalaman('Gabung mingguan', jejak)}${ambilNotis()}
    <p class="kecil">Permintaan dengan mata anggaran yang sama digabung menjadi satu surat ke PP.</p><details class="jelas"><summary>Penjelasan</summary><div>Yang disetujui Kapus sampai Rabu dikirim hari Kamis, atau hari kerja berikutnya bila libur. Permintaan mendesak tidak ikut dan langsung diproses sendiri.</div></details>
    ${siap.map(([ma, d]) => kotak(esc(d[0].pekerjaan), `<table class="tabel-kartu"><thead><tr><th></th><th>Paket</th><th>Unit</th><th class="angka">Nilai</th><th>Jadwal kirim ke PP</th></tr></thead><tbody>${d.map(x => `<tr><td data-label="Gabungkan"><input type="checkbox" data-ma="${ma}" value="${x.paket_id}" ${x.siklus_kamis === terdekat || x.siklus_kamis <= isoHariIni() ? 'checked' : ''} aria-label="Pilih ${esc(x.nomor_paket)}"></td><td data-label="Paket"><a href="#/p/${x.paket_id}">${esc(x.nomor_paket)}</a></td><td data-label="Unit">${esc(x.unit)}</td><td class="angka" data-label="Nilai">${rp(x.nilai_perkiraan)}</td><td data-label="Jadwal kirim">${tgl(x.siklus_kamis)}</td></tr>`).join('')}</tbody></table>
      <button data-gabung="${ma}">Gabungkan yang tercentang</button>`)).join('') || kotak('Belum ada yang bisa digabung', '<p class="kecil">Tidak ada dua permintaan atau lebih dengan mata anggaran yang sama.</p>')}
    ${jadi.length ? kotak('Gabungan yang belum dikirim ke PP', `<ul>${jadi.map(x => `<li><a href="#/p/${x.paket_id}">${esc(x.nomor_paket)}</a> · ${esc(x.pekerjaan)} · ${esc(x.unit)} · ${rp(x.nilai_perkiraan)}</li>`).join('')}</ul>`) : ''}
    ${lepas.length ? `<details class="lipat kartu"><summary>Permintaan yang berjalan sendiri (${lepas.length - siap.reduce((t, [, d]) => t + d.length, 0)})</summary><ul>${[...kelompok.values()].filter(d => d.length === 1).map(([x]) => `<li><a href="#/p/${x.paket_id}">${esc(x.nomor_paket)}</a> · ${esc(x.pekerjaan)} · ${esc(x.unit)}</li>`).join('')}</ul></details>` : ''}`;
  isi.querySelectorAll('[data-gabung]').forEach(b => tekan(b, async () => {
    const ids = [...isi.querySelectorAll(`[data-ma="${b.dataset.gabung}"]:checked`)].map(x => x.value);
    if (ids.length < 2) return pesan('Centang minimal dua permintaan.', true);
    if (!confirm(`Gabungkan ${ids.length} permintaan menjadi satu paket?`)) return;
    const baru = await rpc('gabungkan_paket', { p_paket: ids });
    setNotis('Permintaan digabung. Lanjutkan cek katalog dan penilaian PPK di sini.'); location.hash = '#/p/' + baru;
  }));
}

// ---------- penyedia & pengaturan ----------
async function halamanPenyedia(ubahId) {
  const isi = $('#isi'), jejak = [['', 'Penyedia']];
  if (!bisaKelolaPenyedia()) { isi.innerHTML = judulHalaman('Penyedia', jejak) + '<p>Halaman ini untuk PP, PPK, dan Pengadministrasi.</p>'; return; }
  isi.innerHTML = '<p>Memuat…</p>';
  const [data, atur] = await Promise.all([q(sb.from('penyedia').select('*').order('nama')), q(sb.from('pengaturan').select('*').order('kunci'))]);
  const p = data.find(x => x.id === ubahId) || {};
  const NAMA_ATUR = { sk_ppk: 'SK PPK, PP, dan PPTK', sk_tim: 'SK Tim Pengadaan', ppn_persen: 'PPN (%)', mode_uji: 'Mode uji coba' };
  const bolehAtur = a => punya('admin') || (a.kunci !== 'mode_uji' && punya('pengadministrasi'));
  isi.innerHTML = `${judulHalaman('Penyedia', jejak)}${ambilNotis()}
    ${kotak(p.id ? 'Ubah ' + esc(p.nama) : 'Tambah penyedia', `<p class="kecil">Data ini tercetak di surat. Jangan isi NIK, nomor rekening, atau alamat rumah pribadi.</p>
      <div class="grid"><label>Nama usaha <span class="wajib">*</span><input id="y-nama" value="${esc(p.nama)}"></label><label>Nama penanda tangan <span class="wajib">*</span><input id="y-pemilik" value="${esc(p.pemilik)}"></label>
      <label>Jabatan penanda tangan<input id="y-jabatan" value="${esc(p.jabatan_pemilik || 'Direktur')}"></label><label>NPWP usaha<input id="y-npwp" value="${esc(p.npwp)}"></label>
      <label class="penuh">Alamat usaha <span class="wajib">*</span><input id="y-alamat" value="${esc(p.alamat)}"></label>
      <label class="centang"><input type="checkbox" id="y-pkp" ${p.pkp ? 'checked' : ''}> Pengusaha Kena Pajak (PKP)</label>${p.id ? `<label class="centang"><input type="checkbox" id="y-aktif" ${p.aktif ? 'checked' : ''}> Masih dipakai</label>` : ''}</div>
      <button id="y-simpan">Simpan</button> ${p.id ? '<a class="tombol kedua" href="#/penyedia">Batal</a>' : ''}`, 'PP / PPK / Pengadministrasi')}
    ${kotak(`Daftar penyedia (${data.length})`, data.length ? `<table class="tabel-kartu"><thead><tr><th>Nama</th><th>Penanda tangan</th><th>Alamat</th><th>PKP</th><th></th></tr></thead><tbody>${data.map(x => `<tr><td data-label="Nama">${esc(x.nama)}${x.aktif ? '' : ' <span class="label merah">tidak dipakai</span>'}</td><td data-label="Penanda tangan">${esc(x.pemilik)}, ${esc(x.jabatan_pemilik)}</td><td data-label="Alamat">${esc(x.alamat)}</td><td data-label="PKP">${x.pkp ? 'Ya' : 'Tidak'}</td><td><a class="tombol kedua kecil-tombol" href="#/penyedia/${x.id}">Ubah</a></td></tr>`).join('')}</tbody></table>` : '<p class="kecil">Belum ada.</p>')}
    ${kotak('Pengaturan dokumen', atur.map(a => `<label>${esc(NAMA_ATUR[a.kunci] || a.kunci)}<br><span class="kecil">${esc(a.keterangan)}</span><input data-atur="${a.kunci}" value="${esc(a.nilai)}" ${bolehAtur(a) ? '' : 'disabled'}></label>`).join('') + (atur.some(bolehAtur) ? '<button id="a-simpan">Simpan pengaturan</button>' : ''), 'Pengadministrasi / Admin')}`;
  tekan($('#y-simpan'), async () => {
    await rpc('simpan_penyedia', { p_id: p.id || null, p_data: { nama: $('#y-nama').value, pemilik: $('#y-pemilik').value, jabatan_pemilik: $('#y-jabatan').value, npwp: $('#y-npwp').value, alamat: $('#y-alamat').value, pkp: $('#y-pkp').checked, ...(p.id ? { aktif: $('#y-aktif').checked } : {}) } });
    setNotis('Penyedia tersimpan.'); if (p.id) location.hash = '#/penyedia'; else halamanPenyedia();
  });
  tekan($('#a-simpan'), async () => {
    for (const a of atur.filter(bolehAtur)) { const nilai = $(`[data-atur="${a.kunci}"]`).value; if (nilai !== a.nilai) await rpc('simpan_pengaturan', { p_kunci: a.kunci, p_nilai: nilai }); }
    setNotis('Pengaturan tersimpan.'); halamanPenyedia(ubahId);
  });
}

// ---------- naskah cetak ----------
const kataTanggal = d => {
  const t = new Date(d + 'T00:00:00'), kata = n => terbilang(n).replace(/ Rupiah$/, '');
  return `Pada hari ini ${t.toLocaleDateString('id-ID', { weekday: 'long' })}, tanggal ${kata(t.getDate())}, bulan ${t.toLocaleDateString('id-ID', { month: 'long' })}, tahun ${kata(t.getFullYear())}`;
};
function tabelHarga(k) {
  const pajak = Number(k.ppn_persen) > 0;
  return `<table class="rincian"><tr><th>No</th><th>Nama Barang</th><th>Spesifikasi</th><th>Jumlah</th><th>Satuan</th><th>Harga Satuan (Rp)</th><th>Harga Total (Rp)</th></tr>
    ${k.item.map((i, n) => `<tr><td class="tengah">${n + 1}</td><td>${esc(i.nama)}</td><td>${esc(i.spesifikasi)}</td><td class="angka">${angka(i.jumlah)}</td><td>${esc(i.satuan)}</td><td class="angka">${angka(i.harga_satuan)}</td><td class="angka">${angka(i.jumlah_harga)}</td></tr>`).join('')}
    <tr><td colspan="5" rowspan="${pajak ? 3 : 1}"><i>Terbilang: ${esc(terbilang(k.total))}</i>${pajak ? '<br>Harga satuan sudah termasuk PPN.' : ''}</td><td class="angka"><b>Total</b></td><td class="angka"><b>${angka(k.total)}</b></td></tr>
    ${pajak ? `<tr><td class="angka">Dasar sebelum PPN</td><td class="angka">${angka(k.dpp)}</td></tr><tr><td class="angka">PPN ${angka(k.ppn_persen)}%</td><td class="angka">${angka(k.ppn)}</td></tr>` : ''}</table>`;
}
// Dua kolom tanda tangan yang tidak terpisah halaman.
// BAST dan BAPP tidak wajib bermeterai (UU 10/2020 Pasal 7), jadi tempat meterai baru muncul bila dicentang.
const RUANG_TTD = '<br><br><br><br>', RUANG_METERAI = '<br><br><span class="kecil-cetak">meterai Rp10.000</span><br><br><br>', AWAL_METERAI = '<span class="ruang-meterai">';
const centangMeterai = html => html.includes(AWAL_METERAI) ? '<label class="centang"><input type="checkbox" id="pakai-meterai"> <span>Beri tempat meterai di BAST dan BAPP</span></label><p class="kecil">Tidak wajib. Centang hanya bila verifikator memintanya; berlaku untuk cetakan dan Word.</p>' : '';
const denganMeterai = html => $('#pakai-meterai')?.checked ? html.replaceAll(AWAL_METERAI + RUANG_TTD, AWAL_METERAI + RUANG_METERAI) : html;
const pasangMeterai = () => { const c = $('#pakai-meterai'); if (c) c.onchange = () => document.querySelectorAll('.ruang-meterai').forEach(x => { x.innerHTML = c.checked ? RUANG_METERAI : RUANG_TTD; }); };
const duaTtd = (...isi) => { const kolom = x => `<td>${x.atas}<br>${x.materai ? AWAL_METERAI + RUANG_TTD + '</span>' : RUANG_TTD}<b><u>${esc(x.nama || '……………………')}</u></b><br>${x.bawah}</td>`;
  return `<table class="tanpa-garis dua-ttd"><tr>${isi.map(kolom).join('')}</tr></table>`; };
const nip = p => 'NIP ' + esc(p?.nip || '……………………');

function naskahPesanan(s, ttd) {
  const d = s.isi, k = d.kontrak || {}, y = k.penyedia || {}, x = d.pemeriksaan || {};
  const pekerjaan = esc(d.anggaran?.pekerjaan), sebut = esc(NAMA_BENTUK[k.bentuk] || 'Surat Pesanan');
  const kepala = (j, lanjut = '') => `<p class="tengah"><b>${j}</b><br>Nomor : ${esc(s.nomor)}</p>${lanjut}`;
  const pihak = (rows, sebutan) => `<table class="tanpa-garis identitas">${rows.map(([a, b]) => `<tr><td>${a}</td><td>: ${b}</td></tr>`).join('')}</table><p>yang selanjutnya disebut sebagai <b>${sebutan}</b>.</p>`;
  const barisPpk = [['Nama', esc(d.ppk?.nama)], ['NIP', esc(d.ppk?.nip)], ['Jabatan', 'Pejabat Pembuat Komitmen'], ['Alamat', 'Puskesmas Menteng, Jalan Pegangsaan Barat Nomor 14, Jakarta Pusat']];
  const barisPenyedia = [['Nama', esc(y.pemilik)], ['Jabatan', `${esc(y.jabatan_pemilik)} ${esc(y.nama)}`], ['Alamat', esc(y.alamat)]];
  const ttdPenyedia = (atas, materai) => ({ atas: `${atas}<br>${esc(y.nama)}`, nama: y.pemilik, bawah: esc(y.jabatan_pemilik), materai });
  const ttdPpk = atas => ({ atas: `${atas}<br>Pejabat Pembuat Komitmen`, nama: d.ppk?.nama, bawah: nip(d.ppk) });
  const lampiran = (judul, isi) => `<div class="surat padat halaman-baru">${KOP}<p class="tengah"><b>${judul}</b><br>Nomor : ${esc(s.nomor)}</p>${isi}</div>`;
  const dasarSp = `${sebut} Nomor ${esc(k.nomor)} tanggal ${tgl(k.tanggal)}`;
  if (s.jenis === 'surat_pesanan') {
    const hari = Math.round((new Date(k.batas_selesai) - new Date(k.tanggal)) / 864e5) + 1;
    return { badan: `${kepala('SURAT PESANAN')}<p>Kepada Yth.<br><b>${esc(y.nama)}</b><br>${esc(y.alamat)}</p>
      <p>Sehubungan dengan pekerjaan ${pekerjaan}, dengan ini kami mengajukan permintaan pembelian barang/jasa kepada Saudara untuk dapat dikirimkan tepat pada waktunya, dengan spesifikasi sebagai berikut:</p>${tabelHarga(k)}
      <p>Dengan ketentuan:</p><ol><li>Barang/jasa yang dipesan sesuai dengan spesifikasi pada rincian di atas.</li><li>Harga seluruh pembelian yang dihitung berdasarkan volume dan harga satuan yang telah disepakati ditetapkan sebesar ${rp(k.total)}${Number(k.ppn_persen) ? ', sudah termasuk PPN' : ''}.</li>
      <li>Biaya pekerjaan tersebut dibebankan pada anggaran BLUD Puskesmas Menteng Tahun Anggaran ${esc(d.anggaran?.tahun)}, nomor RBA ${esc(d.anggaran?.no_rba || '……')}, kode rekening ${esc(d.anggaran?.kode_rekening || '……')}.</li>
      <li>${k.kirim_mulai && k.kirim_mulai !== k.batas_selesai ? `Barang/jasa dikirimkan antara tanggal ${tgl(k.kirim_mulai)} sampai dengan tanggal ${tgl(k.batas_selesai)} ke alamat ${esc(k.alamat_kirim)}. Seluruhnya harus sudah selesai dan diterima paling lambat tanggal ${tgl(k.batas_selesai)}` : `Pekerjaan dimulai tanggal ${tgl(k.tanggal)} dan harus sudah selesai serta diterima paling lambat tanggal ${tgl(k.batas_selesai)}`} (${hari} hari kalender${k.kirim_mulai && k.kirim_mulai !== k.batas_selesai ? ' sejak tanggal surat pesanan ini).' : `), dikirimkan ke alamat ${esc(k.alamat_kirim)}.`}</li>
      <li>Pembayaran dilakukan sekaligus setelah penyedia menyerahkan seluruh barang/jasa sesuai dengan surat pesanan ini, yang dinyatakan dalam kuitansi bermeterai cukup.</li>
      <li>Setiap hari keterlambatan penyelesaian pekerjaan dikenakan denda sebesar 1/1000 (satu per seribu) dari nilai pekerjaan yang belum diselesaikan sebelum PPN.</li></ol>
      <p>Demikian surat pesanan ini disampaikan, atas kerja samanya kami ucapkan terima kasih.</p>${ttd(`Jakarta, ${tgl(s.tanggal)}<br>Pejabat Pengadaan`, d.pp)}` };
  }
  if (s.jenis === 'bahp') {
    // Sejak v26 Tim Pemeriksa ikut bertanda tangan; BAHP yang terbit sebelumnya tetap seperti semula
    // Sejak v28 semua yang memeriksa ikut bertanda tangan, dua pemeriksa sebaris dengan PPK dan penyedia, selebihnya tiga orang tiap baris
    const tim = !!x.ttd_pemeriksa, para = x.pemeriksa_semua?.length > 1 ? x.pemeriksa_semua : tim ? [x.pemeriksa] : [], ppk = { atas: 'Pejabat Pembuat Komitmen<br>Puskesmas Menteng', nama: d.ppk?.nama, bawah: nip(d.ppk) }, ttdTim = p => ({ atas: 'Tim Pemeriksa<br>Puskesmas Menteng', nama: p?.nama, bawah: nip(p) });
    const tanda = para.length === 2 ? duaTtd({ ...ppk, atas: 'Pejabat Pembuat<br>Komitmen' }, ...para.map(ttdTim), ttdPenyedia('Pihak Penyedia')) : para.length > 1 ? duaTtd(ppk, ttdPenyedia('Pihak Penyedia')) + Array.from({ length: Math.ceil(para.length / 3) }, (_, n) => duaTtd(...para.slice(n * 3, n * 3 + 3).map(ttdTim))).join('') : duaTtd(ppk, ...para.map(ttdTim), ttdPenyedia('Pihak Penyedia'));
    const tanggalTim = new Map(); (x.kedatangan || []).forEach(z => tanggalTim.set(z.pemeriksa, [...(tanggalTim.get(z.pemeriksa) || []), z.tanggal].filter((t, n, a) => a.indexOf(t) === n)));
    const olehTim = x.kedatangan ? [...tanggalTim].map(([n, t]) => `${esc(n)} (Tim Pemeriksa), ${daftarKata(t.map(tgl))}`).join('<br>&nbsp;&nbsp;') : `${esc(x.pemeriksa?.nama)} (Tim Pemeriksa), ${tgl(x.tanggal)}`;
    const rincianDatang = !x.kedatangan ? '' : `<p><b>Rincian kedatangan barang/jasa</b></p><table class="rincian"><tr><th>No</th><th>Tanggal diterima</th><th>Diperiksa oleh</th><th>Nomor bukti</th><th>Barang/jasa</th><th>Baik</th><th>Tidak baik</th><th>Catatan</th></tr>${x.kedatangan.map((z, n) => z.item.map((i, m) => `<tr>${m ? '' : `<td class="tengah" rowspan="${z.item.length}">${n + 1}</td><td rowspan="${z.item.length}">${tgl(z.tanggal)}</td><td rowspan="${z.item.length}">${esc(z.pemeriksa)}</td><td rowspan="${z.item.length}">${esc(z.bukti || '-')}</td>`}<td>${esc(i.nama)}</td><td class="angka">${angka(i.baik)} ${esc(i.satuan)}</td><td class="angka">${angka(i.tidak_baik)}</td><td>${esc(i.catatan || '-')}</td></tr>`).join('')).join('')}</table>`;
    const kurang = (x.item || []).filter(i => Number(i.tidak_baik) > 0);
    return { badan: `${kepala('BERITA ACARA HASIL PEMERIKSAAN (BAHP)')}
      <p>${kataTanggal(s.tanggal)}, kami yang bertanda tangan di bawah ini selaku Pejabat Pembuat Komitmen (PPK)${tim ? ' dibantu Tim Pemeriksa' : ''}, berdasarkan Surat Keputusan Kepala Dinas Kesehatan Provinsi Daerah Khusus Ibukota Jakarta Nomor ${esc(d.sk_ppk || '……………')} tentang Penetapan PPK, Pejabat Pengadaan, dan PPTK Puskesmas Menteng Tahun Anggaran ${esc(d.anggaran?.tahun)} serta Keputusan Kepala Puskesmas Menteng Nomor ${esc(d.sk_tim || '……………')} tentang Tim Pengadaan Barang/Jasa Tahun Anggaran ${esc(d.anggaran?.tahun)}, ${tim ? 'telah melaksanakan pemeriksaan bersama penyedia dan ' : ''}menetapkan hasil pemeriksaan pekerjaan berikut:</p>
      <table class="tanpa-garis identitas"><tr><td>Pekerjaan</td><td>: ${pekerjaan}</td></tr><tr><td>Lokasi</td><td>: Puskesmas Menteng</td></tr><tr><td>Nomor RBA</td><td>: ${esc(d.anggaran?.no_rba)}</td></tr><tr><td>Nomor kontrak</td><td>: ${dasarSp}</td></tr><tr><td>Penyedia</td><td>: ${esc(y.nama)}</td></tr><tr><td>Diperiksa oleh</td><td>: ${olehTim}</td></tr></table>
      <p>Dengan metode dan cara kerja pemeriksaan:</p><ol><li>Pengukuran terhadap hasil pekerjaan yang dapat terlihat dan terukur.</li><li>Pemeriksaan tidak difasilitasi pengujian laboratorium, sehingga mutu diperiksa dengan menyamakan barang dengan spesifikasi dan memperhatikan tanggal kedaluwarsa.</li><li>Pemeriksaan menggunakan sarana dan prasarana yang disiapkan PA/KPA/PPK.</li></ol>
      <p>Berdasarkan hasil pemeriksaan tersebut diperoleh kesimpulan:</p>
      ${x.sesuai ? '<p><b>SESUAI</b>. Barang/jasa pada lampiran memenuhi ketentuan kontrak dan dapat dilanjutkan ke serah terima.</p>' : `<p><b>TIDAK SESUAI</b>, karena terdapat bagian pekerjaan yang belum memenuhi ketentuan kontrak, yaitu:</p><ol>${kurang.map(i => `<li>${esc(i.nama)}: ${angka(i.tidak_baik)} ${esc(i.satuan)}, ${esc(i.catatan)}</li>`).join('') || `<li>${esc(x.catatan || '………………')}</li>`}</ol><p>Pekerjaan belum dapat diterima. Penyedia wajib memperbaiki atau mengganti paling lambat tanggal ${tgl(x.batas_perbaikan)}.</p>`}
      ${x.catatan && x.sesuai ? `<p>Catatan: ${esc(x.catatan)}</p>` : ''}<p>Demikian berita acara ini dibuat untuk dipergunakan sebagaimana mestinya.</p>${tanda}`,
      lampiran: lampiran('LAMPIRAN BERITA ACARA HASIL PEMERIKSAAN', (kd => `<table class="rincian"><tr><th>No</th><th>Nama Barang</th><th>Spesifikasi</th><th>Dipesan</th><th>Diperiksa, baik</th><th>Tidak baik</th>${kd ? '<th>Kedaluwarsa</th>' : ''}<th>Catatan</th></tr>${(x.item || []).map((i, n) => `<tr><td class="tengah">${n + 1}</td><td>${esc(i.nama)}</td><td>${esc(i.spesifikasi)}</td><td class="angka">${angka(i.dipesan)} ${esc(i.satuan)}</td><td class="angka">${angka(i.baik)}</td><td class="angka">${angka(i.tidak_baik)}</td>${kd ? `<td>${i.kedaluwarsa ? tgl(i.kedaluwarsa) : '-'}</td>` : ''}<td>${esc(i.catatan || '-')}</td></tr>`).join('')}</table>${rincianDatang}${tanda}`)((x.item || []).some(i => i.kedaluwarsa))) };
  }
  if (s.jenis === 'bast') {
    const tanda = m => duaTtd(ttdPenyedia('Yang Menyerahkan,<br>PIHAK KEDUA', m), ttdPpk('Yang Menerima,<br>PIHAK KESATU'));
    return { badan: `${kepala('BERITA ACARA SERAH TERIMA HASIL PEKERJAAN')}<p>${kataTanggal(s.tanggal)}, kami yang bertanda tangan di bawah ini:</p>${pihak(barisPpk, 'PIHAK KESATU')}${pihak(barisPenyedia, 'PIHAK KEDUA')}
      <p>Berdasarkan ${dasarSp}${d.bahp ? ` dan Berita Acara Hasil Pemeriksaan Nomor ${esc(d.bahp.nomor)} tanggal ${tgl(d.bahp.tanggal)}` : ''}, dengan ini dinyatakan bahwa barang/jasa pekerjaan ${pekerjaan} oleh ${esc(y.nama)} sebagaimana terlampir sesuai dengan ketentuan dalam ${sebut}. Sebagai tindak lanjut:</p>
      <ol><li>PIHAK KEDUA menyerahkan hasil pekerjaan sebagaimana dimaksud kepada PIHAK KESATU.</li><li>PIHAK KESATU menerima penyerahan dari PIHAK KEDUA.</li></ol><p>Demikian berita acara serah terima ini dibuat dengan sebenarnya untuk dipergunakan sebagaimana mestinya.</p>${tanda(true)}`,
      lampiran: lampiran('LAMPIRAN BERITA ACARA SERAH TERIMA HASIL PEKERJAAN', tabelHarga(k) + tanda(false)) };
  }
  if (s.jenis === 'bapp') {
    const tanda = m => duaTtd(ttdPpk('PIHAK KEDUA'), ttdPenyedia('PIHAK KESATU', m)) + `<div class="ttd tengah-ttd">Mengetahui/Menyetujui<br>Kuasa Pengguna Anggaran<br><br><br><br><b><u>${esc(d.kapus?.nama || '……………………')}</u></b><br>${nip(d.kapus)}</div>`;
    return { badan: `${kepala('BERITA ACARA PENYELESAIAN PEKERJAAN')}<p>${kataTanggal(s.tanggal)}, kami yang bertanda tangan di bawah ini:</p>${pihak(barisPenyedia, 'PIHAK KESATU')}${pihak(barisPpk, 'PIHAK KEDUA')}
      <p>Berdasarkan:</p><ol><li>${dasarSp}.</li>${(d.bast || []).map(b => `<li>Berita Acara Serah Terima Hasil Pekerjaan Nomor ${esc(b.nomor)} tanggal ${tgl(b.tanggal)}.</li>`).join('')}</ol>
      <p>dengan ini dinyatakan bahwa PIHAK KESATU telah menyelesaikan pekerjaan ${pekerjaan} mencapai 100% dan dinyatakan oleh PIHAK KEDUA telah memenuhi ketentuan dalam ${sebut} dengan hasil pekerjaan dalam keadaan <b>BAIK</b>.</p><p>Demikian berita acara ini dibuat dan ditandatangani oleh kedua belah pihak.</p>${tanda(true)}`,
      lampiran: lampiran('LAMPIRAN BERITA ACARA PENYELESAIAN PEKERJAAN', tabelHarga(k) + tanda(false)) };
  }
  if (s.jenis === 'bast_kpa') {
    const tanda = duaTtd({ atas: 'Yang Menyerahkan,<br>PIHAK KESATU<br>Pejabat Pembuat Komitmen', nama: d.ppk?.nama, bawah: nip(d.ppk) }, { atas: 'Yang Menerima,<br>PIHAK KEDUA<br>Kuasa Pengguna Anggaran', nama: d.kapus?.nama, bawah: nip(d.kapus) });
    return { badan: `${kepala('BERITA ACARA SERAH TERIMA HASIL PEKERJAAN<br>DARI PPK KEPADA KPA')}<p>${kataTanggal(s.tanggal)}, kami yang bertanda tangan di bawah ini:</p>${pihak(barisPpk, 'PIHAK KESATU')}${pihak([['Nama', esc(d.kapus?.nama)], ['NIP', esc(d.kapus?.nip)], ['Jabatan', 'Kuasa Pengguna Anggaran Puskesmas Menteng']], 'PIHAK KEDUA')}
      <p>Berdasarkan:</p><ol><li>${dasarSp}.</li>${(d.bast || []).map(b => `<li>Berita Acara Serah Terima Hasil Pekerjaan antara PPK dan penyedia Nomor ${esc(b.nomor)} tanggal ${tgl(b.tanggal)}.</li>`).join('')}</ol>
      <p>dengan ini PIHAK KESATU menyerahkan hasil pekerjaan ${pekerjaan} yang telah selesai dilaksanakan oleh ${esc(y.nama)} kepada PIHAK KEDUA, dan PIHAK KEDUA menerima hasil pekerjaan tersebut sebagaimana terlampir.</p>
      <p>Demikian berita acara serah terima ini dibuat dengan sebenarnya untuk dipergunakan sebagaimana mestinya.</p>${tanda}`,
      lampiran: lampiran('LAMPIRAN BERITA ACARA SERAH TERIMA HASIL PEKERJAAN<br>DARI PPK KEPADA KPA', tabelHarga(k) + tanda) };
  }
  if (s.jenis === 'bast_pengurus_barang') {
    const pb = d.pengurus_barang, tanda = duaTtd({ atas: 'PIHAK KEDUA<br>Pengurus Barang', nama: pb?.nama, bawah: nip(pb) }, { atas: 'PIHAK KESATU<br>Kuasa Pengguna Anggaran', nama: d.kapus?.nama, bawah: nip(d.kapus) });
    return { badan: `${kepala('BERITA ACARA SERAH TERIMA HASIL PEKERJAAN<br>DARI KPA KE PENGURUS BARANG')}
      <table class="tanpa-garis identitas"><tr><td>Pekerjaan</td><td>: ${pekerjaan}</td></tr><tr><td>Kode rekening</td><td>: ${esc(d.anggaran?.kode_rekening)}</td></tr><tr><td>Dasar</td><td>: ${dasarSp}</td></tr></table>
      <p>${kataTanggal(s.tanggal)}, kami yang bertanda tangan di bawah ini:</p>${pihak([['Nama', esc(d.kapus?.nama)], ['Jabatan', 'Kuasa Pengguna Anggaran Puskesmas Menteng']], 'PIHAK KESATU')}${pihak([['Nama', esc(pb?.nama)], ['Jabatan', 'Pengurus Barang Puskesmas Menteng']], 'PIHAK KEDUA')}
      <p>PIHAK KESATU menyerahkan hasil pekerjaan yang telah selesai dilaksanakan oleh ${esc(y.nama)} kepada PIHAK KEDUA, dan PIHAK KEDUA menerima hasil pekerjaan tersebut sebagaimana terlampir.</p>${tanda}`,
      lampiran: lampiran('LAMPIRAN BERITA ACARA SERAH TERIMA HASIL PEKERJAAN<br>DARI KPA KE PENGURUS BARANG', tabelHarga(k) + tanda) };
  }
  return null;
}

const bilahCetak = (judul, kembali, tambahan = '') => `<div class="jangan-cetak">${judulHalaman(judul, [['#/p/' + kembali, 'Paket'], ['', judul]])}<p><button onclick="print()" class="besar">Cetak / simpan PDF</button> <a class="tombol kedua" href="#/p/${kembali}">Kembali ke paket</a></p>${tambahan}</div>`;
async function ambilKontrak(id) {
  const c = (await q(sb.from('kontrak').select('*, penyedia(*), kontrak_item(id, item:formulir_item(nama, urut)), pemeriksaan(status,bast_nomor,bast_tanggal), penilaian_kinerja(*, penilai:pegawai(nama,nip))').eq('id', id)))[0];
  if (c) c.paket = await ambilPaket(c.paket_id);
  return c;
}

// Contoh surat dari penyedia: dicetak penyedia di atas kop usahanya sendiri
async function cetakContohPermohonan(id) {
  const c = await ambilKontrak(id); if (!c) { $('#isi').innerHTML = '<p>Pesanan tidak ditemukan.</p>'; return; }
  $('#isi').innerHTML = bilahCetak('Contoh surat permohonan penyedia', c.paket_id, `${tombolWord([{ nama: 'Surat permohonan' }])}<p class="kecil">Penyedia mengisi nomor dan tanggal suratnya sendiri. Bila penyedia punya kop usaha, kop di bawah ini diganti dengan kopnya.</p>`) + naskahPermohonan(c);
  pasangWord($('#isi'), [{ nama: 'Surat permohonan', html: naskahPermohonan(c) }], c.penyedia.nama);
}
function naskahPermohonan(c) {
  const p = esc(c.paket.mata_anggaran.pekerjaan);
  return `<div class="surat"><p class="tengah kop-penyedia"><b>${esc(c.penyedia.nama.toUpperCase())}</b><br><span class="kecil-cetak">${esc(c.penyedia.alamat)}</span></p><hr><table class="tanpa-garis"><tr><td style="width:60%">Nomor : ………………<br>Lampiran : ………………<br>Perihal : Permohonan Penerimaan Hasil Pekerjaan ${p}</td><td>Jakarta, ………………<br><br>Kepada Yth.<br>Pejabat Pembuat Komitmen<br>Puskesmas Menteng Tahun Anggaran ${esc(c.paket.mata_anggaran.tahun)}<br>di Jakarta Pusat</td></tr></table>
    <p>Sehubungan dengan ${esc(NAMA_BENTUK[c.bentuk])} ${p} Nomor ${esc(c.nomor)} tanggal ${tgl(c.tanggal)}, dengan ini kami mengajukan permohonan penerimaan hasil pekerjaan kepada Pejabat Pembuat Komitmen Puskesmas Menteng.</p>
    <p>Penyelesaian pekerjaan ini sudah memperhatikan ketentuan dan persyaratan yang tercantum dalam dokumen pengadaan.</p><p>Demikian kami sampaikan, atas perhatiannya kami ucapkan terima kasih.</p>
    <div class="ttd">${esc(c.penyedia.nama)}<br><br><br><br><br><b><u>${esc(c.penyedia.pemilik)}</u></b><br>${esc(c.penyedia.jabatan_pemilik)}</div></div>`;
}
async function cetakPenilaian(id) {
  const c = await ambilKontrak(id), n = satu(c?.penilaian_kinerja); if (!n) { $('#isi').innerHTML = '<p>Penilaian belum diisi atau hanya dapat dilihat pejabat pengadaan.</p>'; return; }
  $('#isi').innerHTML = bilahCetak('Formulir evaluasi kinerja', c.paket_id) + naskahPenilaian(c, n);
}
function naskahPenilaian(c, n) {
  return `<div class="surat">${KOP}<p class="tengah"><b>FORMULIR EVALUASI KINERJA<br>${esc(c.penyedia.nama.toUpperCase())}</b></p>
    <table class="tanpa-garis identitas"><tr><td>Pekerjaan</td><td>: ${esc(c.paket.mata_anggaran.pekerjaan)}</td></tr><tr><td>Nomor kontrak</td><td>: ${esc(NAMA_BENTUK[c.bentuk])} ${esc(c.nomor)}, ${tgl(c.tanggal)}</td></tr></table>
    <table class="rincian"><tr><th>No</th><th>Aspek</th><th>Bobot</th><th>Skor (1/2/3)</th><th>Kriteria</th><th>Keterangan</th><th>Nilai</th></tr>${ASPEK_KINERJA.map(([a, b], i) => `<tr><td class="tengah">${i + 1}</td><td>${a}</td><td class="tengah">${b}%</td><td class="tengah">${n.skor[i]}</td><td>${KRITERIA_KINERJA[n.skor[i]]}</td><td>${esc(n.keterangan[i])}</td><td class="angka">${angka(b * n.skor[i] / 100)}</td></tr>`).join('')}
    <tr><td colspan="6"><b>Nilai akhir evaluasi</b></td><td class="angka"><b>${angka(n.nilai)}<br>(${predikatKinerja(n.nilai)})</b></td></tr></table>
    <p class="kecil-cetak">Keterangan nilai: 0 = Buruk; 1 sampai kurang dari 2 = Cukup; 2 sampai kurang dari 3 = Baik; 3 = Sangat Baik.</p>
    <div class="ttd">Jakarta, ${tgl(n.tanggal)}<br>Pejabat Pembuat Komitmen<br><br><br><br><br><b><u>${esc(n.penilai?.nama)}</u></b><br>${nip(n.penilai)}</div></div>`;
}
async function cetakPembagian(id) {
  const [k, item] = await Promise.all([ambilPaket(id), q(sb.from('formulir_item').select('nama,spesifikasi,satuan,jumlah_disetujui,urut,formulir(nomor,unit(nama))').eq('paket_id', id).order('urut'))]);
  if (!k) { $('#isi').innerHTML = '<p>Paket tidak ditemukan.</p>'; return; }
  const unit = new Map(); item.forEach(i => { const u = i.formulir.unit.nama + '|' + i.formulir.nomor; unit.set(u, [...(unit.get(u) || []), i]); });
  $('#isi').innerHTML = `${bilahCetak('Daftar pembagian barang per unit', id)}<div class="surat">${KOP}<p class="tengah"><b>DAFTAR PEMBAGIAN BARANG PER UNIT</b><br>${esc(k.nama_paket)}</p>
    <table class="rincian"><tr><th>Unit dan formulir</th><th>Barang</th><th>Jumlah disetujui</th><th style="width:75px">Diterima</th><th style="width:130px">Nama, tanggal, tanda tangan</th></tr>${[...unit.entries()].sort().map(([u, d]) => { const [nama, nomor] = u.split('|'); return d.map((i, n) => `<tr>${n ? '' : `<td rowspan="${d.length}"><b>${esc(nama)}</b><br>${esc(nomor)}</td>`}<td>${esc(i.nama)}${i.spesifikasi ? `<br><span class="kecil-cetak">${esc(i.spesifikasi)}</span>` : ''}</td><td class="angka">${angka(i.jumlah_disetujui)} ${esc(i.satuan)}</td><td></td>${n ? '' : `<td rowspan="${d.length}" style="height:1.6cm"></td>`}</tr>`).join(''); }).join('')}</table>
    <div class="ttd">Pengurus Barang<br><br><br><br><br>……………………………<br>NIP ……………………</div></div>`;
}
