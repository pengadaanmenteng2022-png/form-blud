/* Unduhan Word untuk dokumen yang ditandatangani penyedia (versi 26, 31 Des 2026; masukan No. 87).
   Naskah cetak dibaca apa adanya lalu disusun menjadi .docx di perangkat ini, jadi isinya selalu sama dengan cetakan. */
'use strict';

const DOK_PENYEDIA = ['bahp', 'bast', 'bapp'];
const twip = px => Math.round(px * 15), xmlAman = s => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const TABEL_CRC = Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = b => { let c = 0xffffffff; for (const x of b) c = TABEL_CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
// Berkas zip tanpa pemampatan
function susunZip(isi) {
  const enc = new TextEncoder(), bagian = [], pusat = []; let letak = 0;
  for (const [nama, data] of isi) {
    const n = enc.encode(nama), b = typeof data === 'string' ? enc.encode(data) : data, umum = new DataView(new ArrayBuffer(26));
    [[0, 20], [2, 0x0800], [4, 0], [6, 0], [8, 0x5c21]].forEach(([o, v]) => umum.setUint16(o, v, true));
    umum.setUint32(10, crc32(b), true); umum.setUint32(14, b.length, true); umum.setUint32(18, b.length, true); umum.setUint16(22, n.length, true); umum.setUint16(24, 0, true);
    const u = new Uint8Array(umum.buffer), ekor = new DataView(new ArrayBuffer(14)); ekor.setUint32(10, letak, true);
    bagian.push(new Uint8Array([80, 75, 3, 4]), u, n, b); pusat.push(new Uint8Array([80, 75, 1, 2, 20, 0]), u, new Uint8Array(ekor.buffer), n); letak += 30 + n.length + b.length;
  }
  const besar = pusat.reduce((t, x) => t + x.length, 0), akhir = new DataView(new ArrayBuffer(22));
  akhir.setUint32(0, 0x06054b50, true); akhir.setUint16(8, isi.length, true); akhir.setUint16(10, isi.length, true); akhir.setUint32(12, besar, true); akhir.setUint32(16, letak, true);
  return new Blob([...bagian, ...pusat, new Uint8Array(akhir.buffer)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
async function gambarAbu(img) {
  const k = document.createElement('canvas'); k.width = img.naturalWidth; k.height = img.naturalHeight; const x = k.getContext('2d'); x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, k.width, k.height); for (let i = 0; i < d.data.length; i += 4) d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.round(0.2126 * d.data[i] + 0.7152 * d.data[i + 1] + 0.0722 * d.data[i + 2]);
  x.putImageData(d, 0, 0); return new Uint8Array(await (await new Promise(r => k.toBlob(r, 'image/png'))).arrayBuffer());
}
const BLOK = ['P', 'DIV', 'TABLE', 'OL', 'UL', 'HR'];
function docxDari(wadah, gambar) {
  const gaya = el => getComputedStyle(el), RATA = { center: 'center', right: 'right', justify: 'both', '-webkit-center': 'center' };
  const lari = (teks, el) => { const g = gaya(el), pt2 = Math.round(parseFloat(g.fontSize) * 1.5);
    return `<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>${parseInt(g.fontWeight) >= 600 ? '<w:b/>' : ''}${g.fontStyle === 'italic' ? '<w:i/>' : ''}${el.closest('u') ? '<w:u w:val="single"/>' : ''}<w:sz w:val="${pt2}"/><w:szCs w:val="${pt2}"/></w:rPr>${teks}</w:r>`; };
  const gambarXml = img => { const n = gambar.findIndex(x => x.src === img.src); if (n < 0) return ''; const r = img.getBoundingClientRect(), cx = Math.round(r.width * 9525), cy = Math.round(r.height * 9525);
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n + 1}" name="Logo" descr="${xmlAman(img.alt)}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n + 1}" name="Logo"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="g${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`; };
  // Isi satu baris paragraf; spasi berlebih dirapikan seperti di peramban
  const sebaris = simpul => { let hasil = '', awal = true;
    const jalan = (n, el) => { if (n.nodeType === 3) { let t = n.data.replace(/[ \t\r\n]+/g, ' '); if (awal) t = t.replace(/^ /, ''); if (!t) return; awal = t.endsWith(' '); hasil += lari(`<w:t xml:space="preserve">${xmlAman(t)}</w:t>`, el); }
      else if (n.nodeName === 'BR') { hasil += lari('<w:br/>', el); awal = true; } else if (n.nodeName === 'IMG') { hasil += gambarXml(n); awal = false; } else if (n.nodeType === 1) n.childNodes.forEach(x => jalan(x, n)); };
    simpul.forEach(n => jalan(n, n.parentElement)); return hasil; };
  const paragraf = (simpul, el, { depan = '', kiri = 0, gantung = 0, sebelum = 0, sesudah = 0, ikut = false } = {}) => { const g = gaya(el), isi = sebaris(simpul); if (!isi && !depan) return '';
    return `<w:p><w:pPr>${ikut ? '<w:keepNext/>' : ''}<w:keepLines/>${gantung ? `<w:tabs><w:tab w:val="left" w:pos="${kiri}"/></w:tabs>` : ''}<w:spacing w:before="${sebelum}" w:after="${sesudah}" w:line="${Math.round(parseFloat(g.lineHeight) / parseFloat(g.fontSize) / 1.15 * 240) || 264}" w:lineRule="auto"/><w:ind w:left="${kiri}"${gantung ? ` w:hanging="${gantung}"` : ''}/><w:jc w:val="${RATA[g.textAlign] || 'left'}"/></w:pPr>${depan ? lari(`<w:t>${depan}</w:t><w:tab/>`, el) : ''}${isi}</w:p>`; };
  const susun = (el, o = {}) => { let hasil = '', kumpul = []; const curah = () => { if (kumpul.length) hasil += paragraf(kumpul, el, o); kumpul = []; };
    el.childNodes.forEach(n => { if (n.nodeType === 1 && BLOK.includes(n.nodeName)) { curah(); hasil += blok(n, o); } else if (n.nodeType !== 8) kumpul.push(n); }); curah(); return hasil; };
  const blok = (el, o) => { const g = gaya(el), jarak = { sebelum: 0, sesudah: twip(parseFloat(g.marginBottom) || 0), ikut: o.ikut };
    if (el.nodeName === 'TABLE') return tabel(el);
    if (el.nodeName === 'HR') return '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="000000"/></w:pBdr><w:spacing w:before="0" w:after="60"/></w:pPr></w:p>';
    if (el.nodeName === 'OL' || el.nodeName === 'UL') return [...el.children].map((li, i) => susun(li, { depan: el.nodeName === 'OL' ? `${i + 1}.` : '•', kiri: 420, gantung: 340, sesudah: i === el.children.length - 1 ? 80 : 0 })).join('');
    if (el.classList.contains('ttd')) return susun(el, { kiri: el.classList.contains('tengah-ttd') ? 0 : twip(parseFloat(g.marginLeft) || 0), sebelum: twip(parseFloat(g.marginTop) || 0) });
    return susun(el, jarak); };
  // Kolom dibaca dari letak sel di layar, sehingga gabungan kolom dan baris ikut terbawa
  const tabel = t => { const baris = [...t.rows], kotak = new Map(), tepi = [];
    const catat = x => { if (!tepi.some(y => Math.abs(y - x) < 2)) tepi.push(x); };
    baris.forEach(r => [...r.cells].forEach(s => { const b = s.getBoundingClientRect(); kotak.set(s, b); catat(b.left); catat(b.right); })); tepi.sort((a, b) => a - b);
    const ke = x => tepi.findIndex(y => Math.abs(y - x) < 2), gt = gaya(t), rincian = t.classList.contains('rincian'), dua = t.classList.contains('dua-ttd'), garis = (g, s) => g[`border${s}Style`] !== 'none' && parseFloat(g[`border${s}Width`]) > 0, SISI = [['top', 'Top'], ['left', 'Left'], ['bottom', 'Bottom'], ['right', 'Right']];
    const lebar = tepi.slice(1).map((x, i) => twip(x - tepi[i])), sambung = []; // sambung: sel gabungan baris yang masih berlanjut
    const sel = (s, a, z, lanjut, isi) => { const g = gaya(s); return `<w:tc><w:tcPr><w:tcW w:w="${lebar.slice(a, z).reduce((x, y) => x + y, 0)}" w:type="dxa"/>${z - a > 1 ? `<w:gridSpan w:val="${z - a}"/>` : ''}${s.rowSpan > 1 ? `<w:vMerge${lanjut ? '' : ' w:val="restart"'}/>` : ''}<w:tcBorders>${SISI.map(([n, S]) => garis(g, S) ? `<w:${n} w:val="single" w:sz="6" w:space="0" w:color="000000"/>` : `<w:${n} w:val="nil"/>`).join('')}</w:tcBorders><w:tcMar>${SISI.map(([n, S]) => `<w:${n} w:w="${twip(parseFloat(g[`padding${S}`]))}" w:type="dxa"/>`).join('')}</w:tcMar><w:vAlign w:val="${g.verticalAlign === 'middle' ? 'center' : 'top'}"/></w:tcPr>${isi || '<w:p/>'}${/<\/w:tbl>$/.test(isi) ? '<w:p/>' : ''}</w:tc>`; };
    const badan = baris.map((r, n) => { const daftar = [...r.cells].map(s => ({ s, a: ke(kotak.get(s).left), z: ke(kotak.get(s).right), lanjut: false })); sambung.filter(x => x.sampai >= n).forEach(x => daftar.push({ ...x, lanjut: true })); daftar.sort((x, y) => x.a - y.a);
      daftar.forEach(x => { if (!x.lanjut && x.s.rowSpan > 1) sambung.push({ s: x.s, a: x.a, z: x.z, sampai: n + x.s.rowSpan - 1 }); });
      return `<w:tr><w:trPr><w:cantSplit/>${rincian && !n && r.querySelector('th') ? '<w:tblHeader/>' : ''}</w:trPr>${daftar.map(x => sel(x.s, x.a, x.z, x.lanjut, x.lanjut ? '' : susun(x.s, { ikut: dua }))).join('')}</w:tr>`; }).join('');
    const bawah = garis(gt, 'Bottom') && !rincian ? '<w:tblBorders><w:bottom w:val="single" w:sz="12" w:space="0" w:color="000000"/></w:tblBorders>' : '';
    const badanBawah = bawah ? badan.replace(/<w:bottom w:val="nil"\/>/g, '<w:bottom w:val="single" w:sz="12" w:space="0" w:color="000000"/>') : badan, sesudah = twip(parseFloat(gt.marginBottom) || 0);
    return `${dua ? '<w:p><w:pPr><w:keepNext/><w:spacing w:before="0" w:after="0" w:line="200" w:lineRule="exact"/></w:pPr></w:p>' : ''}<w:tbl><w:tblPr><w:tblW w:w="${lebar.reduce((x, y) => x + y, 0)}" w:type="dxa"/>${bawah}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${lebar.map(x => `<w:gridCol w:w="${x}"/>`).join('')}</w:tblGrid>${badanBawah}</w:tbl><w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="${Math.max(80, sesudah)}" w:lineRule="exact"/></w:pPr></w:p>`; };
  const halaman = '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="720" w:right="1304" w:bottom="720" w:left="1304" w:header="400" w:footer="400" w:gutter="0"/>', surat = [...wadah.querySelectorAll('.surat')];
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${surat.map((x, i) => susun(x) + (i < surat.length - 1 ? `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:sectPr>${halaman}</w:sectPr></w:pPr></w:p>` : '')).join('')}<w:sectPr>${halaman}</w:sectPr></w:body></w:document>`;
}
async function buatWord(html) {
  const w = document.createElement('div'); w.className = 'naskah-word'; w.innerHTML = html; document.body.append(w);
  try {
    const img = [...new Map([...w.querySelectorAll('img')].map(x => [x.src, x])).values()], gambar = [];
    for (const x of img) { await x.decode(); gambar.push({ src: x.src, data: await gambarAbu(x) }); }
    const dok = docxDari(w, gambar), OX = 'http://schemas.openxmlformats.org/', JENIS = 'application/vnd.openxmlformats-';
    return susunZip([['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="${OX}package/2006/content-types"><Default Extension="rels" ContentType="${JENIS}package.relationships+xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="${JENIS}officedocument.wordprocessingml.document.main+xml"/></Types>`],
      ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${OX}package/2006/relationships"><Relationship Id="r1" Type="${OX}officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`],
      ['word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${OX}package/2006/relationships">${gambar.map((_, i) => `<Relationship Id="g${i}" Type="${OX}officeDocument/2006/relationships/image" Target="media/g${i}.png"/>`).join('')}</Relationships>`],
      ['word/document.xml', dok], ...gambar.map((g, i) => [`word/media/g${i}.png`, g.data])]);
  } finally { w.remove(); }
}
async function unduhWord(html, nama) {
  const a = document.createElement('a'), u = URL.createObjectURL(await buatWord(html)); a.href = u; a.download = nama.replace(/\/-/g, '-').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim() + '.docx'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
}
const catatanWord = '<p class="kecil">Kirim ke penyedia untuk ditandatangani. Berkas Word bisa diubah, jadi cocokkan isinya saat dokumen kembali.</p>';
// Tombol unduh untuk daftar dokumen { nama, html }
const tombolWord = d => `<div class="baris-tombol word-penyedia">${d.map((x, n) => `<button type="button" class="kedua kecil-tombol" data-word="${n}">Word: ${esc(x.nama)}</button>`).join('')}</div>`;
const pasangWord = (wadah, d, penyedia) => wadah.querySelectorAll('[data-word]').forEach(b => tekan(b, async () => { const x = d[b.dataset.word]; await unduhWord(denganMeterai(x.html), `${x.nama} - ${penyedia}`); pesan('Berkas Word terunduh.'); }));
