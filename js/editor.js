/* editor.js — Editor RAB External & Internal. Total dan margin dihitung langsung saat mengetik, tanpa menggambar ulang kolom isian. */
var Ed = (function () {
  'use strict';
  var e = UI.esc, rp = UI.rp, D = Domain, simpanan = {}, E = null;

  /* Harga dari daftar sesuai kabupaten site */
  function barisHarga(site) { var h = S.harga[site.area]; return h ? { h: h, b: h.baris[site.provinsi + '|' + site.kabupaten] || [[], []] } : null; }
  function hargaNC(site) { var x = barisHarga(site), d = S.db.ambil('Master_Daya', site.daya_va); if (!x || !d) return null; var i = x.h.nc.indexOf(site.rek_listrik_2bln ? d.kolom_harga_rek_listrik : d.kolom_harga); return i < 0 ? 0 : (x.b[1][i] || 0); }
  function hargaItem(site, nama) { var x = barisHarga(site); if (!x) return null; var i = x.h.item.indexOf(nama); return i < 0 ? undefined : (x.b[0][i] || 0); }

  function muat(jenis, param) {
    var kunci = jenis + ':' + param; if (simpanan[kunci] && simpanan[kunci].kotor) return simpanan[kunci];
    var baru = param.indexOf('baru:') === 0, r = baru ? null : S.db.ambil('RAB', param), site = S.db.ambil('Site', baru ? param.slice(5) : (r || {}).id_site);
    if (!site || (!baru && (!r || r.jenis !== jenis))) return null;
    if (baru) { var ada = D.rabSite(S.db, site.id_site, jenis)[0]; if (ada) return { alih: ada.no_rab }; }
    var x = { kunci: kunci, jenis: jenis, no: r ? r.no_rab : '', id_site: site.id_site, tanggal: r ? r.tanggal : UI.hariIni(), catatan: r ? r.catatan : '', revisi: r ? r.revisi : 0, status: r ? r.status : 'Draft', kotor: false, versi: S.versi };
    if (r) x.baris = D.detailRab(S.db, r.no_rab).map(function (d) { return D.salin(d); });
    else if (jenis === 'EXTERNAL') { var h = hargaNC(site); x.baris = [D.barisNewConnection(site, h || 0)]; x.tungguHarga = h === null; }
    else { try { x.baris = D.awalInternal(S.db, site); } catch (er) { return { galat: er.message }; } }
    simpanan[kunci] = x; return x;
  }
  /* Baris yang harganya mengikuti daftar harga tidak dapat diketik */
  function terkunci(b, site) { if (E.jenis !== 'EXTERNAL') return false; if (b.bagian === 'I') return hargaNC(site) !== 0; var h = hargaItem(site, b.nama_item); return h === null ? !!S.db.ambil('Master_Item', b.nama_item) : h > 0; }

  function tampil(jenis, param) {
    E = muat(jenis, param); var ext = jenis === 'EXTERNAL', p = ext ? 'external' : 'internal';
    if (E && E.alih) { setTimeout(function () { location.replace('#/rab-' + p + '/' + encodeURIComponent(E.alih)); }); return ''; }
    if (!E || E.galat) { var g = E && E.galat; E = null; return UI.kosong(g || 'RAB tidak ditemukan.', '<a class="btn" href="#/rab-' + p + '">Kembali</a>'); }
    var s = S.db.ambil('Site', E.id_site), baca = E.status !== 'Draft', noT = E.no || D.nomorRab(S.db, jenis, E.tanggal), acuan = D.rabFinal(S.db, s.id_site, 'EXTERNAL');
    if (E.tungguHarga && !baca) { if (hargaNC(s) !== null) { E.baris[0].harga_satuan = hargaNC(s); E.tungguHarga = false; } else Store.hargaArea(s.area).catch(function () { }); }
    var rabKini = E.no && S.db.ambil('RAB', E.no), tinjau = !ext && rabKini && D.perluDitinjau(S.db, rabKini), beda = !baca && ext && !E.tungguHarga ? hargaBeda(s) : 0;
    var banner = tinjau ? '<div class="ingat" style="margin-bottom:16px"><span>RAB External telah direvisi menjadi <b>' + e(acuan.no_rab) + '</b>. ' + (baca ? 'Buat revisi RAB Internal untuk menyesuaikan.' : 'Tinjau kembali, lalu simpan untuk memakai acuan baru.') + '</span>' + (baca ? '' : '<button class="btn s" data-a="edSalinExt">Salin Item Baru</button>') + '</div>' : beda ? '<div class="ingat" style="margin-bottom:16px"><span>' + beda + ' harga pada draft ini berbeda dengan daftar harga terkini.</span><button class="btn s" data-a="edSegar">Pakai Harga Terkini</button></div>' : '';
    var kol = ['No', 'Deskripsi', 'Satuan', 'Volume', 'Harga Satuan', 'Jumlah', 'Keterangan', ''], t = D.hitungTotal(E.baris), n = { I: 0, II: 0 };
    var brs = [['I', ext ? 'I. PLN Connection' : 'I. Biaya Administrasi PLN'], ['II', 'II. Addwork']].map(function (b) {
      return '<tr class="bag"><td colspan="8">' + b[1] + '</td></tr>' + E.baris.map(function (x, i) { return x.bagian === b[0] ? baris(x, i, ++n[b[0]], s, baca) : ''; }).join('') + '<tr class="sub"><td colspan="5" class="r">Subtotal Bagian ' + b[0] + '</td><td class="r tebal" id="sub-' + b[0] + '">' + rp(t[b[0]]) + '</td><td colspan="2"></td></tr>';
    }).join('');
    return '<a class="link m" style="padding-left:0" href="#/site/' + s.id_site + '">← ' + e(s.nama_site) + '</a><div class="kepala"><div><h1>' + e(noT) + ' <span style="display:inline-flex;gap:6px;vertical-align:middle">' + UI.pil('Rev. ' + E.revisi, 'rep') + UI.pil(E.no ? E.status : 'Baru') + (tinjau ? UI.pil('Perlu Ditinjau') : '') + '</span></h1><p class="m">' + (ext ? '' : 'Acuan: ' + e((rabKini && baca ? rabKini.no_rab_acuan : (acuan || {}).no_rab) || '–') + ' · ') + e([s.nama_site, s.nama_pelanggan, UI.fmt(s.daya_va) + ' VA', s.kabupaten + ', ' + s.provinsi].join(' · ')) + '</p></div></div>' + banner +
      '<div class="ed"><div><div class="tb k"><table><thead><tr>' + kol.map(function (k, i) { return '<th' + (i > 2 && i < 6 ? ' class="r"' : '') + '>' + k + '</th>'; }).join('') + '</tr></thead><tbody>' + brs + '</tbody></table></div>' + (baca ? '' : '<div class="baris" style="margin-top:16px">' + (ext ? '<button class="btn" data-a="edPilih">+ Pilih dari Daftar Harga</button><button class="btn p" data-a="edTambah" data-v="II">+ Item Manual</button><button class="btn p" data-a="edSelisih">+ Selisih Daya PLN</button>' : '<button class="btn" data-a="edTambah" data-v="II">+ Baris Addwork</button><button class="btn p" data-a="edTambah" data-v="I">+ Baris Biaya PLN</button>') + '</div>') +
      '<div class="dua duaAtas" style="margin-top:20px;max-width:640px"><label class="f"><span>Tanggal RAB</span>' + (baca ? '<span class="m">' + UI.tgl(E.tanggal, true) + '</span>' : '<input class="in" type="date" id="ed-tgl" data-c="edIsi" data-k="tanggal" value="' + E.tanggal + '">') + '</label><label class="f"><span>Catatan</span>' + (baca ? '<span class="m">' + e(E.catatan || '–') + '</span>' : '<input class="in" id="ed-cat" data-i="edIsi" data-k="catatan" maxlength="500" value="' + e(E.catatan) + '" placeholder="Opsional">') + '</label></div></div><div class="lengket" id="ringkas">' + ringkas() + '</div></div>';
  }
  function baris(x, i, no, s, baca) {
    var kunci = terkunci(x, s), ext = E.jenis === 'EXTERNAL', dariDaftar = (ext && x.bagian === 'I') || !!S.db.ambil('Master_Item', x.nama_item) || (!ext && !!S.db.ambil('Master_Biaya_Internal', x.nama_item)), label = ext && (x.bagian === 'I' ? UI.pil('Otomatis', 'ok') : (!dariDaftar ? UI.pil('Manual', 'pend') : ''));
    var j = Math.round((x.volume || 0) * (x.harga_satuan || 0)), kabel = ext && x.bagian === 'II' && /twist/i.test(x.nama_item);
    if (baca) return '<tr><td data-l="No" class="m">' + no + '</td><td class="jd">' + e(x.nama_item) + '</td><td data-l="Satuan" class="m">' + e(x.satuan) + '</td><td data-l="Volume" class="r">' + UI.vol(x.volume) + '</td><td data-l="Harga Satuan" class="r">' + rp(x.harga_satuan) + '</td><td data-l="Jumlah" class="r tebal">' + rp(j) + '</td><td data-l="Keterangan" class="m">' + e(x.keterangan) + '</td><td></td></tr>';
    var inp = function (k, kls, v, mode, l) { return '<input class="in ' + kls + '" id="ed-' + i + '-' + k + '" data-i="edSel" data-n="' + i + '" data-k="' + k + '" value="' + e(v) + '" ' + (mode ? 'inputmode="' + mode + '" ' : '') + 'autocomplete="off" aria-label="' + l + ' baris ' + no + '">'; };
    return '<tr><td data-l="No" class="m">' + no + '</td><td class="jd" data-l="Deskripsi">' + (dariDaftar ? '<span>' + e(x.nama_item) + ' ' + (label || '') + '</span>' : '<span style="display:grid;gap:4px;flex:1">' + inp('nama_item', 'nama', x.nama_item, '', 'Deskripsi') + (label ? '<span>' + label + '</span>' : '') + '</span>') + '</td><td data-l="Satuan">' + (dariDaftar ? '<span class="m">' + e(x.satuan) + '</span>' : inp('satuan', 'sat', x.satuan, '', 'Satuan')) + '</td><td data-l="Volume" class="r">' + (ext && x.bagian === 'I' ? UI.vol(x.volume) : '<span class="volw">' + inp('volume', 'vol r', x.volume ? UI.vol(x.volume) : '', 'decimal', 'Volume') + (kabel ? '<span class="saran">Ingat: 50 m termasuk paket</span>' : '') + '</span>') + '</td><td data-l="Harga Satuan" class="r">' + (kunci ? (E.tungguHarga && x.bagian === 'I' ? '<span class="m">Memuat…</span>' : rp(x.harga_satuan)) : inp('harga_satuan', 'hrg r', x.harga_satuan ? UI.fmt(x.harga_satuan) : '', 'numeric', 'Harga satuan')) + '</td><td data-l="Jumlah" class="r tebal" id="jml-' + i + '">' + rp(j) + '</td><td data-l="Keterangan">' + inp('keterangan', 'ket', x.keterangan, '', 'Keterangan') + '</td><td class="aksi">' + (ext && x.bagian === 'I' ? '' : '<button class="hapus" data-a="edHapus" data-n="' + i + '" aria-label="Hapus baris ' + no + '">' + UI.ik('x') + '</button>') + '</td></tr>';
  }
  function ringkas() {
    var t = D.hitungTotal(E.baris), ext = E.jenis === 'EXTERNAL', baca = E.status !== 'Draft', v = ' data-v="' + e(E.no) + '"', rev = E.status === 'Final' && !D.rabDraft(S.db, E.id_site, E.jenis);
    var tb = function (u) { return baca ? (ext ? '<a class="btn u penuh" href="#/pratinjau/' + encodeURIComponent(E.no) + '">Pratinjau PDF</a><button class="btn penuh" data-a="unduhPdf"' + v + '>Unduh PDF</button>' : '<button class="btn u penuh" data-a="unduhXls"' + v + '>Unduh Excel</button>') + (rev ? '<button class="btn p penuh" data-a="revisi"' + v + '>Buat Revisi</button>' : '') : '<button class="btn u penuh" data-a="edFinal">Finalkan</button><button class="btn penuh" data-a="edSimpan">Simpan Draft</button>' + (ext ? '<button class="btn p penuh" data-a="edPratinjau">Pratinjau PDF</button>' : (E.no && !E.kotor ? '<button class="btn p penuh" data-a="unduhXls"' + v + '>Unduh Excel</button>' : '')); };
    if (ext) return '<section class="kartu mint"><h2>Ringkasan RAB External</h2><div style="margin:12px 0"><div class="angka"><span class="m">Subtotal I</span><b class="tebal">' + rp(t.I) + '</b></div><div class="angka"><span class="m">Subtotal II</span><b class="tebal">' + rp(t.II) + '</b></div></div><p class="m k">Total Penawaran</p><p class="besar" style="font-size:26px;margin-bottom:16px" id="ed-total">' + rp(t.total) + '</p><div style="display:grid;gap:10px">' + tb() + '</div></section>';
    var a = acuanTotal(), m = D.margin(a, t.total); return '<section class="kartu hero"><div class="baris antara"><span class="m">Margin</span><span class="persen' + (m.rp < 0 ? ' min' : '') + '">' + UI.persen(m.persen) + '</span></div><p class="besar" style="font-size:26px;margin:8px 0 12px' + (m.rp < 0 ? ';color:#FF9C9C' : '') + '" id="ed-total">' + rp(m.rp) + '</p><div class="angka"><span class="m">RAB External</span><b class="tebal">' + rp(a) + '</b></div><div class="angka"><span class="m">RAB Internal</span><b class="tebal">' + rp(t.total) + '</b></div><div class="rel" style="background:#3A3748;margin:10px 0 18px"><i style="width:' + (a ? Math.min(100, t.total / a * 100) : 0) + '%;background:' + (m.rp < 0 ? 'var(--bad)' : 'var(--pos)') + '"></i></div><div style="display:grid;gap:10px">' + tb() + '</div></section>';
  }
  function acuanTotal() { var r = E.no && E.status !== 'Draft' && S.db.ambil('RAB', E.no), a = r ? S.db.ambil('RAB', r.no_rab_acuan) : D.rabFinal(S.db, E.id_site, 'EXTERNAL'); return a ? a.total : 0; }
  function hitung(i) {
    var t = D.hitungTotal(E.baris), set = function (id, v) { var x = document.getElementById(id); if (x) x.textContent = v; };
    if (i !== undefined) set('jml-' + i, rp(Math.round((E.baris[i].volume || 0) * (E.baris[i].harga_satuan || 0)))); set('sub-I', rp(t.I)); set('sub-II', rp(t.II)); document.getElementById('ringkas').innerHTML = ringkas();
  }
  function kotor() { E.kotor = true; }
  function hargaBeda(s) { return E.baris.filter(function (b) { return hargaKini(b, s) !== b.harga_satuan; }).length; }
  function hargaKini(b, s) { var h = b.bagian === 'I' ? hargaNC(s) : hargaItem(s, b.nama_item); return h ? h : b.harga_satuan; }

  function simpan(final, setuju) {
    var baru = !E.no, x = E; if (x.tungguHarga) { UI.toast('Harga New Connection masih dimuat. Coba sebentar lagi.', true); return; }
    try {
      var no = Store.tulis('rab.simpan', { no_rab: x.no, id_site: x.id_site, jenis: x.jenis, tanggal: x.tanggal, catatan: x.catatan, detail: x.baris.map(function (b) { return { bagian: b.bagian, nama_item: b.nama_item, satuan: b.satuan, volume: b.volume, harga_satuan: b.harga_satuan, keterangan: b.keterangan }; }), finalkan: !!final, setuju_negatif: !!setuju });
      delete simpanan[x.kunci]; UI.toast(final ? 'RAB difinalkan' : 'Draft tersimpan'); var alamat = '#/rab-' + x.jenis.toLowerCase() + '/' + encodeURIComponent(no); if (baru) location.replace(alamat); else App.gambar(); return no;
    } catch (er) { UI.toast(er.message, true); }
  }
  var A = {
    edSel: function (el) { var b = E.baris[+el.dataset.n], k = el.dataset.k; if (k === 'harga_satuan') { UI.uangMasuk(el); b[k] = UI.baca(el.value) || 0; } else if (k === 'volume') { b[k] = UI.baca(el.value); el.setAttribute('aria-invalid', !(b[k] > 0)); } else b[k] = el.value; kotor(); if (k === 'harga_satuan' || k === 'volume') hitung(+el.dataset.n); },
    edIsi: function (el) { E[el.dataset.k] = el.value; kotor(); },
    edHapus: function (el) { E.baris.splice(+el.dataset.n, 1); kotor(); App.gambar(); },
    edTambah: function (el, v) { E.baris.push({ bagian: v, nama_item: '', satuan: 'Ls', volume: 1, harga_satuan: 0, keterangan: '' }); kotor(); App.gambar(); var x = document.getElementById('ed-' + (E.baris.length - 1) + '-nama_item'); if (x) x.focus(); },
    edSelisih: function () { E.baris.push({ bagian: 'II', nama_item: D.SELISIH_DAYA, satuan: 'Ls', volume: 1, harga_satuan: 0, keterangan: 'Penyesuaian daya' }); kotor(); App.gambar(); var x = document.getElementById('ed-' + (E.baris.length - 1) + '-harga_satuan'); if (x) x.focus(); },
    edSegar: function () { var s = S.db.ambil('Site', E.id_site); E.baris = E.baris.map(function (b) { return b.bagian === 'I' ? D.barisNewConnection(s, hargaNC(s)) : D.salin(b, { harga_satuan: hargaKini(b, s) }); }); kotor(); App.gambar(); },
    edSalinExt: function () { var ext = D.rabFinal(S.db, E.id_site, 'EXTERNAL'), ada = {}, n = 0; E.baris.forEach(function (b) { ada[b.nama_item] = 1; }); D.itemInternal(S.db, ext.no_rab).forEach(function (b) { if (!ada[b.nama_item]) { E.baris.push(b); n++; } }); if (n) kotor(); App.gambar(); UI.toast(n ? n + ' item baru disalin' : 'Tidak ada item baru di RAB External'); },
    edPilih: function () {
      var s = S.db.ambil('Site', E.id_site), h = barisHarga(s); if (!h) { Store.hargaArea(s.area).then(function (x) { if (x) A.edPilih(); else UI.toast('Harga belum diimpor.', true); }, function (er) { UI.toast(er.message, true); }); return; }
      var ada = {}; E.baris.forEach(function (b) { ada[b.nama_item] = 1; }); var l = h.h.item.filter(function (n) { var m = S.db.ambil('Master_Item', n); return !m || m.aktif; });
      UI.dialog({ judul: 'Daftar Harga ' + s.kabupaten, kelas: 'tengah lebar', isi: '<label class="cari">' + UI.ik('cari') + '<input class="in" type="search" placeholder="Cari item" aria-label="Cari item"></label><div>' + l.map(function (n) { var m = S.db.ambil('Master_Item', n), hr = hargaItem(s, n); return '<label class="pilih" data-n="' + e(n.toLowerCase()) + '"><input type="checkbox" value="' + e(n) + '"' + (ada[n] ? ' disabled' : '') + '><span>' + e(n) + (ada[n] ? ' <span class="m k">sudah ada</span>' : '') + '<br><span class="m k">' + e(m ? m.satuan : 'Ls') + '</span></span><b class="tebal">' + (hr ? rp(hr) : 'Isi manual') + '</b></label>'; }).join('') + '</div>', kaki: '<button class="btn" data-tutup type="button">Batal</button><button class="btn u" data-ya type="button" disabled>Tambahkan</button>', siap: function (d) {
        var y = d.querySelector('[data-ya]'), q = d.querySelector('input[type=search]'); q.oninput = function () { var w = q.value.toLowerCase().split(/\s+/); d.querySelectorAll('.pilih').forEach(function (p) { p.hidden = !w.every(function (z) { return p.dataset.n.indexOf(z) >= 0; }); p.style.display = p.hidden ? 'none' : ''; }); };
        d.addEventListener('change', function () { var n = d.querySelectorAll('.pilih input:checked').length; y.disabled = !n; y.textContent = n ? 'Tambahkan (' + n + ')' : 'Tambahkan'; });
        y.onclick = function () { d.querySelectorAll('.pilih input:checked').forEach(function (c) { var m = S.db.ambil('Master_Item', c.value); E.baris.push({ bagian: 'II', nama_item: c.value, satuan: m ? m.satuan : 'Ls', volume: 1, harga_satuan: hargaItem(s, c.value) || 0, keterangan: s.kabupaten }); }); kotor(); d.close(); App.gambar(); };
      } });
    },
    edSimpan: function () { simpan(false); },
    edPratinjau: function () { var no = E.kotor || !E.no ? simpan(false) : E.no; if (no) location.hash = '#/pratinjau/' + encodeURIComponent(no); },
    edFinal: function () {
      var t = D.hitungTotal(E.baris).total, neg = E.jenis === 'INTERNAL' && t > acuanTotal(), nol = E.baris.filter(function (b) { return !b.harga_satuan; }).length, x = E;
      UI.tanya(neg ? 'Margin negatif' : 'Finalkan RAB?', (neg ? 'Total RAB Internal melebihi RAB External sebesar ' + rp(t - acuanTotal()) + '. ' : '') + (nol ? nol + ' baris masih berharga Rp0. ' : '') + 'RAB Final terkunci dan hanya dapat diubah lewat revisi.', neg ? 'Tetap Finalkan' : 'Finalkan').then(function (ya) { if (ya && E === x) simpan(true, neg); });
    }
  };
  return { tampil: tampil, A: A, hargaNC: hargaNC, adaKotor: function () { return Object.keys(simpanan).some(function (k) { return simpanan[k].kotor; }); }, ganti: function (a, b) { Object.keys(simpanan).forEach(function (k) { var x = simpanan[k]; if (x.no === a) { x.no = b; delete simpanan[k]; x.kunci = x.jenis + ':' + b; simpanan[x.kunci] = x; } if (x.id_site === a) x.id_site = b; }); } };
})();
