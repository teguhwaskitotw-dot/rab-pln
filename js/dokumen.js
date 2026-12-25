/* dokumen.js — PDF RAB External, Excel RAB Internal, rekap laporan, dan pembaca berkas harga. Pustaka dimuat hanya saat dipakai. */
var Dok = (function () {
  'use strict';
  var muatan = {};
  function skrip(src) { return muatan[src] || (muatan[src] = new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { delete muatan[src]; no(new Error('Pustaka dokumen gagal dimuat. Periksa koneksi.')); }; document.head.appendChild(s); })); }
  function pdfLib() { return skrip('vendor/jspdf.umd.min.js').then(function () { return skrip('vendor/jspdf.plugin.autotable.min.js'); }); }
  function xlsLib() { return skrip('vendor/exceljs.min.js'); }
  function namaBerkas(s) { return String(s).replace(/[\\/:*?"<>|]+/g, '-'); }
  function polos(s) { return String(s || '').replace(/[–—]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/×/g, 'x').replace(/[^\x20-\xFF\n]/g, ''); }

  /* Data dokumen untuk pelanggan. HANYA field di bawah yang disalin; harga internal & margin tidak pernah dibaca di sini. */
  function dataExternal(no) {
    var r = S.db.ambil('RAB', no); if (!r || r.jenis !== 'EXTERNAL') throw new Error('Dokumen ini khusus RAB External.');
    var s = S.db.ambil('Site', r.id_site), g = Domain.setelan(S.db), d = Domain.detailRab(S.db, no), t = Domain.hitungTotal(d);
    var gb = function (k) { return S.gambar[k] && S.gambar[k].id === g[k] ? S.gambar[k].url : ''; };
    return {
      nomor: r.no_rab, tanggal: r.tanggal, status: r.status, subtotal: { I: t.I, II: t.II }, total: t.total,
      perusahaan: g.nama_perusahaan || '', alamat: g.alamat || '', kota: g.kota || '', kontak: g.kontak || '', pembuat: g.nama_pembuat || '', jabatan: g.jabatan || '', logo: gb('logo_file_id'), ttd: gb('ttd_file_id'),
      site: s.nama_site, pelanggan: s.nama_pelanggan, operator: s.operator, wilayah: s.kabupaten + ', ' + s.provinsi, daya: UI.fmt(s.daya_va) + ' VA',
      item: d.map(function (x) { return { bagian: x.bagian, nama: x.nama_item, satuan: x.satuan, volume: x.volume, harga: x.harga_satuan, jumlah: x.jumlah, ket: x.keterangan }; })
    };
  }
  function bagianExternal(d) { return [['I', 'I. PLN Connection'], ['II', 'II. Addwork']].map(function (b) { return { kode: b[0], judul: b[1], item: d.item.filter(function (x) { return x.bagian === b[0]; }), sub: d.subtotal[b[0]] }; }); }

  function pratinjau(no) {
    var d = dataExternal(no), e = UI.esc, brs = bagianExternal(d).map(function (b) {
      return '<tr class="bag"><td colspan="7">' + b.judul + '</td></tr>' + b.item.map(function (x, i) { return '<tr><td>' + (i + 1) + '</td><td>' + e(x.nama) + '</td><td>' + e(x.satuan) + '</td><td class="r">' + UI.vol(x.volume) + '</td><td class="r">' + UI.fmt(x.harga) + '</td><td class="r">' + UI.fmt(x.jumlah) + '</td><td>' + e(x.ket) + '</td></tr>'; }).join('') + '<tr class="sub"><td colspan="5" class="r">Subtotal ' + b.kode + '</td><td class="r tebal">' + UI.fmt(b.sub) + '</td><td></td></tr>';
    }).join('');
    return '<div class="kertas">' + (d.status === 'Draft' ? '<div class="wm">DRAFT</div>' : '') + '<div class="kop"><div class="baris">' + (d.logo ? '<img src="' + e(d.logo) + '" alt="Logo">' : '') + '<div><b style="font-size:15px">' + e(d.perusahaan || 'Nama perusahaan belum diisi') + '</b><br><span class="m">' + e([d.alamat, d.kontak].filter(Boolean).join(' · ')) + '</span></div></div><div class="r"><span class="m">Nomor RAB</span><br><b>' + e(d.nomor) + '</b><br><span class="m">' + UI.tgl(d.tanggal, true) + '</span></div></div>' +
      '<h2 style="text-align:center;margin-top:20px;font-size:16px;color:inherit">RENCANA ANGGARAN BIAYA</h2><div class="cap">' + [['Nama Site', d.site], ['Pelanggan / Operator', d.pelanggan + ' (' + d.operator + ')'], ['Wilayah', d.wilayah], ['Daya Terpasang', d.daya]].map(function (x) { return '<div><span class="m">' + x[0] + '</span><br><b>' + e(x[1]) + '</b></div>'; }).join('') + '</div>' +
      '<div class="tb"><table><thead><tr><th>No</th><th>Description</th><th>Unit</th><th class="r">Volume</th><th class="r">Unit Price (IDR)</th><th class="r">Price (IDR)</th><th>Remarks</th></tr></thead><tbody>' + brs + '<tr class="tot"><td colspan="5" class="r">TOTAL RAB EXTERNAL</td><td class="r">' + UI.rp(d.total) + '</td><td></td></tr></tbody></table></div>' +
      '<div class="ttd"><span class="m">' + e([d.kota, UI.tgl(d.tanggal, true)].filter(Boolean).join(', ')) + '</span><div style="min-height:76px;display:grid;place-items:center">' + (d.ttd ? '<img src="' + e(d.ttd) + '" alt="Tanda tangan">' : '') + '</div><b style="border-top:1px solid #D1D5DB;display:block;padding-top:6px">' + e(d.pembuat) + '</b><span class="m">' + e(d.jabatan) + '</span></div></div>';
  }

  function sisipGambar(doc, url, x, y, mw, mh, tengah) { if (!url) return 0; try { var p = doc.getImageProperties(url), k = Math.min(mw / p.width, mh / p.height), w = p.width * k, h = p.height * k; doc.addImage(url, p.fileType, tengah ? x + (mw - w) / 2 : x, y + (mh - h) / 2, w, h); return w; } catch (e) { return 0; } }
  function pdfExternal(no) {
    var d = dataExternal(no); if (d.status === 'Draft') return Promise.reject(new Error('PDF resmi hanya tersedia untuk RAB Final.'));
    return pdfLib().then(function () {
      var doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true }), M = 15, R = 195, ink = [20, 18, 31], ab = [107, 106, 117];
      var t = function (s, x, y, uk, tebal, warna, o) { doc.setFont('helvetica', tebal ? 'bold' : 'normal').setFontSize(uk).setTextColor.apply(doc, warna || ink); doc.text(typeof s === 'string' ? polos(s) : s, x, y, o); };
      var lw = sisipGambar(doc, d.logo, M, 13, 34, 15), x0 = M + (lw ? lw + 4 : 0);
      t(d.perusahaan, x0, 19, 12.5, true); doc.setFontSize(8); doc.setFont('helvetica', 'normal'); t(doc.splitTextToSize(polos([d.alamat, d.kontak].filter(Boolean).join(' · ')), 118 - x0 + M), x0, 23.5, 8, false, ab);
      t('Nomor RAB', R, 16, 8, false, ab, { align: 'right' }); t(d.nomor, R, 20.5, 10, true, ink, { align: 'right' }); t(UI.tgl(d.tanggal, true), R, 25, 8, false, ab, { align: 'right' });
      doc.setDrawColor(225, 224, 230).line(M, 32, R, 32); t('RENCANA ANGGARAN BIAYA', 105, 41, 13, true, ink, { align: 'center' });
      doc.setFillColor(250, 250, 251).roundedRect(M, 46, R - M, 25, 1.5, 1.5, 'FD');
      [['Nama Site', d.site, 20, 52], ['Pelanggan / Operator', d.pelanggan + ' (' + d.operator + ')', 108, 52], ['Wilayah', d.wilayah, 20, 63], ['Daya Terpasang', d.daya, 108, 63]].forEach(function (c) { t(c[0], c[2], c[3], 7.5, false, ab); doc.setFont('helvetica', 'bold').setFontSize(9); t(doc.splitTextToSize(polos(c[1]), 84)[0], c[2], c[3] + 4.3, 9, true); });
      var isi = []; bagianExternal(d).forEach(function (b) {
        isi.push([{ content: b.judul, colSpan: 7, styles: { fontStyle: 'bold', fillColor: [250, 250, 251] } }]);
        b.item.forEach(function (x, i) { isi.push([i + 1, polos(x.nama), polos(x.satuan), UI.vol(x.volume), UI.fmt(x.harga), UI.fmt(x.jumlah), polos(x.ket)]); });
        isi.push([{ content: 'Subtotal ' + b.kode, colSpan: 5, styles: { halign: 'right', fontStyle: 'bold', fillColor: [250, 250, 251] } }, { content: UI.fmt(b.sub), styles: { halign: 'right', fontStyle: 'bold', fillColor: [250, 250, 251] } }, { content: '', styles: { fillColor: [250, 250, 251] } }]);
      });
      isi.push([{ content: 'TOTAL RAB EXTERNAL', colSpan: 5, styles: { halign: 'right' } }, { content: UI.rp(d.total), styles: { halign: 'right' } }, ''].map(function (c) { c = typeof c === 'string' ? { content: c, styles: {} } : c; c.styles.fillColor = ink; c.styles.textColor = 255; c.styles.fontStyle = 'bold'; return c; }));
      doc.autoTable({ startY: 76, margin: { left: M, right: M, bottom: 18 }, head: [['No', 'Description', 'Unit', 'Volume', 'Unit Price (IDR)', 'Price (IDR)', 'Remarks']], body: isi, theme: 'grid', rowPageBreak: 'avoid', styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 2, lineColor: [232, 231, 236], lineWidth: .2, textColor: ink, valign: 'middle' }, headStyles: { fillColor: [244, 242, 244], textColor: ab, fontStyle: 'bold' }, columnStyles: { 0: { cellWidth: 9 }, 2: { cellWidth: 13 }, 3: { cellWidth: 16, halign: 'right' }, 4: { cellWidth: 29, halign: 'right' }, 5: { cellWidth: 31, halign: 'right' }, 6: { cellWidth: 32 } }, didParseCell: function (h) { if (h.section === 'head' && [3, 4, 5].indexOf(h.column.index) >= 0) h.cell.styles.halign = 'right'; } });
      var y = doc.lastAutoTable.finalY + 14; if (y > 238) { doc.addPage(); y = 25; }
      t([d.kota, UI.tgl(d.tanggal, true)].filter(Boolean).join(', '), 165, y, 9, false, ab, { align: 'center' }); sisipGambar(doc, d.ttd, 137, y + 2, 56, 22, true); doc.setDrawColor(200, 200, 206).line(137, y + 26, 193, y + 26); t(d.pembuat, 165, y + 31, 9.5, true, ink, { align: 'center' }); t(d.jabatan, 165, y + 35.5, 8.5, false, ab, { align: 'center' });
      var n = doc.getNumberOfPages(); for (var i = 1; i <= n; i++) { doc.setPage(i); t(d.nomor + '   ·   Halaman ' + i + ' dari ' + n, 105, 290, 7.5, false, ab, { align: 'center' }); }
      doc.setProperties({ title: d.nomor, author: polos(d.perusahaan) }); return { blob: doc.output('blob'), nama: namaBerkas(d.nomor + ' ' + d.site) + '.pdf' };
    });
  }

  /* RAB Internal: External dan Internal berdampingan, rumus tetap aktif */
  function excelInternal(no) {
    var r = S.db.ambil('RAB', no), s = S.db.ambil('Site', r.id_site), acuan = S.db.ambil('RAB', r.no_rab_acuan), dE = Domain.detailRab(S.db, acuan.no_rab), dI = Domain.detailRab(S.db, no), tE = Domain.hitungTotal(dE), tI = Domain.hitungTotal(dI), g = Domain.setelan(S.db);
    return xlsLib().then(function () {
      var wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('RAB', { views: [{ showGridLines: false, state: 'frozen', ySplit: 9 }], pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
      wb.creator = g.nama_perusahaan || 'Aplikasi RAB PLN'; wb.calcProperties.fullCalcOnLoad = true;
      ws.columns = [5, 34, 8, 10, 17, 18, 24, 3, 5, 34, 8, 10, 17, 18, 24].map(function (w) { return { width: w }; });
      var isiW = function (c, w) { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + w } }; }, garis = { style: 'thin', color: { argb: 'FFD9D8DE' } }, U = '#,##0;[Red]-#,##0', V = '#,##0.###';
      ws.getCell('A1').value = g.nama_perusahaan || 'RAB Pasang Baru PLN'; ws.getCell('A1').font = { bold: true, size: 14 };
      [['Nama Site', s.nama_site], ['Pelanggan / Operator', s.nama_pelanggan + ' (' + s.operator + ')'], ['Wilayah', s.kabupaten + ', ' + s.provinsi], ['Daya (VA)', s.daya_va], ['Tanggal RAB Internal', UI.tgl(r.tanggal, true)]].forEach(function (x, i) { ws.getCell('A' + (i + 2)).value = x[0]; ws.getCell('A' + (i + 2)).font = { color: { argb: 'FF6B6A75' } }; var c = ws.getCell('C' + (i + 2)); c.value = x[1]; c.alignment = { horizontal: 'left' }; if (typeof x[1] === 'number') c.numFmt = '#,##0'; });
      var sisi = function (kol, judul, warna, detail, tot, namaI) {
        var K = function (i) { return String.fromCharCode(kol.charCodeAt(0) + i); }, y = 8, sub = [];
        ws.mergeCells(kol + '8:' + K(6) + '8'); var h = ws.getCell(kol + '8'); h.value = judul; h.font = { bold: true }; isiW(h, warna);
        ['No', 'Description', 'Unit', 'Volume', 'Unit Price (IDR)', 'Price (IDR)', 'Remarks'].forEach(function (x, i) { var c = ws.getCell(K(i) + '9'); c.value = x; c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; isiW(c, '14121F'); c.alignment = { horizontal: i > 2 && i < 6 ? 'right' : 'left' }; }); y = 10;
        return { tulis: function (kode, judulB, y0, n) {
          var l = detail.filter(function (d) { return d.bagian === kode; }), c = ws.getCell(K(1) + y0); ws.getCell(kol + y0).value = kode; c.value = judulB; for (var i = 0; i < 7; i++) { isiW(ws.getCell(K(i) + y0), 'F4F2F4'); ws.getCell(K(i) + y0).font = { bold: true }; }
          l.forEach(function (d, j) { var b = y0 + 1 + j; [j + 1, d.nama_item, d.satuan, d.volume, d.harga_satuan, { formula: 'ROUND(' + K(3) + b + '*' + K(4) + b + ',0)', result: d.jumlah }, d.keterangan].forEach(function (v, i) { var q = ws.getCell(K(i) + b); q.value = v; q.border = { bottom: garis }; if (i === 3) q.numFmt = V; if (i === 4 || i === 5) q.numFmt = U; if (i === 1 || i === 6) q.alignment = { wrapText: true, vertical: 'top' }; }); });
          var e = y0 + n + 1, cS = ws.getCell(K(5) + e); ws.getCell(K(4) + e).value = 'Subtotal ' + kode; cS.value = { formula: 'SUM(' + K(5) + (y0 + 1) + ':' + K(5) + (e - 1) + ')', result: tot[kode] }; [K(4) + e, K(5) + e].forEach(function (a) { ws.getCell(a).font = { bold: true }; ws.getCell(a).alignment = { horizontal: 'right' }; ws.getCell(a).border = { top: garis }; }); cS.numFmt = U; sub.push(K(5) + e);
        }, total: function (b) { ws.getCell(K(4) + b).value = 'TOTAL'; var c = ws.getCell(K(5) + b); c.value = { formula: sub.join('+'), result: tot.total }; c.numFmt = U; for (var i = 0; i < 7; i++) { isiW(ws.getCell(K(i) + b), warna); ws.getCell(K(i) + b).font = { bold: true }; } ws.getCell(K(4) + b).alignment = { horizontal: 'right' }; return K(5) + b; } };
      };
      var A = sisi('A', 'RAB EXTERNAL · ' + acuan.no_rab, 'E9FCEF', dE, tE), B = sisi('I', 'RAB INTERNAL · ' + no, 'FDEEE6', dI, tI), y = 10;
      ['I', 'II'].forEach(function (k) { var n = Math.max(1, dE.filter(function (d) { return d.bagian === k; }).length, dI.filter(function (d) { return d.bagian === k; }).length); A.tulis(k, k === 'I' ? 'PLN Connection' : 'Addwork', y, n); B.tulis(k, k === 'I' ? 'Biaya Administrasi PLN' : 'Addwork', y, n); y += n + 3; });
      var a = A.total(y), b = B.total(y), m = Domain.margin(tE.total, tI.total);
      [['Margin (Rp)', { formula: a + '-' + b, result: m.rp }, U], ['Margin (%)', { formula: 'IF(' + b + '=0,0,N' + (y + 2) + '/' + b + ')', result: m.persen / 100 }, '0.0%;[Red]-0.0%']].forEach(function (x, i) { var q = y + 2 + i, c = ws.getCell('N' + q), l = ws.getCell('M' + q); l.value = x[0]; c.value = x[1]; c.numFmt = x[2]; [c, l].forEach(function (z) { z.font = { bold: true, size: 12 }; z.alignment = { horizontal: 'right' }; }); });
      return wb.xlsx.writeBuffer();
    }).then(function (buf) { return { blob: new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), nama: namaBerkas(no + ' ' + s.nama_site) + '.xlsx' }; });
  }

  /* Rekap laporan sesuai filter aktif */
  var KOL = [['Site', 'nama', 26], ['Pelanggan', 'pelanggan', 28], ['Operator', 'operator', 12], ['Daya (VA)', 'daya', 11, 1], ['Area', 'area', 13], ['Kabupaten', 'kabupaten', 20], ['Tahap', 'status', 16], ['RAB External', 'ext', 17, 1], ['RAB Internal', 'int', 17, 1], ['Margin', 'margin', 17, 1]];
  function excelRekap(rows, dana, ket) {
    return xlsLib().then(function () {
      var wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Rekap Site', { views: [{ state: 'frozen', ySplit: 4 }], pageSetup: { orientation: 'landscape', fitToPage: true, fitToHeight: 0 } }), wd = wb.addWorksheet('Rekap Dana'), U = '#,##0;[Red]-#,##0'; wb.calcProperties.fullCalcOnLoad = true;
      var kepala = function (w, y, h) { h.forEach(function (x, i) { var c = w.getCell(y, i + 1); c.value = x; c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF14121F' } }; }); };
      ws.getCell('A1').value = 'Rekap RAB Pasang Baru PLN'; ws.getCell('A1').font = { bold: true, size: 14 }; ws.getCell('A2').value = ket; kepala(ws, 4, KOL.map(function (k) { return k[0]; }).concat('Margin (%)')); KOL.concat([['', '', 11]]).forEach(function (k, i) { ws.getColumn(i + 1).width = k[2]; });
      rows.forEach(function (r, i) { var y = i + 5; KOL.forEach(function (k, j) { var c = ws.getCell(y, j + 1), v = r[k[1]]; c.value = v === null ? '' : v; if (k[3]) c.numFmt = U; }); if (r.margin !== null) { ws.getCell('J' + y).value = { formula: 'H' + y + '-I' + y, result: r.margin }; ws.getCell('K' + y).value = { formula: 'IF(I' + y + '=0,0,J' + y + '/I' + y + ')', result: r.int ? r.margin / r.int : 0 }; ws.getCell('K' + y).numFmt = '0.0%;[Red]-0.0%'; } });
      var e = rows.length + 4, y = e + 1, L = rows.filter(function (r) { return r.margin !== null; }), sm = function (k) { return L.reduce(function (a, r) { return a + r[k]; }, 0); }, x = Domain.margin(sm('ext'), sm('int'));
      if (rows.length) { ws.getCell('G' + y).value = 'Total (kedua RAB Final)'; [['H', 'ext'], ['I', 'int'], ['J', 'margin']].forEach(function (k) { ws.getCell(k[0] + y).value = { formula: 'SUMIF(J5:J' + e + ',"<>",' + k[0] + '5:' + k[0] + e + ')', result: sm(k[1]) }; ws.getCell(k[0] + y).numFmt = U; }); ws.getCell('K' + y).value = { formula: 'IF(I' + y + '=0,0,J' + y + '/I' + y + ')', result: x.persen / 100 }; ws.getCell('K' + y).numFmt = '0.0%;[Red]-0.0%'; ws.getRow(y).font = { bold: true }; }
      // baris tanpa margin: kosongkan sel agar SUMIF melewatinya
      rows.forEach(function (r, i) { if (r.margin === null) ws.getCell('J' + (i + 5)).value = null; });
      kepala(wd, 1, ['Jenis', 'Sudah Dibayar', 'Belum Dibayar']); [16, 20, 20].forEach(function (w, i) { wd.getColumn(i + 1).width = w; }); dana.forEach(function (d, i) { wd.getRow(i + 2).values = [d.jenis, d.sudah, d.belum]; }); wd.getRow(5).values = ['Total', { formula: 'SUM(B2:B4)', result: dana.reduce(function (a, d) { return a + d.sudah; }, 0) }, { formula: 'SUM(C2:C4)', result: dana.reduce(function (a, d) { return a + d.belum; }, 0) }]; wd.getRow(5).font = { bold: true }; [2, 3].forEach(function (c) { wd.getColumn(c).numFmt = U; });
      return wb.xlsx.writeBuffer();
    }).then(function (b) { return { blob: new Blob([b], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), nama: 'Rekap RAB PLN ' + UI.hariIni() + '.xlsx' }; });
  }
  function pdfRekap(rows, dana, ket) {
    return pdfLib().then(function () {
      var doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true }), g = Domain.setelan(S.db), L = rows.filter(function (r) { return r.margin !== null; }), sm = function (k) { return L.reduce(function (a, r) { return a + r[k]; }, 0); }, m = Domain.margin(sm('ext'), sm('int'));
      doc.setFont('helvetica', 'bold').setFontSize(14).text('Rekap RAB Pasang Baru PLN', 12, 15); doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(107, 106, 117).text(polos([g.nama_perusahaan, ket].filter(Boolean).join(' · ')), 12, 20.5);
      var gaya = { theme: 'grid', styles: { fontSize: 7.5, cellPadding: 1.7, lineColor: [232, 231, 236], lineWidth: .2, textColor: [20, 18, 31] }, headStyles: { fillColor: [20, 18, 31], textColor: 255 }, footStyles: { fillColor: [244, 242, 244], textColor: [20, 18, 31] }, margin: { left: 12, right: 12 }, showFoot: 'lastPage' }, kn = {}; [3, 7, 8, 9, 10].forEach(function (i) { kn[i] = { halign: 'right' }; });
      var rk = function (h) { if (h.section !== 'body' && kn[h.column.index]) h.cell.styles.halign = 'right'; };
      doc.autoTable(Object.assign({ startY: 25, head: [KOL.map(function (k) { return k[0]; }).concat('%')], body: rows.map(function (r) { return KOL.map(function (k) { var v = r[k[1]]; return v === null ? '-' : k[3] ? UI.fmt(v) : polos(v); }).concat(r.margin === null ? '-' : UI.persen(Domain.margin(r.ext, r.int).persen)); }), foot: [[{ content: 'Total (kedua RAB Final)', colSpan: 7, styles: { halign: 'right' } }, UI.fmt(sm('ext')), UI.fmt(sm('int')), UI.fmt(m.rp), UI.persen(m.persen)]], columnStyles: kn, didParseCell: rk }, gaya));
      doc.autoTable(Object.assign({ startY: doc.lastAutoTable.finalY + 8, tableWidth: 130, head: [['Rekap Dana', 'Sudah Dibayar', 'Belum Dibayar']], body: dana.map(function (d) { return [d.jenis, UI.fmt(d.sudah), UI.fmt(d.belum)]; }), columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' } } }, gaya));
      return { blob: doc.output('blob'), nama: 'Rekap RAB PLN ' + UI.hariIni() + '.pdf' };
    });
  }

  /* Baca Penyambungan_PLN.xlsx: cari baris judul (provinsi + kabupaten) di tiap sheet, lalu kenali jenisnya */
  function nilaiSel(v) { if (v === null || v === undefined) return ''; if (typeof v !== 'object') return v; if (v.richText) return v.richText.map(function (x) { return x.text; }).join(''); if ('result' in v) return nilaiSel(v.result); if (v.formula || v.sharedFormula || v.error) return ''; return v.text === undefined ? '' : nilaiSel(v.text); }
  function bacaHarga(file) {
    if (!/\.xlsx$/i.test(file.name)) return Promise.reject(new Error('Pilih berkas Excel berformat .xlsx.'));
    return Promise.all([xlsLib(), file.arrayBuffer()]).then(function (r) { return new ExcelJS.Workbook().xlsx.load(r[1]).catch(function () { throw new Error('Berkas Excel tidak dapat dibaca.'); }); }).then(function (wb) {
      var h = { daftar: null, nc: null, satuan: {} };
      wb.eachSheet(function (ws) {
        var L = ws.columnCount, semua = []; for (var i = 1; i <= ws.rowCount; i++) { var b = [], row = ws.getRow(i); for (var j = 1; j <= L; j++) b.push(nilaiSel(row.getCell(j).value)); semua.push(b); }
        var y = -1; for (i = 0; i < Math.min(15, semua.length); i++) { var c = Domain.cariKolom(semua[i]); if (c.prov >= 0 && c.kab >= 0) { y = i; break; } } if (y < 0) return;
        var kol = Domain.cariKolom(semua[y]), t = { header: semua[y].map(function (x) { return String(x).replace(/\s+/g, ' ').trim(); }), baris: semua.slice(y + 1).filter(function (b) { return String(b[kol.kab]).trim() !== ''; }) };
        while (t.header.length && !t.header[t.header.length - 1]) { t.header.pop(); } t.baris = t.baris.map(function (b) { return b.slice(0, t.header.length); });
        var bawah = semua[y + 1]; if (bawah && !String(bawah[kol.kab]).trim()) kol.harga.forEach(function (x) { var u = bawah[x.i]; if (typeof u === 'string' && u.trim() && u.trim().length < 8 && !Domain.angkaHarga(u)) h.satuan[t.header[x.i]] = u.trim(); });
        var daya = kol.harga.filter(function (x) { return !/tiang|pole|kabel|cable/i.test(x.n) && Domain.bacaKolomDaya(x.n).va.some(function (v) { return !!S.db.ambil('Master_Daya', v); }); }).length;
        if (daya > kol.harga.length / 2) h.nc = h.nc || t; else h.daftar = h.daftar || t;
      });
      if (!h.daftar && !h.nc) throw new Error('Tidak ada sheet yang memiliki kolom provinsi dan kabupaten.'); return h;
    });
  }
  return { pratinjau: pratinjau, dataExternal: dataExternal, pdfExternal: pdfExternal, excelInternal: excelInternal, excelRekap: excelRekap, pdfRekap: pdfRekap, bacaHarga: bacaHarga, siapkan: function () { pdfLib().catch(function () { }); } };
})();
