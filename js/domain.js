/* Domain.gs — Aturan bisnis aplikasi (skema tabel, validasi, nomor RAB, margin, status).
   Berkas ini SAMA PERSIS dengan frontend/js/domain.js: server memakainya sebagai penentu akhir,
   browser memakainya supaya layar langsung berubah tanpa menunggu server. */
var Domain = (function () {
  'use strict';

  /* ---------- Skema: nama kolom, akhiran :n = angka, :b = TRUE/FALSE, tanpa akhiran = teks */
  function def(kunci, kolom) {
    return { kunci: kunci.split(' '), kolom: kolom.split(' ').map(function (k) { var p = k.split(':'); return { n: p[0], t: p[1] || 't' }; }) };
  }
  var SKEMA = {
    Site: def('id_site', 'id_site nama_site nama_pelanggan operator daya_va:n rek_listrik_2bln:b area kabupaten provinsi status_progres folder_id dibuat_pada diubah_pada arsip:b'),
    RAB: def('no_rab', 'no_rab id_site jenis revisi:n no_rab_acuan tanggal total:n status catatan file_id'),
    RAB_Detail: def('id_detail', 'id_detail no_rab bagian urutan:n nama_item satuan volume:n harga_satuan:n jumlah:n keterangan'),
    Pengajuan_Dana: def('id_pengajuan', 'id_pengajuan id_site jenis penerima nominal:n tanggal_pengajuan jatuh_tempo status tanggal_bayar bukti_file_id catatan'),
    PO: def('id_po', 'id_po no_po id_site no_rab_external nilai_rab:n nilai_po:n selisih:n tanggal_po status file_id catatan'),
    Master_Wilayah: def('provinsi kabupaten', 'area provinsi kabupaten aktif:b'),
    Master_Daya: def('daya_va', 'daya_va:n kolom_harga kolom_harga_rek_listrik aktif:b'),
    Master_Item: def('nama_item', 'nama_item kategori satuan harga_internal_terakhir:n aktif:b'),
    Master_Biaya_Internal: def('biaya', 'biaya dasar_hitung nilai:n bagian satuan aktif:b'),
    Master_Operator: def('operator', 'operator aktif:b'),
    Pengaturan: def('kunci', 'kunci nilai')
  };

  var STATUS = ['Data Site', 'RAB External', 'RAB Internal', 'Pengajuan Dana', 'PO Diterima', 'Selesai'];
  var AREA = { 'Jawa Timur': 38, 'Jawa Tengah': 40, 'Jabo': 14, 'Balnus': 41, 'Sumbagsel': 60, 'Kalimantan': 56 };
  var JENIS_DANA = ['BP/UJL', 'Pelunasan', 'Retensi'];
  var ALUR_DANA = { 'Draft': ['Diajukan', 'Dibatalkan'], 'Diajukan': ['Dibayar', 'Dibatalkan'], 'Dibayar': ['Diajukan'], 'Dibatalkan': [] };
  var STATUS_PO = ['Menunggu PO', 'Diterima', 'Dibatalkan'];
  var SETELAN = ['nama_perusahaan', 'alamat', 'kota', 'kontak', 'logo_file_id', 'nama_pembuat', 'jabatan', 'ttd_file_id', 'format_nomor_rab', 'format_nomor_rab_internal'];
  var FORMAT_EXT = 'RAB-EXT/{YYYY}/{MM}/{NNN}', FORMAT_INT = 'RAB-INT/{YYYY}/{MM}/{NNN}';
  var SELISIH_DAYA = 'Selisih Daya PLN';

  /* ---------- Alat bantu */
  function gagal(pesan) { var e = new Error(pesan); e.bisnis = true; throw e; }
  function teks(v, maks) { return String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, maks || 200); }
  function wajib(v, label, maks) { var s = teks(v, maks); if (!s) gagal(label + ' wajib diisi.'); return s; }
  function angka(v, label) { var n = typeof v === 'number' ? v : (v === '' || v === null || v === undefined ? NaN : Number(v)); if (!isFinite(n)) gagal(label + ' harus berupa angka.'); if (n < 0) gagal(label + ' tidak boleh negatif.'); return n; }
  function tanggal(v, label, opsional) {
    var s = teks(v, 10); if (!s && opsional) return '';
    var m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/), d = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    if (!m || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) gagal(label + ' wajib diisi dengan tanggal yang benar.');
    return s;
  }
  function kunciDari(tabel, baris) { return SKEMA[tabel].kunci.map(function (k) { return String(baris[k]); }).join('|'); }
  function salin(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; for (k in (b || {})) o[k] = b[k]; return o; }
  function daftar(v) { return Array.isArray(v) ? v : []; }

  /* Bentuk ringkas (array) untuk cache & pengiriman */
  function kemas(tabel, baris) { return SKEMA[tabel].kolom.map(function (k) { return baris[k.n]; }); }
  function urai(tabel, larik) { var o = {}; SKEMA[tabel].kolom.forEach(function (k, i) { o[k.n] = rapikan(k.t, larik[i]); }); return o; }
  function rapikan(tipe, v) {
    if (tipe === 'n') return typeof v === 'number' ? v : (Number(v) || 0);
    if (tipe === 'b') return v === true || String(v).toUpperCase() === 'TRUE';
    return v === undefined || v === null ? '' : String(v);
  }

  /* ---------- Database kecil di memori dengan jurnal (bisa dibatalkan) */
  function buatDb(muat) {
    var peta = {}, ubah = {}, hapus = {}, jurnal = null;
    function t(nama) {
      if (!SKEMA[nama]) throw new Error('Tabel tidak dikenal: ' + nama);
      if (!peta[nama]) { var m = new Map(); muat(nama).forEach(function (r) { m.set(kunciDari(nama, r), r); }); peta[nama] = m; ubah[nama] = {}; hapus[nama] = {}; }
      return peta[nama];
    }
    function catat(nama, k) { if (jurnal) jurnal.push([nama, k, peta[nama].get(k), ubah[nama][k], hapus[nama][k]]); }
    return {
      semua: function (nama) { return Array.from(t(nama).values()); },
      ambil: function (nama, k) { return t(nama).get(String(k)); },
      simpan: function (nama, baris) {
        t(nama); var o = {}; SKEMA[nama].kolom.forEach(function (c) { o[c.n] = rapikan(c.t, baris[c.n]); });
        var k = kunciDari(nama, o); catat(nama, k); peta[nama].set(k, o); ubah[nama][k] = o; delete hapus[nama][k]; return o;
      },
      buang: function (nama, k) { t(nama); if (!peta[nama].has(k)) return; catat(nama, k); peta[nama].delete(k); delete ubah[nama][k]; hapus[nama][k] = true; },
      mulai: function () { jurnal = []; },
      selesai: function () { jurnal = null; },
      batal: function () {
        (jurnal || []).reverse().forEach(function (j) {
          if (j[2] === undefined) peta[j[0]].delete(j[1]); else peta[j[0]].set(j[1], j[2]);
          if (j[3] === undefined) delete ubah[j[0]][j[1]]; else ubah[j[0]][j[1]] = j[3];
          if (j[4] === undefined) delete hapus[j[0]][j[1]]; else hapus[j[0]][j[1]] = j[4];
        }); jurnal = null;
      },
      termuat: function () { return Object.keys(peta); },
      perubahan: function () { return { ubah: ubah, hapus: hapus }; }
    };
  }

  /* ---------- Bacaan */
  function rabSite(db, id, jenis) { return db.semua('RAB').filter(function (r) { return r.id_site === id && r.jenis === jenis; }).sort(function (a, b) { return b.revisi - a.revisi; }); }
  function pilihStatus(l, s) { return l.filter(function (r) { return r.status === s; })[0] || null; }
  function rabFinal(db, id, jenis) { return pilihStatus(rabSite(db, id, jenis), 'Final'); }
  function rabDraft(db, id, jenis) { return pilihStatus(rabSite(db, id, jenis), 'Draft'); }
  function detailRab(db, no) { return db.semua('RAB_Detail').filter(function (d) { return d.no_rab === no; }).sort(function (a, b) { return a.bagian === b.bagian ? a.urutan - b.urutan : (a.bagian < b.bagian ? -1 : 1); }); }
  function setelan(db) { var o = {}; db.semua('Pengaturan').forEach(function (r) { o[r.kunci] = r.nilai; }); return o; }
  function margin(ext, int) { var rp = ext - int; return { rp: rp, persen: int > 0 ? rp / int * 100 : 0 }; }
  function perluDitinjau(db, rabInt) {
    if (!rabInt || rabInt.jenis !== 'INTERNAL' || rabInt.status === 'Digantikan') return false;
    var e = rabFinal(db, rabInt.id_site, 'EXTERNAL'); return !!e && e.no_rab !== rabInt.no_rab_acuan;
  }
  function hitungTotal(detail) {
    var s = { I: 0, II: 0, total: 0 };
    detail.forEach(function (d) { var j = Math.round((Number(d.volume) || 0) * (Number(d.harga_satuan) || 0)); s[d.bagian] += j; s.total += j; });
    return s;
  }
  function totalDana(db, id, kecuali) {
    return db.semua('Pengajuan_Dana').reduce(function (a, d) { return d.id_site === id && d.status !== 'Dibatalkan' && d.id_pengajuan !== kecuali ? a + d.nominal : a; }, 0);
  }
  function syaratSelesai(db, id) {
    var dana = db.semua('Pengajuan_Dana').filter(function (d) { return d.id_site === id && d.status !== 'Dibatalkan'; });
    var po = db.semua('PO').some(function (p) { return p.id_site === id && p.status === 'Diterima'; });
    if (!po) return 'PO belum diterima.';
    if (!dana.length) return 'Belum ada pengajuan dana.';
    if (dana.some(function (d) { return d.status !== 'Dibayar'; })) return 'Masih ada pengajuan dana yang belum dibayar.';
    return '';
  }
  function hitungStatus(db, site) {
    var id = site.id_site;
    if (site.status_progres === 'Selesai' && !syaratSelesai(db, id)) return 'Selesai';
    if (db.semua('PO').some(function (p) { return p.id_site === id && p.status === 'Diterima'; })) return 'PO Diterima';
    if (db.semua('Pengajuan_Dana').some(function (d) { return d.id_site === id && d.status !== 'Dibatalkan'; })) return 'Pengajuan Dana';
    if (rabFinal(db, id, 'EXTERNAL')) return rabFinal(db, id, 'INTERNAL') ? 'RAB Internal' : 'RAB External';
    return 'Data Site';
  }
  function segarkanStatus(db, id, ctx) {
    var s = db.ambil('Site', id); if (!s) return; var baru = hitungStatus(db, s);
    if (baru !== s.status_progres) db.simpan('Site', salin(s, { status_progres: baru, diubah_pada: ctx.now }));
  }

  /* ---------- Nomor & ID */
  function nomorUrut(db, tabel, kolom, awalan) {
    var maks = 0; db.semua(tabel).forEach(function (r) { if (r[kolom].indexOf(awalan) === 0) maks = Math.max(maks, parseInt(r[kolom].slice(awalan.length), 10) || 0); });
    return awalan + ('0000' + (maks + 1)).slice(-Math.max(4, String(maks + 1).length));
  }
  function nomorRab(db, jenis, tgl) {
    var s = setelan(db), f = jenis === 'EXTERNAL' ? (s.format_nomor_rab || FORMAT_EXT) : (s.format_nomor_rab_internal || FORMAT_INT);
    f = f.replace(/\{YYYY\}/g, tgl.slice(0, 4)).replace(/\{YY\}/g, tgl.slice(2, 4)).replace(/\{MM\}/g, tgl.slice(5, 7));
    var p = f.split('{NNN}'), esc = function (x) { return x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
    var re = new RegExp('^' + esc(p[0]) + '(\\d+)' + esc(p[1] || '') + '(-R\\d+)?$'), maks = 0;
    db.semua('RAB').forEach(function (r) { var m = r.no_rab.match(re); if (m) maks = Math.max(maks, +m[1]); });
    var n = String(maks + 1); while (n.length < 3) n = '0' + n;
    return p[0] + n + (p[1] || '');
  }

  /* ---------- Wilayah & harga */
  function normWil(s) {
    return String(s || '').toLowerCase().replace(/\badministrasi\b|\badm\b\.?/g, ' ').replace(/\bkabupaten\b|\bkab\b\.?/g, 'kab ').replace(/\bkepulauan\b|\bkep\b\.?/g, 'kep ')
      .replace(/\bd\.?\s?i\.?\s+(?=yog|jog)|\bdaerah istimewa\b/g, 'di ').replace(/\bd\.?k\.?i\.?\b/g, 'dki ').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function kunciWil(prov, kab) { return normWil(prov) + '|' + normWil(kab); }
  function areaDari(prov, kab) {
    var p = normWil(prov), k = normWil(kab);
    if (/kalimantan/.test(p)) return 'Kalimantan';
    if (/jawa timur|jatim/.test(p)) return 'Jawa Timur';
    if (/jawa tengah|jateng|yogyakarta|jogja/.test(p)) return 'Jawa Tengah';
    if (/^bali$|nusa tenggara|^ntb$|^ntt$/.test(p)) return 'Balnus';
    if (/sumatera selatan|sumatra selatan|sumsel|lampung|bengkulu|jambi|bangka/.test(p)) return 'Sumbagsel';
    if (/jakarta/.test(p)) return 'Jabo';
    if (/jawa barat|jabar/.test(p) && /^(kab |kota )?(bogor|bekasi|depok)$/.test(k)) return 'Jabo';
    if (/banten/.test(p) && /^(kab |kota )?tangerang( selatan)?$/.test(k)) return 'Jabo';
    return '';
  }
  /* "13,2/13,9 kVA + Rek. Listrik 2 Bln" → { va:[13200,13900], rek:true } */
  function bacaKolomDaya(h) {
    var s = String(h), rek = /rek/i.test(s);
    s = s.replace(/2\s*(bln|bulan|bl)\b/gi, ' ');
    var va = (s.match(/\d+(?:[.,]\d+)*/g) || []).map(function (x) {
      if (/^\d{1,3}([.,]\d{3})+$/.test(x)) return Number(x.replace(/[.,]/g, ''));
      var n = Number(x.replace(',', '.')); return n >= 400 ? n : Math.round(n * 1000);
    });
    return { va: va, rek: rek };
  }
  function tebakSatuan(nama) {
    if (/aks?esoris|accessor|jasa|box|panel|grounding|pondasi|ls\b/i.test(nama)) return 'Ls';
    if (/kabel|cable|twist|nyy|nfa|nya|bcc/i.test(nama)) return 'M';
    if (/tiang|pole/i.test(nama)) return 'Btg';
    return 'Ls';
  }
  function kategoriItem(nama) { return /kabel|cable|twist/i.test(nama) ? 'Kabel' : (/tiang|pole/i.test(nama) ? 'Tiang' : 'Material'); }
  function kolomMeta(h) { return /^\s*(id\b|id_|no\.?\s*$|kode|nama[ _]prov|provinsi|province|prov\b|(nama[ _])?(kab\b|kabupaten|kota\b|regency)|area\b|region\b)/i.test(String(h)); }
  function cariKolom(header) {
    var h = header.map(String), idx = function (re) { for (var i = 0; i < h.length; i++) if (re.test(h[i])) return i; return -1; };
    var prov = idx(/^\s*(nama[ _])?prov/i), kab = idx(/^\s*(nama[ _])?(kab\b|kabupaten|kota\b|regency)/i);
    return { prov: prov, kab: kab, harga: h.map(function (x, i) { return { i: i, n: x.trim() }; }).filter(function (x) { return x.n && x.i !== prov && x.i !== kab && !kolomMeta(x.n); }) };
  }
  function angkaHarga(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    var s = String(v === null || v === undefined ? '' : v).replace(/rp|idr|\s/gi, ''); if (!s || s === '-') return 0;
    if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else if (/\.\d{1,2}$/.test(s)) s = s.replace(/,/g, ''); else s = s.replace(/[.,]/g, '');
    return Number(s) || 0;
  }
  /* Pemeriksaan sebelum harga diterapkan (F-36) */
  function periksaHarga(tabel, kolomLama) {
    var c = cariKolom(tabel.header), h = { galat: [], peringatan: [], jumlah: 0, kolom: c.harga.map(function (x) { return x.n; }), area: {} }, ada = {}, nama = {}, kosong = 0, ganda = [], salah = 0;
    if (c.prov < 0) h.galat.push('Kolom provinsi tidak ditemukan.');
    if (c.kab < 0) h.galat.push('Kolom kabupaten tidak ditemukan.');
    if (!c.harga.length) h.galat.push('Tidak ada kolom harga.');
    c.harga.forEach(function (x) { if (nama[x.n]) h.galat.push('Judul kolom ganda: ' + x.n); nama[x.n] = 1; });
    if (h.galat.length) return h;
    tabel.baris.forEach(function (b) {
      if (!teks(b[c.kab])) return;
      h.jumlah++; var k = kunciWil(b[c.prov], b[c.kab]);
      if (ada[k]) ganda.push(b[c.kab] + ' (' + b[c.prov] + ')'); ada[k] = 1;
      var a = areaDari(b[c.prov], b[c.kab]); if (a) h.area[a] = (h.area[a] || 0) + 1;
      c.harga.forEach(function (x) { var v = b[x.i]; if (v === '' || v === null || v === undefined) kosong++; else if (angkaHarga(v) < 0 || (typeof v !== 'number' && !angkaHarga(v) && !/^\s*(rp)?\s*[0-]\s*$/i.test(v))) salah++; });
    });
    if (!h.jumlah) h.galat.push('Tidak ada baris kabupaten.');
    if (ganda.length) h.galat.push('Kabupaten ganda: ' + ganda.slice(0, 5).join(', ') + (ganda.length > 5 ? ' dan ' + (ganda.length - 5) + ' lainnya' : ''));
    if (salah) h.galat.push(salah + ' sel berisi harga yang bukan angka atau negatif.');
    var hilang = daftar(kolomLama).filter(function (n) { return !nama[n]; });
    if (hilang.length) h.galat.push('Kolom yang hilang dibanding harga sebelumnya: ' + hilang.slice(0, 6).join(', ') + (hilang.length > 6 ? ' …' : ''));
    if (kosong) h.peringatan.push(kosong + ' sel harga kosong (dianggap Rp0).');
    Object.keys(AREA).forEach(function (a) { if ((h.area[a] || 0) !== AREA[a]) h.peringatan.push('Area ' + a + ': ' + (h.area[a] || 0) + ' kabupaten/kota (PRD: ' + AREA[a] + ').'); });
    return h;
  }
  /* Sesuaikan Master_Wilayah, Master_Item, Master_Daya dengan isi harga */
  function sesuaikanMaster(db, harga, nc, satuan) {
    if (harga) {
      var c = cariKolom(harga.header), lama = {};
      db.semua('Master_Wilayah').forEach(function (w) { lama[kunciWil(w.provinsi, w.kabupaten)] = w; });
      harga.baris.forEach(function (b) {
        if (!teks(b[c.kab])) return; var a = areaDari(b[c.prov], b[c.kab]);
        if (a && !lama[kunciWil(b[c.prov], b[c.kab])]) db.simpan('Master_Wilayah', { area: a, provinsi: teks(b[c.prov]), kabupaten: teks(b[c.kab]), aktif: true });
      });
      c.harga.forEach(function (x) { if (!db.ambil('Master_Item', x.n)) db.simpan('Master_Item', { nama_item: x.n, kategori: kategoriItem(x.n), satuan: teks((satuan || {})[x.n], 12) || tebakSatuan(x.n), harga_internal_terakhir: 0, aktif: true }); });
    }
    if (nc) {
      var kol = cariKolom(nc.header).harga;
      db.semua('Master_Daya').forEach(function (d) {
        var cari = function (rek) { var k = kol.filter(function (x) { var b = bacaKolomDaya(x.n); return b.rek === rek && b.va.indexOf(d.daya_va) >= 0; })[0]; return k ? k.n : ''; };
        var ada = function (n) { return n && kol.some(function (x) { return x.n === n; }); };
        var a = ada(d.kolom_harga) ? d.kolom_harga : cari(false), r = ada(d.kolom_harga_rek_listrik) ? d.kolom_harga_rek_listrik : cari(true);
        if (a !== d.kolom_harga || r !== d.kolom_harga_rek_listrik) db.simpan('Master_Daya', salin(d, { kolom_harga: a, kolom_harga_rek_listrik: r }));
      });
    }
  }
  function kva(va) { return String(va / 1000).replace('.', ',') + ' kVA'; }
  function barisNewConnection(site, harga) {
    return { bagian: 'I', nama_item: 'PO PLN Daya ' + kva(site.daya_va) + (site.rek_listrik_2bln ? ' + Rek. Listrik 2 Bln' : ''), satuan: 'Ls', volume: 1, harga_satuan: harga || 0, keterangan: 'Paket New Connection' };
  }
  /* Isi awal RAB Internal dari RAB External + Master_Biaya_Internal */
  function awalInternal(db, site) {
    var ext = rabFinal(db, site.id_site, 'EXTERNAL'); if (!ext) gagal('RAB External harus Final lebih dahulu.');
    var biaya = db.semua('Master_Biaya_Internal').filter(function (b) { return b.aktif; });
    var baris = function (b) { var va = /va/i.test(b.dasar_hitung); return { bagian: b.bagian === 'II' ? 'II' : 'I', nama_item: b.biaya, satuan: va ? 'VA' : (b.satuan || 'Ls'), volume: va ? site.daya_va : 1, harga_satuan: b.nilai, keterangan: '' }; };
    var satu = biaya.filter(function (b) { return b.bagian !== 'II'; }).map(baris), dua = biaya.filter(function (b) { return b.bagian === 'II'; }).map(baris);
    return satu.concat(itemInternal(db, ext.no_rab), dua);
  }
  function itemInternal(db, noExt) {
    return detailRab(db, noExt).filter(function (d) { return d.bagian === 'II' && d.nama_item !== SELISIH_DAYA; }).map(function (d) {
      var m = db.ambil('Master_Item', d.nama_item);
      return { bagian: 'II', nama_item: d.nama_item, satuan: d.satuan, volume: d.volume, harga_satuan: m ? m.harga_internal_terakhir : 0, keterangan: d.keterangan };
    });
  }

  /* ---------- Aksi tulis. Setiap aksi mengembalikan kunci baris utamanya. */
  function ambilSite(db, id) { var s = db.ambil('Site', id); if (!s) gagal('Site tidak ditemukan.'); return s; }
  function ambilRab(db, no) { var r = db.ambil('RAB', no); if (!r) gagal('RAB tidak ditemukan.'); return r; }
  function tulisDetail(db, no, detail) {
    detailRab(db, no).forEach(function (d) { db.buang('RAB_Detail', d.id_detail); });
    var n = { I: 0, II: 0 };
    detail.forEach(function (d) { n[d.bagian]++; db.simpan('RAB_Detail', salin(d, { id_detail: no + '#' + d.bagian + '-' + n[d.bagian], no_rab: no, urutan: n[d.bagian], jumlah: Math.round(d.volume * d.harga_satuan) })); });
  }
  var AKSI = {
    'site.simpan': function (db, d, ctx) {
      var lama = d.id_site ? ambilSite(db, d.id_site) : null;
      var daya = db.ambil('Master_Daya', d.daya_va); if (!daya) gagal('Daya wajib dipilih dari daftar.');
      var op = db.ambil('Master_Operator', wajib(d.operator, 'Operator')); if (!op) gagal('Operator tidak ada di master.');
      var area = wajib(d.area, 'Area'), kab = wajib(d.kabupaten, 'Kabupaten'), prov = wajib(d.provinsi, 'Kabupaten');
      var w = db.ambil('Master_Wilayah', prov + '|' + kab); if (!w || w.area !== area) gagal('Kabupaten tidak sesuai dengan area.');
      if (d.rek_listrik_2bln && !daya.kolom_harga_rek_listrik) gagal('Daya ini tidak memiliki versi Rek. Listrik 2 Bln.');
      var id = lama ? lama.id_site : nomorUrut(db, 'Site', 'id_site', 'ST-');
      db.simpan('Site', salin(lama || { status_progres: 'Data Site', folder_id: '', dibuat_pada: ctx.now, arsip: false }, {
        id_site: id, nama_site: wajib(d.nama_site, 'Nama site', 120), nama_pelanggan: wajib(d.nama_pelanggan, 'Nama pelanggan', 120), operator: op.operator, daya_va: daya.daya_va,
        rek_listrik_2bln: !!d.rek_listrik_2bln, area: area, kabupaten: kab, provinsi: prov, diubah_pada: ctx.now
      }));
      return id;
    },
    'site.arsip': function (db, d, ctx) { var s = ambilSite(db, d.id_site); db.simpan('Site', salin(s, { arsip: !!d.arsip, diubah_pada: ctx.now })); return s.id_site; },
    'site.selesai': function (db, d, ctx) {
      var s = ambilSite(db, d.id_site), k = syaratSelesai(db, s.id_site); if (k) gagal(k);
      db.simpan('Site', salin(s, { status_progres: 'Selesai', diubah_pada: ctx.now })); return s.id_site;
    },
    'rab.simpan': function (db, d, ctx) {
      var lama = d.no_rab ? ambilRab(db, d.no_rab) : null, site = ambilSite(db, lama ? lama.id_site : d.id_site), jenis = lama ? lama.jenis : d.jenis;
      if (jenis !== 'EXTERNAL' && jenis !== 'INTERNAL') gagal('Jenis RAB tidak dikenal.');
      if (lama && lama.status !== 'Draft') gagal('RAB ' + lama.no_rab + ' sudah ' + lama.status + ' dan terkunci. Gunakan "Buat Revisi".');
      if (!lama && rabSite(db, site.id_site, jenis).length) gagal('Site ini sudah memiliki RAB ' + (jenis === 'EXTERNAL' ? 'External' : 'Internal') + '. Buka RAB tersebut atau buat revisi.');
      var ext = rabFinal(db, site.id_site, 'EXTERNAL');
      if (jenis === 'INTERNAL' && !ext) gagal('RAB Internal hanya dapat dibuat setelah RAB External Final.');
      var tgl = tanggal(d.tanggal, 'Tanggal RAB');
      if (daftar(d.detail).length > 300) gagal('Maksimal 300 baris per RAB.');
      var detail = daftar(d.detail).map(function (x) {
        var nama = wajib(x.nama_item, 'Nama item'); if (x.bagian !== 'I' && x.bagian !== 'II') gagal('Bagian RAB tidak dikenal.');
        var vol = angka(x.volume, 'Volume ' + nama); if (!(vol > 0)) gagal('Volume ' + nama + ' harus lebih dari 0.');
        return { bagian: x.bagian, nama_item: nama, satuan: teks(x.satuan, 20) || 'Ls', volume: vol, harga_satuan: angka(x.harga_satuan, 'Harga ' + nama), keterangan: teks(x.keterangan, 200) };
      });
      if (d.finalkan && !detail.length) gagal('RAB Final minimal berisi satu item.');
      var total = hitungTotal(detail).total;
      if (d.finalkan && jenis === 'INTERNAL' && total > ext.total && !d.setuju_negatif) gagal('Margin negatif. Konfirmasi diperlukan sebelum RAB difinalkan.');
      var no = lama ? lama.no_rab : nomorRab(db, jenis, tgl);
      if (d.finalkan) rabSite(db, site.id_site, jenis).forEach(function (r) { if (r.status === 'Final') db.simpan('RAB', salin(r, { status: 'Digantikan' })); });
      db.simpan('RAB', salin(lama || { revisi: 0, file_id: '' }, { no_rab: no, id_site: site.id_site, jenis: jenis, no_rab_acuan: jenis === 'INTERNAL' ? ext.no_rab : '', tanggal: tgl, total: total, status: d.finalkan ? 'Final' : 'Draft', catatan: teks(d.catatan, 500) }));
      tulisDetail(db, no, detail);
      if (jenis === 'INTERNAL') detail.forEach(function (x) { var m = x.bagian === 'II' && db.ambil('Master_Item', x.nama_item); if (m && x.harga_satuan > 0 && m.harga_internal_terakhir !== x.harga_satuan) db.simpan('Master_Item', salin(m, { harga_internal_terakhir: x.harga_satuan })); });
      segarkanStatus(db, site.id_site, ctx); return no;
    },
    'rab.revisi': function (db, d, ctx) {
      var r = ambilRab(db, d.no_rab); if (r.status !== 'Final') gagal('Hanya RAB Final yang dapat direvisi.');
      if (rabDraft(db, r.id_site, r.jenis)) gagal('Masih ada draft revisi yang belum difinalkan.');
      var rev = rabSite(db, r.id_site, r.jenis)[0].revisi + 1, no = r.no_rab.replace(/-R\d+$/, '') + '-R' + rev;
      db.simpan('RAB', salin(r, { no_rab: no, revisi: rev, status: 'Draft', tanggal: ctx.now.slice(0, 10), file_id: '' }));
      tulisDetail(db, no, detailRab(db, r.no_rab)); return no;
    },
    'rab.hapus': function (db, d) {
      var r = ambilRab(db, d.no_rab); if (r.status !== 'Draft') gagal('Hanya draft yang dapat dihapus.');
      detailRab(db, r.no_rab).forEach(function (x) { db.buang('RAB_Detail', x.id_detail); }); db.buang('RAB', r.no_rab); return r.no_rab;
    },
    'dana.simpan': function (db, d, ctx) {
      var lama = d.id_pengajuan ? db.ambil('Pengajuan_Dana', d.id_pengajuan) : null; if (d.id_pengajuan && !lama) gagal('Pengajuan dana tidak ditemukan.');
      if (lama && lama.status !== 'Draft' && lama.status !== 'Diajukan') gagal('Pengajuan yang sudah ' + lama.status + ' tidak dapat diubah.');
      var site = ambilSite(db, lama ? lama.id_site : d.id_site); if (!rabFinal(db, site.id_site, 'INTERNAL')) gagal('RAB Internal site ini belum Final.');
      if (JENIS_DANA.indexOf(d.jenis) < 0) gagal('Jenis pengajuan wajib dipilih.');
      var nom = angka(d.nominal, 'Nominal'); if (!(nom > 0)) gagal('Nominal harus lebih dari 0.');
      var id = lama ? lama.id_pengajuan : nomorUrut(db, 'Pengajuan_Dana', 'id_pengajuan', 'DN-');
      db.simpan('Pengajuan_Dana', salin(lama || { tanggal_bayar: '', bukti_file_id: '' }, {
        id_pengajuan: id, id_site: site.id_site, jenis: d.jenis, penerima: teks(d.penerima, 120), nominal: Math.round(nom), tanggal_pengajuan: tanggal(d.tanggal_pengajuan, 'Tanggal pengajuan'),
        jatuh_tempo: tanggal(d.jatuh_tempo, 'Tanggal jatuh tempo', d.jenis !== 'Retensi'), status: lama ? lama.status : (d.status === 'Diajukan' ? 'Diajukan' : 'Draft'), catatan: teks(d.catatan, 500)
      }));
      segarkanStatus(db, site.id_site, ctx); return id;
    },
    'dana.status': function (db, d, ctx) {
      var r = db.ambil('Pengajuan_Dana', d.id_pengajuan); if (!r) gagal('Pengajuan dana tidak ditemukan.');
      if ((ALUR_DANA[r.status] || []).indexOf(d.status) < 0) gagal('Status ' + r.status + ' tidak dapat diubah menjadi ' + d.status + '.');
      db.simpan('Pengajuan_Dana', salin(r, { status: d.status, tanggal_bayar: d.status === 'Dibayar' ? tanggal(d.tanggal_bayar, 'Tanggal bayar') : '' }));
      segarkanStatus(db, r.id_site, ctx); return r.id_pengajuan;
    },
    'po.simpan': function (db, d, ctx) {
      var lama = d.id_po ? db.ambil('PO', d.id_po) : null; if (d.id_po && !lama) gagal('PO tidak ditemukan.');
      var site = ambilSite(db, lama ? lama.id_site : d.id_site), ext = rabFinal(db, site.id_site, 'EXTERNAL'); if (!ext) gagal('RAB External site ini belum Final.');
      if (STATUS_PO.indexOf(d.status) < 0) gagal('Status PO tidak dikenal.');
      var terima = d.status === 'Diterima', no = terima ? wajib(d.no_po, 'Nomor PO', 80) : teks(d.no_po, 80);
      if (no && db.semua('PO').some(function (p) { return p.no_po.toLowerCase() === no.toLowerCase() && (!lama || p.id_po !== lama.id_po); })) gagal('Nomor PO ' + no + ' sudah dipakai.');
      var nilai = Math.round(angka(d.nilai_po, 'Nilai PO')); if (terima && !(nilai > 0)) gagal('Nilai PO harus lebih dari 0.');
      var id = lama ? lama.id_po : nomorUrut(db, 'PO', 'id_po', 'PO-');
      db.simpan('PO', salin(lama || { file_id: '' }, { id_po: id, no_po: no, id_site: site.id_site, no_rab_external: ext.no_rab, nilai_rab: ext.total, nilai_po: nilai, selisih: nilai - ext.total, tanggal_po: tanggal(d.tanggal_po, 'Tanggal PO', !terima), status: d.status, catatan: teks(d.catatan, 500) }));
      segarkanStatus(db, site.id_site, ctx); return id;
    },
    'berkas.catat': function (db, d) {
      var f = teks(d.file_id, 100), p = { LOGO: 'logo_file_id', TTD: 'ttd_file_id' }[d.jenis];
      if (p) { db.simpan('Pengaturan', { kunci: p, nilai: f }); return p; }
      var t = { BUKTI: ['Pengajuan_Dana', 'bukti_file_id'], PO: ['PO', 'file_id'], RAB: ['RAB', 'file_id'] }[d.jenis], r = t && db.ambil(t[0], d.ref);
      if (!r) gagal('Tujuan berkas tidak ditemukan.'); var u = {}; u[t[1]] = f; db.simpan(t[0], salin(r, u)); return d.ref;
    },
    'pengaturan.simpan': function (db, d) {
      var g = salin(setelan(db), d), a = g.format_nomor_rab || FORMAT_EXT, b = g.format_nomor_rab_internal || FORMAT_INT;
      [a, b].forEach(function (f) { if (f.split('{NNN}').length !== 2) gagal('Format nomor RAB harus memuat {NNN} satu kali.'); if (f.indexOf('#') >= 0) gagal('Format nomor RAB tidak boleh memuat tanda #.'); });
      if (a === b) gagal('Format nomor RAB External dan Internal harus berbeda.');
      SETELAN.forEach(function (k) { if (d[k] !== undefined && !/_file_id$/.test(k)) db.simpan('Pengaturan', { kunci: k, nilai: teks(d[k], 300) }); }); return 'pengaturan';
    },
    'master.simpan': function (db, d) {
      var t = d.tabel; if (['Master_Wilayah', 'Master_Daya', 'Master_Item', 'Master_Biaya_Internal', 'Master_Operator'].indexOf(t) < 0) gagal('Master tidak dikenal.');
      var b = salin(d.baris || {}), k; SKEMA[t].kunci.forEach(function (n) { if (t === 'Master_Daya') { b[n] = angka(b[n], 'Daya'); if (!b[n]) gagal('Daya wajib diisi.'); } else b[n] = wajib(b[n], n.replace(/_/g, ' '), 120); });
      SKEMA[t].kolom.forEach(function (c) { if (c.t === 'n' && b[c.n] !== undefined) b[c.n] = angka(b[c.n], c.n.replace(/_/g, ' ')); else if (c.t === 't' && b[c.n] !== undefined) b[c.n] = teks(b[c.n], 120); });
      if (t === 'Master_Wilayah') wajib(b.area, 'Area');
      if (t === 'Master_Biaya_Internal') { b.bagian = b.bagian === 'II' ? 'II' : 'I'; b.dasar_hitung = /va/i.test(b.dasar_hitung) ? 'per VA' : 'paket'; }
      k = kunciDari(t, b); var lama = db.ambil(t, k); if (d.baru && lama) gagal('Data tersebut sudah ada.');
      db.simpan(t, salin(lama || { aktif: true }, b)); return k;
    }
  };

  function jalankan(db, aksi, data, ctx) {
    if (!Object.prototype.hasOwnProperty.call(AKSI, aksi)) gagal('Aksi tidak dikenal: ' + aksi);
    db.mulai();
    try { var k = AKSI[aksi](db, data || {}, ctx); db.selesai(); return k; } catch (e) { db.batal(); throw e; }
  }

  return {
    SKEMA: SKEMA, STATUS: STATUS, AREA: AREA, JENIS_DANA: JENIS_DANA, ALUR_DANA: ALUR_DANA, STATUS_PO: STATUS_PO, SELISIH_DAYA: SELISIH_DAYA, FORMAT_EXT: FORMAT_EXT, FORMAT_INT: FORMAT_INT,
    buatDb: buatDb, jalankan: jalankan, kunciDari: kunciDari, kemas: kemas, urai: urai, rapikan: rapikan, salin: salin,
    rabSite: rabSite, rabFinal: rabFinal, rabDraft: rabDraft, detailRab: detailRab, setelan: setelan, margin: margin, perluDitinjau: perluDitinjau, hitungTotal: hitungTotal, totalDana: totalDana, syaratSelesai: syaratSelesai, nomorRab: nomorRab,
    kunciWil: kunciWil, areaDari: areaDari, bacaKolomDaya: bacaKolomDaya, cariKolom: cariKolom, angkaHarga: angkaHarga, periksaHarga: periksaHarga, sesuaikanMaster: sesuaikanMaster,
    kva: kva, barisNewConnection: barisNewConnection, awalInternal: awalInternal, itemInternal: itemInternal
  };
})();
