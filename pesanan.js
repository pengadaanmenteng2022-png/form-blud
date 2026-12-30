/* Pesanan sampai BAPP, penyedia, dan penggabungan mingguan (versi 13, 28 Des 2026).
   Dimuat sebelum aplikasi.js dan memakai alat bantu di sana. Aturan dijaga di basis data (migrasi 0015). */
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
async function gambarPesanan(k, item, ulang) {
  const wadah = $('#pesanan');
  if (!['pemilihan', 'kontrak', 'diterima', 'selesai'].includes(k.status)) return;
  const kontrak = await q(sb.from('kontrak').select('*, penyedia(*), kontrak_item(*), pemeriksaan(*, pemeriksaan_item(*), pemeriksa:pegawai(nama)), penilaian_kinerja(*), surat(id,jenis,nomor,tanggal,status,alasan_batal,ttd_basah_pada,pemeriksaan_id,sumber)')
    .eq('paket_id', k.id).order('dibuat_pada'));
  const aktif = kontrak.filter(c => c.status !== 'batal');
  const [bentuk, info] = await Promise.all([rpc('bentuk_kontrak', { p_paket: k.id }),
    Promise.all(aktif.map(async c => [c.id, { ...(await rpc('dokumen_wajib', { p_kontrak: c.id })), belum: await rpc('surat_belum_ttd', { p_kontrak: c.id }) }]))]);
  const wajib = Object.fromEntries(info);
  const dipesan = {};
  aktif.forEach(c => c.kontrak_item.forEach(x => { dipesan[x.item_id] = (dipesan[x.item_id] || 0) + Number(x.jumlah); }));
  const sisa = item.map(i => ({ ...i, sisa: Number(i.jumlah_disetujui) - (dipesan[i.id] || 0) })).filter(i => i.sisa > 0);
  const pembuat = bentuk === 'surat_pesanan' ? 'pp' : 'ppk';
  const bolehBuat = sisa.length && !k.sisa_ditutup_alasan && ['pemilihan', 'kontrak'].includes(k.status);
  wadah.innerHTML = `${aktif.map(c => kartuKontrak(c, item, wajib[c.id])).join('')}
    ${bolehBuat ? `<div id="buat-pesanan">${punya(pembuat) ? '' : kotak('4. Pesanan ke penyedia', `<p class="kecil">Menunggu ${bentuk === 'surat_pesanan' ? 'Pejabat Pengadaan membuat Surat Pesanan' : 'PPK mencatat ' + esc(NAMA_BENTUK[bentuk])}${aktif.length ? ` untuk ${sisa.length} barang yang belum dipesan` : ''}.</p>`, NAMA_PERAN[pembuat])}</div>` : ''}
    ${bolehBuat && aktif.length && punya('ppk') ? kotak('Barang yang belum dipesan', `<p>${sisa.map(i => `${esc(i.nama)} (${angka(i.sisa)} ${esc(i.satuan)})`).join(', ')}</p>
      <button class="kedua" id="tutup-sisa">Tutup sisa (tidak jadi dibeli)</button>`, 'PPK') : ''}
    ${k.sisa_ditutup_alasan ? `<div class="notis kuning">Sisa barang tidak jadi dibeli: ${esc(k.sisa_ditutup_alasan)}</div>` : ''}
    ${kontrak.length > aktif.length ? `<details class="lipat kartu"><summary>Pesanan yang dibatalkan (${kontrak.length - aktif.length})</summary>${kontrak.filter(c => c.status === 'batal').map(c => `<p>${esc(c.nomor)} · ${esc(c.penyedia?.nama)} · ${esc(c.alasan_batal)}</p>`).join('')}</details>` : ''}`;
  aktif.forEach(c => pasangKontrak(c, item, wajib[c.id], ulang));
  tekan($('#tutup-sisa'), async () => {
    const alasan = prompt('Alasan sisa barang tidak jadi dibeli?'); if (alasan === null) return;
    await rpc('tutup_sisa_pesanan', { p_paket: k.id, p_alasan: alasan }); setNotis('Sisa barang ditutup.', 'kuning'); ulang();
  });
  if (bolehBuat && punya(pembuat)) await formPesanan(k, sisa, bentuk, aktif.length, ulang);
}

async function formPesanan(k, sisa, bentuk, sudahAda, ulang) {
  const [penyedia, atur, belanja] = await Promise.all([q(sb.from('penyedia').select('*').eq('aktif', true).order('nama')), q(sb.from('pengaturan').select('*').eq('kunci', 'ppn_persen')),
    q(sb.from('kontrak').select('penyedia_id,nilai_total,paket!inner(mata_anggaran_id)').neq('status', 'batal').eq('paket.mata_anggaran_id', k.mata_anggaran_id))]);
  const luar = bentuk === 'inaproc';
  $('#buat-pesanan').innerHTML = kotak(`4. ${bentuk === 'surat_pesanan' ? 'Buat Surat Pesanan' : 'Catat ' + NAMA_BENTUK[bentuk]}`, `
    ${sudahAda ? '<div class="notis kuning">Paket ini sudah punya pesanan. Satu surat PPK diusahakan untuk satu toko, jadi buat pesanan tambahan hanya bila memang terpaksa.</div>' : ''}
    ${['spk', 'surat_perjanjian'].includes(bentuk) ? `<p class="kecil">Nomor terbit di sini. Naskah ${esc(NAMA_BENTUK[bentuk])} masih disusun di luar sistem.</p>` : ''}
    <div class="grid"><label>Penyedia <span class="wajib">*</span><select id="k-penyedia"><option value="">(pilih)</option>${penyedia.map(p => `<option value="${p.id}">${esc(p.nama)}</option>`).join('')}</select><a class="kecil" href="#/penyedia">+ Tambah atau ubah penyedia</a></label>
    ${luar ? `<label>Nomor pesanan INAPROC <span class="wajib">*</span><input id="k-nomor"></label><label>Tanggal pesanan INAPROC <span class="wajib">*</span><input id="k-tanggal" type="date" max="${isoHariIni()}"></label>` : ''}
    <label>Batas selesai <span class="wajib">*</span><input id="k-batas" type="date" ${luar ? '' : `min="${isoHariIni()}"`}></label>
    <label id="wadah-ppn" hidden>PPN (%)<input id="k-ppn" type="number" step="any" min="0" max="20" value="${esc(atur[0]?.nilai || '')}"></label>
    <label>Tautan berkas (folder Drive pengadaan)<input id="k-tautan" placeholder="https://…"></label>
    <label class="penuh">Alamat kirim<input id="k-alamat" value="Puskesmas Menteng, Jalan Pegangsaan Barat Nomor 14, Jakarta Pusat"></label></div>
    <table class="tabel-kartu"><thead><tr><th>Barang/jasa</th><th class="angka">Belum dipesan</th><th>Jumlah dipesan</th><th>Harga akhir per satuan (termasuk pajak)</th><th class="angka">Total</th></tr></thead><tbody>
    ${sisa.map(i => `<tr data-item="${i.id}"><td data-label="Barang">${esc(i.nama)}<br><span class="kecil">${esc(i.spesifikasi)}</span></td><td class="angka" data-label="Belum dipesan">${angka(i.sisa)} ${esc(i.satuan)}</td>
      <td data-label="Jumlah"><input class="j" type="number" step="any" min="0" max="${i.sisa}" value="${i.sisa}" aria-label="Jumlah ${esc(i.nama)}"></td><td data-label="Harga akhir"><input class="h" type="number" step="any" min="0" value="${esc(Number(i.harga_satuan))}" aria-label="Harga ${esc(i.nama)}"></td><td class="angka t" data-label="Total"></td></tr>`).join('')}</tbody></table>
    <p class="kecil">Isi 0 untuk barang yang tidak dipesan ke toko ini.</p><p class="total" id="k-total"></p><div id="k-ingat"></div>
    <button class="besar" id="k-simpan">${bentuk === 'surat_pesanan' ? 'Terbitkan Surat Pesanan' : 'Simpan'}</button>`, NAMA_PERAN[bentuk === 'surat_pesanan' ? 'pp' : 'ppk']);
  $('#buat-pesanan').firstElementChild.classList.add('sorot');
  const pilihan = () => penyedia.find(p => p.id === $('#k-penyedia').value);
  const baris = () => [...wadahBaris()].map(tr => ({ item_id: tr.dataset.item, jumlah: Number($('.j', tr).value), harga_satuan: Number($('.h', tr).value) }));
  const wadahBaris = () => $('#buat-pesanan').querySelectorAll('[data-item]');
  const hitung = () => {
    let total = 0;
    wadahBaris().forEach(tr => { const t = Number($('.j', tr).value) * Number($('.h', tr).value); total += t; $('.t', tr).textContent = rp(t); });
    const pkp = !!pilihan()?.pkp; $('#wadah-ppn').hidden = !pkp;
    const dpp = dppDari(total, pkp ? $('#k-ppn').value : 0);
    $('#k-total').innerHTML = `Total ${rp(total)}${pkp ? `<br><span class="kecil">DPP ${rp(dpp)} + PPN ${rp(total - dpp)}</span>` : ''}`;
    const acuan = Number(k.nilai_hps || k.nilai_perkiraan);
    const setahun = total + belanja.filter(b => b.penyedia_id === $('#k-penyedia').value).reduce((t, b) => t + Number(b.nilai_total), 0);
    const semua = total + belanja.reduce((t, b) => t + Number(b.nilai_total), 0), pagu = Number(k.mata_anggaran.pagu);
    $('#k-ingat').innerHTML = (pagu && semua > pagu ? `<div class="notis merah">Seluruh pesanan pada mata anggaran ini menjadi ${rp(semua)}, melebihi pagu ${rp(pagu)}.</div>` : '')
      + ($('#k-penyedia').value && setahun > 2e8 ? `<div class="notis kuning">Belanja mata anggaran ini ke penyedia yang sama menjadi ${rp(setahun)} setahun, melewati Rp200 juta. PPK dan PP perlu menilai dugaan pemecahan paket.</div>` : '')
      + (total > acuan ? `<div class="notis kuning">Total melebihi ${k.nilai_hps ? 'HPS' : 'nilai perkiraan'} ${rp(acuan)}. Negosiasikan harga atau minta PPK meninjau lebih dulu.</div>` : '');
  };
  $('#buat-pesanan').oninput = hitung; $('#buat-pesanan').onchange = hitung; hitung();
  tekan($('#k-simpan'), async () => {
    const d = { penyedia_id: $('#k-penyedia').value, batas_selesai: $('#k-batas').value || null, alamat_kirim: $('#k-alamat').value, tautan_berkas: $('#k-tautan').value,
      ppn_persen: pilihan()?.pkp ? Number($('#k-ppn').value || 0) : 0, item: baris().filter(x => x.jumlah > 0) };
    if (!d.penyedia_id) return pesan('Pilih penyedia.', true);
    if (!d.batas_selesai) return pesan('Isi batas selesai.', true);
    if (luar) { d.nomor = $('#k-nomor').value; d.tanggal = $('#k-tanggal').value || null; }
    if (!confirm(`${bentuk === 'surat_pesanan' ? 'Terbitkan Surat Pesanan' : 'Simpan ' + NAMA_BENTUK[bentuk]} kepada ${pilihan().nama}?${luar ? '' : ' Nomor dan tanggal hari ini langsung terpakai.'}`)) return;
    await rpc('buat_kontrak', { p_paket: k.id, p_data: d });
    setNotis(`${esc(NAMA_BENTUK[bentuk])} untuk <b>${esc(pilihan().nama)}</b> tersimpan.`); ulang();
  });
}

const satu = x => Array.isArray(x) ? x[0] : x;
function sisaTerima(c) {
  const baik = {};
  c.pemeriksaan.filter(x => ['sesuai', 'diterima'].includes(x.status)).forEach(x => x.pemeriksaan_item.forEach(i => { baik[i.kontrak_item_id] = (baik[i.kontrak_item_id] || 0) + Number(i.jumlah_baik); }));
  return ki => Number(ki.jumlah) - (baik[ki.id] || 0);
}
function kartuKontrak(c, item, w) {
  const nm = id => item.find(i => i.id === id) || {};
  const NM = { berjalan: ['kuning', 'Menunggu barang'], diterima: ['hijau', 'Barang diterima'], selesai: ['hijau', 'Selesai'] }[c.status];
  const surat = c.surat.slice().sort((a, b) => a.tanggal < b.tanggal ? -1 : a.tanggal > b.tanggal ? 1 : a.nomor.localeCompare(b.nomor, 'id', { numeric: true }));
  const berjalan = c.status === 'berjalan', perluBA = ['ba', 'bast'].includes(w.serah_terima);
  const periksa = c.pemeriksaan.slice().sort((a, b) => a.urut - b.urut), akhir = periksa[periksa.length - 1];
  const nilai = satu(c.penilaian_kinerja);
  const bolehBatal = s => s.status === 'terbit' && !s.ttd_basah_pada && (punya('ppk') || (s.jenis === 'surat_pesanan' && punya('pp')));
  const belumTtd = w.belum ? `<div class="notis kuning">Belum bisa diterbitkan. Surat berikut belum dicatat bertanda tangan basah: <b>${esc(w.belum)}</b>. ${punya('pengadministrasi') || punya('admin') ? '<a href="#/ttd">Catat di sini</a>.' : 'Hubungi Pengadministrasi.'}</div>` : '';
  const langkah = [];
  if (berjalan && perluBA && !c.permohonan_nomor && ['pengadministrasi', 'ppk', 'pp'].some(punya)) langkah.push(`<h4>Surat permohonan serah terima dari penyedia</h4>
    <p class="kecil">Catat surat dari penyedia sebelum barang diperiksa. <a href="#/contoh/${c.id}">Cetak contoh surat untuk penyedia</a></p>
    <div class="grid"><label>Nomor surat<input data-e="pm-nomor"></label><label>Tanggal surat<input data-e="pm-tanggal" type="date" min="${c.tanggal}" max="${isoHariIni()}" value="${isoHariIni()}"></label></div><button data-e="pm">Catat permohonan</button>`);
  else if (berjalan && perluBA && !c.permohonan_nomor) langkah.push('<p class="kecil">Menunggu surat permohonan serah terima dari penyedia dicatat Pengadministrasi.</p>');
  if (berjalan && perluBA && c.permohonan_nomor && (!akhir || ['diisi', 'tidak_sesuai', 'diterima'].includes(akhir.status))) {
    const ubah = akhir?.status === 'diisi' ? akhir : null, st = sisaTerima(c);
    if (punya('pemeriksa')) langkah.push(`${ubah ? `<p class="tanda-simpan">✓ Hasil pemeriksaan ke-${ubah.urut} sudah disimpan <span class="kecil">menunggu PPK menetapkan</span></p><details class="lipat"><summary>Ubah hasil pemeriksaan</summary>` : ''}<h4>${ubah ? 'Ubah hasil pemeriksaan ke-' + ubah.urut : 'Pemeriksaan barang' + (periksa.length ? ' ke-' + (periksa.length + 1) : '')} <span class="untuk">Tim Pemeriksa</span></h4>
      <div class="grid"><label>Tanggal periksa<input data-e="pr-tanggal" type="date" min="${c.tanggal}" max="${isoHariIni()}" value="${ubah?.tanggal_periksa || isoHariIni()}"></label></div>
      <table class="tabel-kartu"><thead><tr><th>Barang</th><th class="angka">Belum diterima</th><th>Baik</th><th>Tidak baik</th><th>Kedaluwarsa terdekat</th><th>Catatan</th></tr></thead><tbody>${c.kontrak_item.filter(x => st(x) > 0).map(x => {
        const i = nm(x.item_id), lama = ubah?.pemeriksaan_item.find(z => z.kontrak_item_id === x.id);
        return `<tr data-ki="${x.id}"><td data-label="Barang">${esc(i.nama)}<br><span class="kecil">${esc(i.spesifikasi)}${i.formulir?.unit ? ' · ' + esc(i.formulir.unit.nama) : ''}</span></td><td class="angka" data-label="Belum diterima">${angka(st(x))} ${esc(i.satuan)}</td>
          <td data-label="Baik"><input class="b" type="number" step="any" min="0" max="${st(x)}" value="${ubah ? Number(lama?.jumlah_baik || 0) : st(x)}" aria-label="Jumlah baik ${esc(i.nama)}"></td><td data-label="Tidak baik"><input class="tb" type="number" step="any" min="0" value="${Number(lama?.jumlah_tidak_baik || 0)}" aria-label="Jumlah tidak baik ${esc(i.nama)}"></td>
          <td data-label="Kedaluwarsa"><input class="kd" type="date" value="${lama?.kedaluwarsa || ''}" aria-label="Kedaluwarsa ${esc(i.nama)}"></td><td data-label="Catatan"><input class="ct" value="${esc(lama?.catatan)}" aria-label="Catatan ${esc(i.nama)}"></td></tr>`; }).join('')}</tbody></table>
      <p class="kecil">Barang yang belum datang diisi 0. Sisanya diperiksa saat kiriman berikutnya.</p><label>Catatan umum<input data-e="pr-catatan" value="${esc(ubah?.catatan)}"></label><button data-e="pr">Simpan hasil pemeriksaan</button>${ubah ? '</details>' : ''}`);
    else if (!ubah) langkah.push('<p class="kecil">Menunggu pemeriksaan barang oleh Tim Pemeriksa.</p>');
  }
  if (akhir?.status === 'diisi') langkah.push(punya('ppk') ? `<h4>Penetapan hasil pemeriksaan ke-${akhir.urut} <span class="untuk">PPK</span></h4><p class="kecil">${w.serah_terima === 'ba' ? 'BAHP terbit dengan nomor dan tanggal hari ini.' : 'Belanja ini tidak memerlukan BAHP. Hasil cukup dicatat.'}</p>
    ${akhir.pemeriksaan_item.some(i => Number(i.jumlah_tidak_baik) > 0) ? '' : '<button class="besar" data-e="sesuai">Sesuai</button>'}
    <div class="baris-tombol"><label>Batas perbaikan oleh penyedia<input type="date" data-e="batas-perbaikan" min="${isoHariIni()}"></label><button class="bahaya" data-e="tidak">Tidak sesuai</button></div>` : '<p class="kecil">Menunggu PPK menetapkan hasil pemeriksaan.</p>');
  if (akhir?.status === 'sesuai') langkah.push(punya('ppk') ? `<h4>BAST <span class="untuk">PPK</span></h4>${belumTtd}
    ${c.bentuk === 'inaproc' ? `<div class="grid"><label>Nomor BAST INAPROC<input data-e="b-nomor"></label><label>Tanggal<input data-e="b-tanggal" type="date" min="${akhir.tanggal_periksa}" max="${isoHariIni()}"></label><label>Tautan berkas<input data-e="b-tautan" placeholder="https://…"></label></div>` : ''}
    <button class="besar" data-e="bast" ${w.belum ? 'disabled' : ''}>${c.bentuk === 'inaproc' ? 'Catat BAST INAPROC' : 'Terbitkan BAST'}</button>` : '<p class="kecil">Menunggu PPK menerbitkan BAST.</p>');
  if (berjalan && !perluBA) langkah.push(punya('ppk') ? `<h4>Serah terima <span class="untuk">PPK</span></h4><p class="kecil">Cukup ${esc(NAMA_SERAH[w.serah_terima].toLowerCase().replace('ppk', 'PPK'))}. Tidak perlu berita acara.</p>${belumTtd}
    <div class="grid"><label>Nomor surat jalan/bukti pembelian<input data-e="s-nomor"></label><label>Tanggal terima<input data-e="s-tanggal" type="date" min="${c.tanggal}" max="${isoHariIni()}" value="${isoHariIni()}"></label><label>Tautan berkas<input data-e="s-tautan" placeholder="https://…"></label></div><button data-e="terima" ${w.belum ? 'disabled' : ''}>Catat serah terima</button>` : '<p class="kecil">Menunggu PPK mencatat serah terima.</p>');
  if (c.status === 'diterima') langkah.push(punya('ppk') ? '<h4>BAPP <span class="untuk">PPK</span></h4><p class="kecil">Seluruh barang sudah diterima.</p><button class="besar" data-e="bapp">Terbitkan BAPP</button>' : '<p class="kecil">Menunggu PPK menerbitkan BAPP.</p>');
  if (c.status !== 'berjalan' && w.modal && !surat.some(s => s.jenis === 'bast_pengurus_barang' && s.status === 'terbit') && ['pengurus_barang', 'pengadministrasi', 'ppk', 'kapus'].some(punya))
    langkah.push('<h4>BAST KPA ke Pengurus Barang</h4><p class="kecil">Diperlukan karena ada barang modal.</p><button data-e="pb">Terbitkan BAST ke Pengurus Barang</button>');
  if (c.status !== 'berjalan' && punya('ppk')) langkah.push(`<details class="lipat" ${nilai ? '' : 'open'}><summary><b>Penilaian kinerja penyedia</b>${nilai ? ` · ${angka(nilai.nilai)} (${predikatKinerja(nilai.nilai)})` : ''}</summary>
    ${ASPEK_KINERJA.map(([a, b], n) => `<div class="grid"><label>${a} (${b}%)<select data-skor="${n}"><option value="">(pilih)</option>${[1, 2, 3].map(x => `<option value="${x}" ${nilai?.skor[n] === x ? 'selected' : ''}>${x} · ${KRITERIA_KINERJA[x]}</option>`).join('')}</select></label><label>Keterangan<input data-ket="${n}" value="${esc(nilai?.keterangan[n])}"></label></div>`).join('')}
    <button data-e="nilai">Simpan penilaian</button> ${nilai ? `<a class="tombol kedua" href="#/nilai/${c.id}">Cetak formulir evaluasi</a>` : ''}</details>`);
  const terlambat = periksa.map(x => {
    const hari = Math.round((new Date(x.tanggal_periksa) - new Date(c.batas_selesai)) / 864e5);
    if (hari <= 0) return '';
    const nil = x.pemeriksaan_item.reduce((t, i) => t + Number(i.jumlah_baik) * Number(c.kontrak_item.find(z => z.id === i.kontrak_item_id)?.harga_satuan || 0), 0);
    return `<div class="notis kuning">Pemeriksaan ke-${x.urut} terlambat ${hari} hari dari batas selesai. Perkiraan denda 1/1000 per hari dari nilai sebelum PPN: <b>${rp(Math.round(dppDari(nil, c.ppn_persen) * hari / 1000))}</b>. PPK yang menetapkan.</div>`; }).join('');
  const STATUS_PR = { diisi: ['kuning', 'menunggu PPK'], sesuai: ['hijau', 'sesuai'], tidak_sesuai: ['merah', 'tidak sesuai'], diterima: ['hijau', 'diterima'] };
  const bisaBetul = punya('ppk') && (c.terima_tanggal || (akhir && ((akhir.status === 'diterima' && c.bentuk === 'inaproc') || ['sesuai', 'tidak_sesuai'].includes(akhir.status)) && !surat.some(s => s.pemeriksaan_id === akhir.id && s.jenis === 'bahp' && s.status === 'terbit' && akhir.status !== 'diterima')))
    && !surat.some(s => ['bapp', 'bast_pengurus_barang'].includes(s.jenis) && s.status === 'terbit');
  return `<div data-kontrak="${c.id}">${kotak(`${esc(NAMA_BENTUK[c.bentuk])} ${esc(c.nomor)} <span class="label ${NM[0]}">${NM[1]}</span>`, `
    <dl class="data"><div><dt>Penyedia</dt><dd>${esc(c.penyedia.nama)}</dd></div><div><dt>Nilai (termasuk pajak)</dt><dd>${rp(c.nilai_total)}${Number(c.nilai_ppn) ? `<br><span class="kecil">termasuk PPN ${rp(c.nilai_ppn)}</span>` : ''}</dd></div>
    <div><dt>Tanggal dan batas selesai</dt><dd>${tgl(c.tanggal)} s.d. ${tgl(c.batas_selesai)}</dd></div><div><dt>Dokumen yang diperlukan</dt><dd>${esc(NAMA_SERAH[w.serah_terima])}${w.bapp ? ', lalu BAPP' : ''}${w.modal ? ', BAST ke Pengurus Barang' : ''}</dd></div>
    ${c.permohonan_nomor ? `<div><dt>Permohonan penyedia</dt><dd>${esc(c.permohonan_nomor)}, ${tgl(c.permohonan_tanggal)}</dd></div>` : ''}${c.terima_nomor ? `<div><dt>Surat jalan/bukti</dt><dd>${esc(c.terima_nomor)}, ${tgl(c.terima_tanggal)} ${buka(c.terima_tautan)}</dd></div>` : ''}${buka(c.tautan_berkas) ? `<div><dt>Berkas</dt><dd>${buka(c.tautan_berkas)}</dd></div>` : ''}</dl>
    <details class="lipat"><summary class="kecil">Rincian ${c.kontrak_item.length} barang</summary><div class="tabel-gulir"><table><tr><th>Barang</th><th class="angka">Jumlah</th><th class="angka">Harga akhir</th><th class="angka">Total</th></tr>${c.kontrak_item.map(x => { const i = nm(x.item_id); return `<tr><td>${esc(i.nama)}</td><td class="angka">${angka(x.jumlah)} ${esc(i.satuan)}</td><td class="angka">${rp(x.harga_satuan)}</td><td class="angka">${rp(x.jumlah * x.harga_satuan)}</td></tr>`; }).join('')}</table></div></details>
    ${periksa.length ? `<ul class="riwayat">${periksa.map(x => `<li><b>Pemeriksaan ke-${x.urut}</b>, ${tgl(x.tanggal_periksa)} oleh ${esc(x.pemeriksa?.nama)} <span class="label ${STATUS_PR[x.status][0]}">${STATUS_PR[x.status][1]}</span>${x.bast_nomor ? ` · BAST ${esc(x.bast_nomor)} ${buka(x.bast_tautan)}` : ''}${x.batas_perbaikan ? ` · perbaikan paling lambat ${tgl(x.batas_perbaikan)}` : ''}
      <br><span class="kecil">${x.pemeriksaan_item.map(i => `${esc(nm(c.kontrak_item.find(z => z.id === i.kontrak_item_id)?.item_id).nama)}: baik ${angka(i.jumlah_baik)}${Number(i.jumlah_tidak_baik) ? `, tidak baik ${angka(i.jumlah_tidak_baik)} (${esc(i.catatan)})` : ''}`).join('; ')}</span></li>`).join('')}</ul>` : ''}
    ${terlambat}
    ${surat.length ? `<div class="tabel-gulir"><table><tr><th>Dokumen</th><th>Nomor</th><th></th></tr>${surat.map(s => `<tr><td>${esc(NAMA_SURAT[s.jenis])}</td><td>${esc(s.nomor)}${s.status === 'batal' ? ` <span class="label merah">batal</span><br><span class="kecil">${esc(s.alasan_batal)}</span>` : ''}</td>
      <td>${s.sumber === 'luar' ? '' : `<a class="tombol kecil-tombol" href="#/s/${s.id}">Lihat & cetak</a>`}${bolehBatal(s) ? ` <button class="kedua-bahaya kecil-tombol" data-batal-dok="${s.id}" data-nomor="${esc(s.nomor)}">Batalkan</button>` : ''}</td></tr>`).join('')}</table></div>` : ''}
    ${langkah.join('')}
    <div class="baris-tombol">${c.bentuk === 'inaproc' && berjalan && !periksa.some(x => x.status !== 'diisi') && punya('ppk') ? '<button class="kedua-bahaya kecil-tombol" data-e="batal-kontrak">Batalkan pesanan ini</button>' : ''}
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
  jalan('pm', 'catat_permohonan', () => ({ p_kontrak: c.id, p_nomor: v('pm-nomor'), p_tanggal: v('pm-tanggal') }), 'Surat permohonan tercatat. Tim Pemeriksa dapat memeriksa barang.');
  jalan('pr', 'isi_pemeriksaan', () => ({ p_kontrak: c.id, p_data: { tanggal_periksa: v('pr-tanggal'), catatan: v('pr-catatan'),
    item: [...kartu.querySelectorAll('[data-ki]')].map(tr => ({ kontrak_item_id: tr.dataset.ki, jumlah_baik: Number($('.b', tr).value), jumlah_tidak_baik: Number($('.tb', tr).value), kedaluwarsa: $('.kd', tr).value, catatan: $('.ct', tr).value })) } }), 'Hasil pemeriksaan tersimpan. Menunggu penetapan PPK.');
  jalan('sesuai', 'putuskan_pemeriksaan', { p_pemeriksaan: akhir?.id, p_sesuai: true }, w.serah_terima === 'ba' ? 'BAHP terbit.' : 'Hasil pemeriksaan ditetapkan sesuai.', 'Tetapkan hasil pemeriksaan SESUAI?');
  jalan('tidak', 'putuskan_pemeriksaan', () => ({ p_pemeriksaan: akhir?.id, p_sesuai: false, p_batas_perbaikan: v('batas-perbaikan') }), 'Hasil ditetapkan tidak sesuai. Tim Pemeriksa memeriksa lagi setelah penyedia memperbaiki.', 'Tetapkan hasil pemeriksaan TIDAK SESUAI?');
  jalan('bast', 'terbitkan_bast', () => ({ p_pemeriksaan: akhir?.id, p_luar: c.bentuk === 'inaproc' ? { nomor: v('b-nomor'), tanggal: v('b-tanggal'), tautan: v('b-tautan') } : null }), c.bentuk === 'inaproc' ? 'BAST INAPROC tercatat.' : 'BAST terbit.', c.bentuk === 'inaproc' ? null : 'Terbitkan BAST dengan nomor dan tanggal hari ini?');
  jalan('terima', 'catat_terima_sederhana', () => ({ p_kontrak: c.id, p_nomor: v('s-nomor'), p_tanggal: v('s-tanggal'), p_tautan: v('s-tautan') }), 'Serah terima tercatat.');
  jalan('bapp', 'terbitkan_bapp', { p_kontrak: c.id }, 'BAPP terbit.', 'Terbitkan BAPP dengan nomor dan tanggal hari ini?');
  jalan('pb', 'terbitkan_bast_pengurus', { p_kontrak: c.id }, 'BAST KPA ke Pengurus Barang terbit.', 'Terbitkan BAST ke Pengurus Barang dengan nomor dan tanggal hari ini?');
  tekan(e('nilai'), async () => {
    const skor = [0, 1, 2, 3].map(n => Number($(`[data-skor="${n}"]`, kartu).value)); if (skor.some(x => !x)) return pesan('Pilih skor keempat aspek.', true);
    const n = await rpc('isi_penilaian_kinerja', { p_kontrak: c.id, p_skor: skor, p_keterangan: [0, 1, 2, 3].map(x => $(`[data-ket="${x}"]`, kartu).value) });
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
  const asal = await q(sb.from('paket').select('id,nomor_paket,nama_paket').eq('gabungan_ke', k.id).order('nomor_paket'));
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
    <p class="kecil">Permintaan dengan mata anggaran yang sama digabung menjadi satu surat ke PP. Yang disetujui Kapus sampai Rabu dikirim hari Kamis, atau hari kerja berikutnya bila libur. Permintaan mendesak tidak ikut dan langsung diproses sendiri.</p>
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
// Dua kolom tanda tangan yang tidak terpisah halaman
const duaTtd = (kiri, kanan) => { const kolom = x => `<td>${x.atas}<br>${x.materai ? '<br><br><span class="kecil-cetak">meterai Rp10.000</span><br><br><br>' : '<br><br><br><br>'}<b><u>${esc(x.nama || '……………………')}</u></b><br>${x.bawah}</td>`;
  return `<table class="tanpa-garis dua-ttd"><tr>${kolom(kiri)}${kolom(kanan)}</tr></table>`; };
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
      <li>Pekerjaan dimulai tanggal ${tgl(k.tanggal)} dan harus sudah selesai serta diterima paling lambat tanggal ${tgl(k.batas_selesai)} (${hari} hari kalender), dikirimkan ke alamat ${esc(k.alamat_kirim)}.</li>
      <li>Pembayaran dilakukan sekaligus setelah penyedia menyerahkan seluruh barang/jasa sesuai dengan surat pesanan ini, yang dinyatakan dalam kuitansi bermeterai cukup.</li>
      <li>Setiap hari keterlambatan penyelesaian pekerjaan dikenakan denda sebesar 1/1000 (satu per seribu) dari nilai pekerjaan yang belum diselesaikan sebelum PPN.</li></ol>
      <p>Demikian surat pesanan ini disampaikan, atas kerja samanya kami ucapkan terima kasih.</p>${ttd(`Jakarta, ${tgl(s.tanggal)}<br>Pejabat Pengadaan`, d.pp)}` };
  }
  if (s.jenis === 'bahp') {
    const tanda = duaTtd({ atas: 'Pejabat Pembuat Komitmen<br>Puskesmas Menteng', nama: d.ppk?.nama, bawah: nip(d.ppk) }, ttdPenyedia('Pihak Penyedia'));
    const kurang = (x.item || []).filter(i => Number(i.tidak_baik) > 0);
    return { badan: `${kepala('BERITA ACARA HASIL PEMERIKSAAN (BAHP)')}
      <p>${kataTanggal(s.tanggal)}, kami yang bertanda tangan di bawah ini selaku Pejabat Pembuat Komitmen (PPK), berdasarkan Surat Keputusan Kepala Dinas Kesehatan Provinsi Daerah Khusus Ibukota Jakarta Nomor ${esc(d.sk_ppk || '……………')} tentang Penetapan PPK, Pejabat Pengadaan, dan PPTK Puskesmas Menteng Tahun Anggaran ${esc(d.anggaran?.tahun)} serta Keputusan Kepala Puskesmas Menteng Nomor ${esc(d.sk_tim || '……………')} tentang Tim Pengadaan Barang/Jasa Tahun Anggaran ${esc(d.anggaran?.tahun)}, menetapkan hasil pemeriksaan pekerjaan berikut:</p>
      <table class="tanpa-garis identitas"><tr><td>Pekerjaan</td><td>: ${pekerjaan}</td></tr><tr><td>Lokasi</td><td>: Puskesmas Menteng</td></tr><tr><td>Nomor RBA</td><td>: ${esc(d.anggaran?.no_rba)}</td></tr><tr><td>Nomor kontrak</td><td>: ${dasarSp}</td></tr><tr><td>Penyedia</td><td>: ${esc(y.nama)}</td></tr><tr><td>Diperiksa oleh</td><td>: ${esc(x.pemeriksa?.nama)} (Tim Pemeriksa), ${tgl(x.tanggal)}</td></tr></table>
      <p>Dengan metode dan cara kerja pemeriksaan:</p><ol><li>Pengukuran terhadap hasil pekerjaan yang dapat terlihat dan terukur.</li><li>Pemeriksaan tidak difasilitasi pengujian laboratorium, sehingga mutu diperiksa dengan menyamakan barang dengan spesifikasi dan memperhatikan tanggal kedaluwarsa.</li><li>Pemeriksaan menggunakan sarana dan prasarana yang disiapkan PA/KPA/PPK.</li></ol>
      <p>Berdasarkan hasil pemeriksaan tersebut diperoleh kesimpulan:</p>
      ${x.sesuai ? '<p><b>SESUAI</b>. Barang/jasa pada lampiran memenuhi ketentuan kontrak dan dapat dilanjutkan ke serah terima.</p>' : `<p><b>TIDAK SESUAI</b>, karena terdapat bagian pekerjaan yang belum memenuhi ketentuan kontrak, yaitu:</p><ol>${kurang.map(i => `<li>${esc(i.nama)}: ${angka(i.tidak_baik)} ${esc(i.satuan)}, ${esc(i.catatan)}</li>`).join('') || `<li>${esc(x.catatan || '………………')}</li>`}</ol><p>Pekerjaan belum dapat diterima. Penyedia wajib memperbaiki atau mengganti paling lambat tanggal ${tgl(x.batas_perbaikan)}.</p>`}
      ${x.catatan && x.sesuai ? `<p>Catatan: ${esc(x.catatan)}</p>` : ''}<p>Demikian berita acara ini dibuat untuk dipergunakan sebagaimana mestinya.</p>${tanda}`,
      lampiran: lampiran('LAMPIRAN BERITA ACARA HASIL PEMERIKSAAN', `<table class="rincian"><tr><th>No</th><th>Nama Barang</th><th>Spesifikasi</th><th>Dipesan</th><th>Diperiksa, baik</th><th>Tidak baik</th><th>Kedaluwarsa</th><th>Catatan</th></tr>${(x.item || []).map((i, n) => `<tr><td class="tengah">${n + 1}</td><td>${esc(i.nama)}</td><td>${esc(i.spesifikasi)}</td><td class="angka">${angka(i.dipesan)} ${esc(i.satuan)}</td><td class="angka">${angka(i.baik)}</td><td class="angka">${angka(i.tidak_baik)}</td><td>${i.kedaluwarsa ? tgl(i.kedaluwarsa) : '-'}</td><td>${esc(i.catatan || '-')}</td></tr>`).join('')}</table>${tanda}`) };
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
async function ambilKontrak(id) { return (await q(sb.from('kontrak').select('*, penyedia(*), penilaian_kinerja(*, penilai:pegawai(nama,nip)), paket(nomor_paket,nama_paket,mata_anggaran(pekerjaan,tahun))').eq('id', id)))[0]; }

// Contoh surat dari penyedia: dicetak penyedia di atas kop usahanya sendiri
async function cetakContohPermohonan(id) {
  const c = await ambilKontrak(id); if (!c) { $('#isi').innerHTML = '<p>Pesanan tidak ditemukan.</p>'; return; }
  const p = esc(c.paket.mata_anggaran.pekerjaan);
  $('#isi').innerHTML = `${bilahCetak('Contoh surat permohonan penyedia', c.paket_id, '<p class="kecil">Kirim ke penyedia sebagai contoh. Penyedia mengisi nomor suratnya sendiri dan mencetaknya dengan kop usaha.</p>')}
    <div class="surat"><p class="tengah">[Kop penyedia]</p><table class="tanpa-garis"><tr><td style="width:60%">Nomor : ………………<br>Lampiran : ………………<br>Perihal : Permohonan Penerimaan Hasil Pekerjaan ${p}</td><td>Jakarta, ………………<br><br>Kepada Yth.<br>Pejabat Pembuat Komitmen<br>Puskesmas Menteng Tahun Anggaran ${esc(c.paket.mata_anggaran.tahun)}<br>di Jakarta Pusat</td></tr></table>
    <p>Sehubungan dengan ${esc(NAMA_BENTUK[c.bentuk])} ${p} Nomor ${esc(c.nomor)} tanggal ${tgl(c.tanggal)}, dengan ini kami mengajukan permohonan penerimaan hasil pekerjaan kepada Pejabat Pembuat Komitmen Puskesmas Menteng.</p>
    <p>Penyelesaian pekerjaan ini sudah memperhatikan ketentuan dan persyaratan yang tercantum dalam dokumen pengadaan.</p><p>Demikian kami sampaikan, atas perhatiannya kami ucapkan terima kasih.</p>
    <div class="ttd">${esc(c.penyedia.nama)}<br><br><br><br><br><b><u>${esc(c.penyedia.pemilik)}</u></b><br>${esc(c.penyedia.jabatan_pemilik)}</div></div>`;
}
async function cetakPenilaian(id) {
  const c = await ambilKontrak(id), n = satu(c?.penilaian_kinerja); if (!n) { $('#isi').innerHTML = '<p>Penilaian belum diisi atau hanya dapat dilihat pejabat pengadaan.</p>'; return; }
  $('#isi').innerHTML = `${bilahCetak('Formulir evaluasi kinerja', c.paket_id)}<div class="surat">${KOP}<p class="tengah"><b>FORMULIR EVALUASI KINERJA<br>${esc(c.penyedia.nama.toUpperCase())}</b></p>
    <table class="tanpa-garis identitas"><tr><td>Pekerjaan</td><td>: ${esc(c.paket.mata_anggaran.pekerjaan)}</td></tr><tr><td>Nomor kontrak</td><td>: ${esc(NAMA_BENTUK[c.bentuk])} ${esc(c.nomor)}, ${tgl(c.tanggal)}</td></tr></table>
    <table class="rincian"><tr><th>No</th><th>Aspek</th><th>Bobot</th><th>Skor (1/2/3)</th><th>Kriteria</th><th>Keterangan</th><th>Nilai</th></tr>${ASPEK_KINERJA.map(([a, b], i) => `<tr><td class="tengah">${i + 1}</td><td>${a}</td><td class="tengah">${b}%</td><td class="tengah">${n.skor[i]}</td><td>${KRITERIA_KINERJA[n.skor[i]]}</td><td>${esc(n.keterangan[i])}</td><td class="angka">${angka(b * n.skor[i] / 100)}</td></tr>`).join('')}
    <tr><td colspan="6"><b>Nilai akhir evaluasi</b></td><td class="angka"><b>${angka(n.nilai)}<br>(${predikatKinerja(n.nilai)})</b></td></tr></table>
    <p class="kecil-cetak">Keterangan nilai: 0 = Buruk; 1 sampai kurang dari 2 = Cukup; 2 sampai kurang dari 3 = Baik; 3 = Sangat Baik.</p>
    <div class="ttd">Jakarta, ${tgl(n.tanggal)}<br>Pejabat Pembuat Komitmen<br><br><br><br><br><b><u>${esc(n.penilai?.nama)}</u></b><br>${nip(n.penilai)}</div></div>`;
}
async function cetakPembagian(id) {
  const [k, item] = await Promise.all([q(sb.from('paket').select('id,nomor_paket,nama_paket').eq('id', id)), q(sb.from('formulir_item').select('nama,spesifikasi,satuan,jumlah_disetujui,urut,formulir(nomor,unit(nama))').eq('paket_id', id).order('urut'))]);
  if (!k[0]) { $('#isi').innerHTML = '<p>Paket tidak ditemukan.</p>'; return; }
  const unit = new Map(); item.forEach(i => { const u = i.formulir.unit.nama + '|' + i.formulir.nomor; unit.set(u, [...(unit.get(u) || []), i]); });
  $('#isi').innerHTML = `${bilahCetak('Daftar pembagian barang per unit', id)}<div class="surat">${KOP}<p class="tengah"><b>DAFTAR PEMBAGIAN BARANG PER UNIT</b><br>${esc(k[0].nama_paket)}</p>
    <table class="rincian"><tr><th>Unit dan formulir</th><th>Barang</th><th>Jumlah disetujui</th><th style="width:75px">Diterima</th><th style="width:130px">Nama, tanggal, tanda tangan</th></tr>${[...unit.entries()].sort().map(([u, d]) => { const [nama, nomor] = u.split('|'); return d.map((i, n) => `<tr>${n ? '' : `<td rowspan="${d.length}"><b>${esc(nama)}</b><br>${esc(nomor)}</td>`}<td>${esc(i.nama)}${i.spesifikasi ? `<br><span class="kecil-cetak">${esc(i.spesifikasi)}</span>` : ''}</td><td class="angka">${angka(i.jumlah_disetujui)} ${esc(i.satuan)}</td><td></td>${n ? '' : `<td rowspan="${d.length}" style="height:1.6cm"></td>`}</tr>`).join(''); }).join('')}</table>
    <div class="ttd">Pengurus Barang<br><br><br><br><br>……………………………<br>NIP ……………………</div></div>`;
}
