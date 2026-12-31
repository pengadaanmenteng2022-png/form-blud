/* Survei harga: mengisi baris dari salinan halaman produk (INAPROC, Tokopedia, Shopee, dan toko lain) serta menjaga isian yang belum disimpan
   (versi 25, 31 Des 2026; masukan No. 81-82). Isi salinan hanya dibaca di peramban, tidak dikirim atau disimpan. Dimuat sebelum anggaran-hps.js.
   Yang tidak terbaca pasti dibiarkan kosong; harga yang meragukan ditawarkan sebagai pilihan. */
'use strict';

const jadiSlug = t => String(t || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// Alamat produk biasanya memuat nama toko dan nama produk, misalnya katalog.inaproc.id/<penyedia>/<produk>
function uraiTautan(teks) {
  let u; try { u = new URL(String(teks || '').trim()); } catch (e) { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const host = u.hostname.toLowerCase().replace(/^(www|m)\./, ''), p = u.pathname.split('/').filter(Boolean).map(x => { try { return decodeURIComponent(x); } catch (e) { return x; } }), o = { url: u.href, host, sumber: /(^|\.)inaproc\.id$/.test(host) ? 'inaproc' : 'lain', toko: '', produk: '' };
  if ((/(^|\.)inaproc\.id$|(^|\.)tokopedia\.com$/.test(host)) && p.length === 2) [o.toko, o.produk] = p;
  else if (/(^|\.)shopee\./.test(host)) o.produk = (p[p.length - 1] || '').replace(/-i\.\d+\.\d+.*$/, '');
  else if (/(^|\.)lazada\./.test(host)) o.produk = (p[1] || '').replace(/-i\d+.*$|\.html$/, '');
  else if (/(^|\.)blibli\.com$/.test(host)) o.produk = p[0] === 'p' ? p[1] || '' : '';
  else o.produk = (p[p.length - 1] || '').replace(/\.(html?|aspx|php)$/i, '');
  o.produk = o.produk.replace(/-\d{12,}$/, '');
  return o;
}
const cocokSlug = (teks, slug) => { // 1 = semua kata sama
  const a = new Set(jadiSlug(teks).split('-').filter(Boolean)), b = new Set(jadiSlug(slug).split('-').filter(Boolean)); if (!a.size || b.size < 2) return 0;
  const n = [...a].filter(x => b.has(x)).length; return Math.min(n / a.size, n / b.size);
};
const RE_RP = /Rp\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?(?![\d.,]*\s*(?:rb|ribu|jt|juta|k)\b)/gi;
const nilaiRp = t => [...String(t).matchAll(RE_RP)].map(m => Number(m[1].replace(/\./g, ''))).filter(n => n > 0);
const BUKAN_HARGA = /ongkir|ongkos|pengiriman|kirim|cashback|voucher|kupon|cicil|subtotal|total|hemat|belanja|potongan|promo|biaya|asuransi|proteksi|saldo|poin|koin|grosir|\/\s*bln|per bulan/i;
const AKHIR_PRODUK = /^(deskripsi( produk| barang)?|spesifikasi( produk)?|ulasan( pembeli| produk)?|penilaian produk|produk (lain|serupa|terkait|sejenis|rekomendasi)\b.*|lainnya di toko.*|rekomendasi.*|kamu mungkin.*|anda mungkin.*|pilihan lain.*|mungkin anda.*)$/i;

function bacaHalamanProduk(teks, html, tautan) {
  const lama = String(teks || '').replace(/\u00a0/g, ' ').replace(/\bRp\s*\n+\s*(?=\d)/g, 'Rp'), baris = lama.split(/\r?\n|\t/).map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const dok = html ? new DOMParser().parseFromString(html, 'text/html') : null, rapi = e => e.textContent.replace(/\s+/g, ' ').trim(), u = uraiTautan(tautan);
  const o = { sumber: '', produk: '', penyedia: '', harga: null, pilihan: [], catatan: [] };
  const jalan = dok ? [...dok.querySelectorAll('a[href]')].map(a => { try { const x = new URL(a.getAttribute('href')); return { host: x.hostname.toLowerCase().replace(/^(www|m)\./, ''), p: x.pathname.split('/').filter(Boolean), t: rapi(a) }; } catch (e) { return null; } }).filter(Boolean) : [];

  // Sumber: dari tautan, atau dari alamat tautan yang ikut tersalin
  if (u) o.sumber = u.sumber;
  else if (jalan.length) { const h = new Map(); jalan.forEach(x => h.set(x.host, (h.get(x.host) || 0) + 1)); const [host, n] = [...h].sort((a, b) => b[1] - a[1])[0]; if (n * 2 > jalan.length) o.sumber = /(^|\.)inaproc\.id$/.test(host) ? 'inaproc' : 'lain'; }

  // Nama produk: judul halaman, atau baris yang sama dengan nama di tautan
  const judul = dok ? [...new Set([...dok.querySelectorAll('h1')].map(rapi).filter(t => t.length > 3))] : [];
  if (u?.produk) {
    const calon = [...judul, ...baris].filter(t => t.length <= 300).map(t => ({ t, s: cocokSlug(t, u.produk) })).filter(x => x.s >= 0.75).sort((a, b) => b.s - a.s);
    if (calon.length) o.produk = calon[0].t;
    else if (judul.length === 1 && cocokSlug(judul[0], u.produk) >= 0.4) o.produk = judul[0];
    else if (judul.length || cocokSlug(baris.join(' '), u.produk) < 0.01) o.catatan.push('Isi salinan sepertinya bukan dari tautan ini. Periksa lagi.');
  } else if (judul.length === 1) o.produk = judul[0];
  o.produk = o.produk.slice(0, 300);

  // Penyedia: tautan toko, nama toko di alamat produk, atau keterangan yang jelas di halaman
  const bersih = t => t && t.length <= 200 && !/^((chat|follow|ikuti|kunjungi|lihat|online|aktif)\b.{0,20}|toko|penyedia|beranda|home)$/i.test(t) && !/Rp\s?\d/.test(t) ? t : '';
  if (u?.toko) o.penyedia = bersih(jalan.find(x => x.host === u.host && x.p.length === 1 && x.p[0].toLowerCase() === u.toko.toLowerCase() && bersih(x.t))?.t) || bersih(baris.find(t => jadiSlug(t) === jadiSlug(u.toko)) || baris.find(t => jadiSlug(t.replace(/\b(PT|CV|UD|PD)\b\.?/gi, '')) === jadiSlug(u.toko)));
  if (!o.penyedia) baris.some((t, i) => {
    const m = t.match(/^(?:Dijual (?:dan dikirim )?oleh|Nama Penyedia|Penyedia|Nama Toko|Penjual)\s*:?\s*(.*)$/i); if (!m) return false;
    o.penyedia = bersih(m[1] || baris[i + 1] || ''); return !!o.penyedia; });
  if (!o.penyedia) { const i = baris.findIndex((t, n) => n && /^(Aktif|Online) (\d+ \w+|sekarang|kemarin)( (yang )?lalu)?$/i.test(t)); if (i > 0) o.penyedia = bersih(baris[i - 1]); }

  // Harga: hanya bagian produk utama, tanpa harga coret, ongkos kirim, promo, dan produk lain
  const coret = new Set(dok ? [...dok.querySelectorAll('del,s,strike,[style*="line-through"]')].flatMap(e => nilaiRp(e.textContent)) : []);
  const letak = o.produk ? baris.map((t, i) => cocokSlug(t, o.produk) >= 0.75 || t === o.produk ? i : -1).filter(i => i >= 0) : [];
  // Nama bisa muncul lebih dulu di jejak menu, jadi dipakai kemunculan terakhir sebelum harga pertama sesudahnya
  const pertama = baris.findIndex((t, i) => i > (letak[0] ?? -1) && nilaiRp(t).length), mulai = letak.filter(i => i < pertama).pop() ?? letak[0] ?? 0;
  let akhir = baris.findIndex((t, i) => i > Math.max(pertama, mulai) && AKHIR_PRODUK.test(t)); if (akhir < 0) akhir = baris.length;
  const bagian = baris.slice(mulai, akhir), rentang = bagian.some(t => /Rp\s*[\d.]+\s*[-–—]\s*(?:Rp)?\s*\d/i.test(t)), daftar = [];
  bagian.forEach((t, i) => { if (BUKAN_HARGA.test(t) || /^(ongkir|ongkos kirim|subtotal|total|voucher|cashback|hemat|harga grosir).{0,15}$/i.test(bagian[i - 1] || '')) return; nilaiRp(t).forEach(n => { if (!coret.has(n) && !daftar.includes(n)) daftar.push(n); }); });
  let sisa = daftar;
  // Dua harga dengan potongan yang hitungannya tepat: yang lebih tinggi adalah harga sebelum diskon
  if (sisa.length === 2) { const [r, t] = [Math.min(...sisa), Math.max(...sisa)], potong = bagian.flatMap(x => [...x.matchAll(/(\d{1,2})\s?%/g)].map(m => +m[1])); if (potong.some(p => Math.abs((1 - r / t) * 100 - p) < 1)) sisa = [r]; }
  // Tanpa nama produk yang cocok, harganya belum tentu milik produk ini, jadi hanya ditawarkan
  if (sisa.length === 1 && !rentang && o.produk) o.harga = sisa[0]; else o.pilihan = sisa.slice(0, 6);
  const isi = bagian.join('\n');
  if (rentang || /^(pilih )?(varian|variasi)\b/im.test(isi)) o.catatan.push('Produk ini punya varian. Pastikan harganya untuk varian yang sesuai.');
  if (/grosir/i.test(isi)) o.catatan.push('Ada harga grosir. Pastikan harganya sesuai jumlah yang dibeli.');
  if (/belum termasuk (ppn|pajak)|(tidak|tanpa) termasuk (ppn|pajak)|sebelum (ppn|pajak)/i.test(isi)) o.belumPpn = true;
  return o;
}

// ----- kotak tempel di setiap barang -----
const barisKosong = el => !['produk', 'penyedia', 'harga'].some(n => $('.t-' + n, el).value.trim());
function pasangTempel(b, daftar, tambahBaris, berubah) {
  const tombol = $('[data-tempel]', b), kotakT = $('.kotak-tempel', b);
  const barisTujuan = url => { const r = [...daftar.children].filter(barisKosong); return r.find(x => url && $('.t-tautan', x).value.trim() === url) || r.find(x => !$('.t-tautan', x).value.trim()) || (daftar.children.length < 5 ? tambahBaris() : null); };
  tombol.onclick = () => {
    if (!kotakT.hidden) { kotakT.hidden = true; tombol.setAttribute('aria-expanded', 'false'); return; }
    const isiTautan = [...daftar.children].find(x => barisKosong(x) && $('.t-tautan', x).value.trim());
    kotakT.innerHTML = `<label>1. Tautan produk<input type="url" class="tp-tautan" placeholder="https://…" value="${esc(isiTautan ? $('.t-tautan', isiTautan).value.trim() : '')}"></label>
      <label>2. Di halaman produknya tekan Ctrl+A lalu Ctrl+C (Mac: Cmd+A, Cmd+C). Klik kotak ini, lalu tekan Ctrl+V (Mac: Cmd+V).<textarea class="tp-isi" data-ingat="1" rows="2" placeholder="Tempel di sini"></textarea></label><div class="tp-hasil" aria-live="polite"></div>
      <p class="kecil">Bisa untuk INAPROC, Tokopedia, Shopee, dan toko lain. Isi salinan hanya dibaca di perangkat ini dan tidak disimpan. Periksa hasilnya sebelum disimpan.</p>`;
    kotakT.hidden = false; tombol.setAttribute('aria-expanded', 'true');
    const tautan = $('.tp-tautan', kotakT), isi = $('.tp-isi', kotakT), hasil = $('.tp-hasil', kotakT);
    (tautan.value ? isi : tautan).focus();
    const proses = (teks, html) => {
      isi.value = '';
      if (/^https?:\/\/\S+$/i.test(teks.trim())) { tautan.value = teks.trim(); hasil.innerHTML = '<div class="notis kuning">Itu tautannya, dan sudah dipindahkan ke nomor 1. Sekarang salin isi halaman produknya, lalu tempel di nomor 2.</div>'; return; }
      if (!teks.trim()) return;
      const url = tautan.value.trim(); if (url && !uraiTautan(url)) { hasil.innerHTML = '<div class="notis merah">Tautan harus diawali https://</div>'; return; }
      const o = bacaHalamanProduk(teks, html, url);
      if (!o.produk && !o.penyedia && !o.harga && !o.pilihan.length) { hasil.innerHTML = `<div class="notis merah">Data produknya tidak terbaca. ${url ? 'Pastikan yang disalin halaman produknya, bukan hasil pencarian.' : 'Isi dulu tautan produknya, lalu tempel lagi.'}</div>`; return; }
      const el = barisTujuan(url); if (!el) { hasil.innerHTML = '<div class="notis merah">Sudah ada 5 harga. Hapus salah satu dulu.</div>'; return; }
      const isiKolom = (n, v) => { if (v) $('.t-' + n, el).value = v; };
      isiKolom('produk', o.produk); isiKolom('penyedia', o.penyedia); isiKolom('harga', o.harga); isiKolom('tautan', url); isiKolom('sumber', o.sumber); if (o.belumPpn) $('.t-ppn', el).value = 'tidak';
      catatRinci(el); berubah();
      const no = [...daftar.children].indexOf(el) + 1, ada = [o.produk && `nama produk <b>${esc(o.produk)}</b>`, o.penyedia && `penyedia <b>${esc(o.penyedia)}</b>`, o.harga && `harga <b>${rp(o.harga)}</b>`].filter(Boolean), kurang = [!o.produk && 'nama produk', !o.penyedia && 'penyedia', !o.harga && !o.pilihan.length && 'harga', !url && 'tautan', !o.sumber && 'sumber'].filter(Boolean);
      hasil.innerHTML = `<div class="notis ${kurang.length || o.pilihan.length || o.catatan.length ? 'kuning' : 'hijau'}">${ada.length ? `Baris ${no} terisi: ${ada.join(', ')}.` : `Masuk ke baris ${no}.`}${kurang.length ? ` <b>Isi sendiri:</b> ${kurang.join(', ')}.` : ''}
        ${o.pilihan.length ? `<div>${o.pilihan.length > 1 ? 'Ada beberapa harga di halaman itu. Pilih harga satuan yang benar' : 'Harga yang terbaca belum pasti milik produk ini. Klik bila benar'}: ${o.pilihan.map(n => `<button type="button" class="kedua kecil-tombol" data-harga="${n}">${rp(n)}</button>`).join(' ')}</div>` : ''}${o.belumPpn ? '<div>Halaman itu menyebut harga belum termasuk PPN, jadi pajaknya diatur begitu di Rincian.</div>' : ''}${o.catatan.map(c => `<div>${c}</div>`).join('')}</div>`;
      hasil.querySelectorAll('[data-harga]').forEach(x => { x.onclick = () => { if (!el.isConnected) return; $('.t-harga', el).value = x.dataset.harga; x.parentElement.innerHTML = `Harga baris ${no} diisi <b>${rp(x.dataset.harga)}</b>.`; berubah(); simpanDrafKini(b); }; });
      tautan.value = ''; simpanDrafKini(b);
    };
    isi.onpaste = e => { const d = e.clipboardData; if (!d) return; e.preventDefault(); proses(d.getData('text/plain'), d.getData('text/html')); };
    isi.oninput = e => { e.stopPropagation(); if (isi.value.trim().length > 20) proses(isi.value, ''); }; // peramban yang tidak memberi isi salinan lewat peristiwa tempel
    tautan.oninput = e => e.stopPropagation();
  };
}

// ----- isian yang belum disimpan tetap ada setelah halaman dimuat ulang (hanya di tab ini) -----
const kunciDraf = k => `draf-survei:${S.saya.id}:${k}`;
const adaDraf = k => { try { return !!sessionStorage.getItem(kunciDraf(k)); } catch (e) { return false; } };
const hapusDraf = k => { try { sessionStorage.removeItem(kunciDraf(k)); } catch (e) { } };
const simpanDrafKini = el => el.closest('[data-draf]')?.dispatchEvent(new CustomEvent('simpan-draf'));
function pasangDraf(k, wadah, dasar, berubah) {
  const kunci = kunciDraf(k), kolom = () => [...wadah.querySelectorAll('select[id],textarea[id],input[id]')];
  wadah.dataset.draf = k; dasar = JSON.stringify(dasar);
  if (!$('.temuan-barang', wadah)) return;
  let d = null; try { d = JSON.parse(sessionStorage.getItem(kunci)); } catch (e) { }
  if (d && d.dasar !== dasar) { hapusDraf(k); d = null; } // datanya sudah berubah di sistem, jadi isian lama tidak dipakai
  if (d) {
    kolom().forEach(x => { if (d.kolom[x.id] != null) x.value = d.kolom[x.id]; });
    wadah.querySelectorAll('.temuan-barang').forEach(b => { $('.daftar-temuan', b).innerHTML = d.baris.filter(t => t.item_id === b.dataset.item).map(t => barisTemuan(t, b.dataset.acuan)).join(''); b.querySelectorAll('.baris-temuan').forEach(catatRinci); $('[data-tambah-temuan]', b).hidden = b.querySelectorAll('.baris-temuan').length >= 5; });
    const n = document.createElement('div'); n.className = 'notis kuning'; n.innerHTML = 'Isian yang belum disimpan sudah dikembalikan. <button type="button" class="kedua kecil-tombol">Buang isian ini</button>';
    $('button', n).onclick = () => { hapusDraf(k); arahkan(); }; $('.isian', wadah)?.hidden && $('[data-ubah]', wadah)?.click();
    $('.temuan-barang', wadah).before(n); wadah.dataset.drafPulih = '1'; berubah();
  }
  const simpan = () => { try { sessionStorage.setItem(kunci, JSON.stringify({ dasar, kolom: Object.fromEntries(kolom().map(x => [x.id, x.value])), baris: [...wadah.querySelectorAll('.baris-temuan')].map(bacaBaris) })); } catch (e) { } };
  ['input', 'change', 'simpan-draf'].forEach(j => wadah.addEventListener(j, simpan));
  wadah.addEventListener('click', e => { if (e.target.closest('[data-hapus-temuan],[data-tambah-temuan]')) simpan(); });
}
