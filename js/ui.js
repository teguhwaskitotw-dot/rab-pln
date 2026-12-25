/* ui.js — Alat bantu tampilan: format angka, ikon, dialog, notifikasi, dan grafik SVG. */
var UI = (function () {
  'use strict';
  var BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'], BLNP = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  var fmt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }), fmtV = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 }), fmtP = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function rp(n) { n = Math.round(n || 0); return (n < 0 ? '-' : '') + 'Rp' + fmt.format(Math.abs(n)); }
  function rpk(n) { var a = Math.abs(n); return (n < 0 ? '-' : '') + 'Rp' + (a >= 1e9 ? fmtP.format(a / 1e9) + ' M' : a >= 1e6 ? fmt.format(a / 1e6) + ' jt' : fmt.format(a)); }
  function vol(n) { return fmtV.format(n || 0); }
  function persen(n) { return fmtP.format(n || 0) + '%'; }
  function tgl(s, panjang) { var m = String(s || '').match(/^(\d{4})-(\d\d)-(\d\d)/); return m ? +m[3] + ' ' + (panjang ? BLNP : BLN)[m[2] - 1] + ' ' + m[1] : '–'; }
  function blnTahun(s) { return BLN[+s.slice(5, 7) - 1] + ' ' + s.slice(0, 4); }
  /* "1.250.000" / "12,5" → angka */
  function baca(s) { s = String(s).replace(/[^\d,-]/g, '').replace(',', '.'); return s === '' ? NaN : Number(s); }
  function hariIni() { return Store.jam().slice(0, 10); }
  function selisihHari(a) { return Math.round((Date.parse(a) - Date.parse(hariIni())) / 864e5); }

  var P = {
    dash: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    site: '<circle cx="12" cy="12" r="2"/><path d="M7.8 16.2a6 6 0 0 1 0-8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.9 19.1a10 10 0 0 1 0-14.2M19.1 4.9a10 10 0 0 1 0 14.2"/>',
    ext: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h5"/>', int: '<rect x="4" y="2.5" width="16" height="19" rx="2"/><path d="M8 6.5h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15v2.5M8 18.5h4"/>',
    dana: '<path d="M19 7V5a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V6"/><path d="M17 14h.01"/>', po: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0"/>', lap: '<path d="M3 3v16a2 2 0 0 0 2 2h16M7 15l4-4 3 3 6-7"/>',
    master: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.300 8-3V5M4 12c0 1.700 3.600 3 8 3s8-1.300 8-3"/>', atur: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.900 4.900 7 7M17 17l2.100 2.100M2 12h3M19 12h3M4.900 19.100 7 17M17 7l2.100-2.100"/>',
    cari: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.500-3.500"/>', lonceng: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10.300 20a2 2 0 0 0 3.400 0"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>', petir: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>', jam: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    lain: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>', cek: '<path d="m5 12 5 5 9-10"/>', bulan: '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500"/>', unggah: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>', keluar: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>', segar: '<path d="M3 12a9 9 0 0 1 15.500-6.200L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.500 6.200L3 16M3 21v-5h5"/>'
  };
  function ik(n) { return '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true">' + P[n] + '</svg>'; }
  var WARNA = { 'Draft': '', 'Final': 'ok', 'Digantikan': 'rep', 'Diajukan': 'pend', 'Dibayar': 'ok', 'Dibatalkan': 'bad', 'Menunggu PO': 'pend', 'Diterima': 'ok', 'Perlu Ditinjau': 'pend' };
  function pil(s, w) { return '<span class="pil ' + (w === undefined ? WARNA[s] || '' : w) + '">' + esc(s) + '</span>'; }
  function opsi(daftar, pilih, kosong) { return (kosong !== undefined ? '<option value="">' + esc(kosong) + '</option>' : '') + daftar.map(function (o) { var v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o; return '<option value="' + esc(v) + '"' + (String(v) === String(pilih) ? ' selected' : '') + '>' + esc(l) + '</option>'; }).join(''); }
  function kosong(p, tombol) { return '<div class="kosong"><p>' + esc(p) + '</p>' + (tombol || '') + '</div>'; }

  var tt; function toast(p, buruk) { var t = document.getElementById('toast'); t.textContent = p; t.className = 'on' + (buruk ? ' bad' : ''); clearTimeout(tt); tt = setTimeout(function () { t.className = ''; }, buruk ? 6000 : 2400); }

  /* Dialog & laci memakai <dialog>: fokus terkunci dan Esc menutup secara bawaan */
  function dialog(o) {
    var d = document.createElement('dialog'); d.className = o.kelas || 'tengah'; d.setAttribute('aria-label', o.judul);
    d.innerHTML = '<div class="dl"><header><h2>' + esc(o.judul) + '</h2><button class="bulat" type="button" data-tutup aria-label="Tutup">' + ik('x') + '</button></header><div class="isi">' + o.isi + '</div>' + (o.kaki ? '<footer>' + o.kaki + '</footer>' : '') + '</div>';
    document.body.appendChild(d); d.showModal(); d.tutup = function () { d.close(); };
    d.addEventListener('close', function () { d.remove(); if (o.saatTutup) o.saatTutup(); });
    d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('[data-tutup]')) d.close(); });
    if (o.siap) o.siap(d); return d;
  }
  function tanya(judul, isi, ya, bahaya) {
    return new Promise(function (ok) { var h = false; dialog({ judul: judul, kelas: 'tengah kecil', isi: '<p>' + esc(isi) + '</p>', kaki: '<button class="btn" data-tutup type="button">Batal</button><button class="btn u" data-ya type="button">' + esc(ya) + '</button>', saatTutup: function () { ok(h); }, siap: function (d) { d.querySelector('[data-ya]').onclick = function () { h = true; d.close(); }; } }); });
  }

  /* Isian uang: titik ribuan muncul saat mengetik, posisi kursor dijaga */
  function uangMasuk(el) { var n = el.value.slice(0, el.selectionStart).replace(/\D/g, '').length, s = el.value.replace(/\D/g, '').slice(0, 15); el.value = s ? fmt.format(Number(s)) : ''; var i = 0, c = 0; while (i < el.value.length && c < n) { if (/\d/.test(el.value[i])) c++; i++; } try { el.setSelectionRange(i, i); } catch (e) { } }

  /* ---------- Grafik */
  function halus(p) { if (!p.length) return ''; var s = 'M' + p[0][0] + ',' + p[0][1]; for (var i = 1; i < p.length; i++) { var a = p[i - 1], b = p[i], x = (a[0] + b[0]) / 2; s += 'C' + x + ',' + a[1] + ' ' + x + ',' + b[1] + ' ' + b[0] + ',' + b[1]; } return s; }
  function spark(d, warna) { if (d.length < 2) return '<div class="spark"></div>'; var mx = Math.max.apply(0, d), mn = Math.min.apply(0, d), r = mx - mn || 1; var p = d.map(function (v, i) { return [i / (d.length - 1) * 100, mx === mn ? 20 : 36 - (v - mn) / r * 30]; }); return '<div class="spark"><svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path d="' + halus(p) + '" fill="none" stroke="' + warna + '" stroke-width="2" vector-effect="non-scaling-stroke"/></svg></div>'; }
  function skala(mx) { if (mx <= 0) return 1; var e = Math.pow(10, Math.floor(Math.log10(mx))), n = mx / e; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * e; }
  /* data: [{b:'2026-10', ext, int}] */
  function grafikGaris(el, data) {
    var W = el.clientWidth, H = 210, L = 58, B = 26, T = 12, mx = skala(Math.max.apply(0, data.map(function (d) { return Math.max(d.ext, d.int); }).concat(0)));
    var X = function (i) { return data.length === 1 ? (L + W) / 2 : L + 8 + i / (data.length - 1) * (W - L - 24); }, Y = function (v) { return T + (1 - v / mx) * (H - T - B); }, s = '', lompat = Math.ceil(data.length / Math.max(2, Math.floor((W - L) / 58)));
    [0, .5, 1].forEach(function (f) { s += '<line x1="' + L + '" x2="' + W + '" y1="' + Y(mx * f) + '" y2="' + Y(mx * f) + '" stroke="var(--line)"/><text x="' + (L - 8) + '" y="' + (Y(mx * f) + 4) + '" text-anchor="end">' + rpk(mx * f) + '</text>'; });
    data.forEach(function (d, i) { if (i % lompat === 0) s += '<text x="' + X(i) + '" y="' + (H - 6) + '" text-anchor="middle">' + BLN[+d.b.slice(5) - 1] + (+d.b.slice(5) === 1 && data.length > 6 ? " '" + d.b.slice(2, 4) : '') + '</text>'; });
    var gar = function (k, w, x) { var p = data.map(function (d, i) { return [X(i), Y(d[k])]; }); return data.length === 1 ? '<circle cx="' + p[0][0] + '" cy="' + p[0][1] + '" r="5" fill="' + w + '"/>' : '<path d="' + halus(p) + '" fill="none" stroke="' + w + '" stroke-width="2" ' + (x || '') + '/>'; };
    s += gar('int', 'var(--cost)', 'stroke-dasharray="5 5"') + gar('ext', 'var(--ext)') + '<circle class="pt" r="4.5" fill="var(--surface)" stroke="var(--ext)" stroke-width="2" visibility="hidden"/>';
    el.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" height="' + H + '" role="img" aria-label="Grafik RAB External dan Internal per bulan">' + s + '</svg><div class="tip" hidden></div>';
    var tip = el.querySelector('.tip'), pt = el.querySelector('.pt');
    el.onpointermove = el.onpointerdown = function (e) { var x = e.clientX - el.getBoundingClientRect().left, i = 0, j = 1e9; data.forEach(function (d, k) { var z = Math.abs(X(k) - x); if (z < j) { j = z; i = k; } }); var d = data[i]; tip.hidden = false; tip.innerHTML = '<b>' + blnTahun(d.b) + '</b><br>External ' + rp(d.ext) + '<br>Internal ' + rp(d.int); tip.style.left = Math.min(Math.max(X(i), 80), W - 80) + 'px'; tip.style.top = Math.max(Y(d.ext) - 10, 62) + 'px'; pt.setAttribute('cx', X(i)); pt.setAttribute('cy', Y(d.ext)); pt.setAttribute('visibility', 'visible'); };
    el.onpointerleave = function () { tip.hidden = true; pt.setAttribute('visibility', 'hidden'); };
  }
  function grafikBatang(el, data) {
    var W = el.clientWidth, H = 190, L = 58, B = 24, T = 14, v = data.map(function (d) { return d.v; }), mx = skala(Math.max.apply(0, v.concat(0))), mn = Math.min.apply(0, v.concat(0)); mn = mn < 0 ? -skala(-mn) : 0; if (mn === 0 && Math.max.apply(0, v.concat(0)) <= 0) mx = 1;
    var Y = function (x) { return T + (mx - x) / (mx - mn) * (H - T - B); }, g = (W - L) / data.length, lb = Math.min(44, g * .7), lompat = Math.ceil(data.length / Math.max(2, Math.floor((W - L) / 40))), s = '';
    [mn, 0, mx].filter(function (x, i, a) { return a.indexOf(x) === i; }).forEach(function (x) { s += '<line x1="' + L + '" x2="' + W + '" y1="' + Y(x) + '" y2="' + Y(x) + '" stroke="var(--line)"/><text x="' + (L - 8) + '" y="' + (Y(x) + 4) + '" text-anchor="end">' + rpk(x) + '</text>'; });
    data.forEach(function (d, i) { var x = L + g * i + (g - lb) / 2, y = Math.min(Y(d.v), Y(0)), h = Math.max(1.5, Math.abs(Y(d.v) - Y(0))); s += '<rect data-i="' + i + '" x="' + x + '" y="' + y + '" width="' + lb + '" height="' + h + '" rx="' + Math.min(5, h / 2) + '" fill="' + (d.v < 0 ? 'var(--bad)' : 'var(--ext)') + '"/>'; if (i % lompat === 0) s += '<text x="' + (x + lb / 2) + '" y="' + (H - 5) + '" text-anchor="middle">' + BLN[+d.b.slice(5) - 1] + '</text>'; });
    el.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" height="' + H + '" role="img" aria-label="Grafik margin per bulan">' + s + '</svg><div class="tip" hidden></div>'; var tip = el.querySelector('.tip');
    el.onpointermove = el.onpointerdown = function (e) { var i = Math.floor((e.clientX - el.getBoundingClientRect().left - L) / g), d = data[i]; if (!d) { tip.hidden = true; return; } tip.hidden = false; tip.innerHTML = '<b>' + blnTahun(d.b) + '</b><br>' + rp(d.v) + (d.p === undefined ? '' : ' · ' + persen(d.p)); tip.style.left = Math.min(Math.max(L + g * (i + .5), 80), W - 80) + 'px'; tip.style.top = Math.max(Math.min(Y(d.v), Y(0)) - 6, 44) + 'px'; }; el.onpointerleave = function () { tip.hidden = true; };
  }
  function batang(l, nilai, warna, teks) { var mx = Math.max.apply(0, l.map(function (x) { return Math.abs(x[1]); }).concat(1)); return l.map(function (x, i) { return '<div class="batang"><span>' + esc(x[0]) + '</span><span class="rel"><i style="width:' + Math.abs(x[1]) / mx * 100 + '%;background:' + (x[1] < 0 ? 'var(--bad)' : warna(i)) + '"></i></span><b>' + teks(x[1]) + '</b></div>'; }).join(''); }

  /* Berkas: periksa tipe/ukuran, kecilkan foto di browser sebelum diunggah */
  function siapkanBerkas(file, gambarSaja) {
    var ok = gambarSaja ? /^image\/(png|jpeg)$/ : /^(application\/pdf|image\/(png|jpeg))$/;
    if (!ok.test(file.type)) return Promise.reject(new Error(gambarSaja ? 'Gambar harus PNG atau JPG.' : 'Berkas harus PDF, JPG, atau PNG.'));
    var p = /^image/.test(file.type) ? kecilkan(file, gambarSaja ? 700 : 1800, gambarSaja || file.type === 'image/png' ? 'image/png' : 'image/jpeg').then(function (b) { return gambarSaja || b.size < file.size ? b : file; }) : Promise.resolve(file);
    return p.then(function (b) { if (b.size > 5 * 1024 * 1024) throw new Error('Ukuran berkas maksimal 5 MB.'); return keBase64(b).then(function (s) { return { nama: file.name, isi: s, tipe: b.type }; }); });
  }
  function kecilkan(file, maks, tipe) { return new Promise(function (ok, no) { var u = URL.createObjectURL(file), i = new Image(); i.onload = function () { var k = Math.min(1, maks / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(i.width * k)); c.height = Math.max(1, Math.round(i.height * k)); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(function (b) { b ? ok(b) : no(new Error('Gambar tidak dapat dibaca.')); }, tipe, .82); }; i.onerror = function () { no(new Error('Gambar tidak dapat dibaca.')); }; i.src = u; }); }
  function keBase64(b) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(r.result.split(',')[1]); }; r.onerror = no; r.readAsDataURL(b); }); }
  function unduh(blob, nama) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nama; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 30000); }

  return { BLN: BLN, BLNP: BLNP, esc: esc, rp: rp, rpk: rpk, vol: vol, persen: persen, tgl: tgl, blnTahun: blnTahun, baca: baca, hariIni: hariIni, selisihHari: selisihHari, ik: ik, pil: pil, opsi: opsi, kosong: kosong, toast: toast, dialog: dialog, tanya: tanya, uangMasuk: uangMasuk, fmt: function (n) { return fmt.format(n || 0); }, spark: spark, grafikGaris: grafikGaris, grafikBatang: grafikBatang, batang: batang, siapkanBerkas: siapkanBerkas, keBase64: keBase64, unduh: unduh };
})();
