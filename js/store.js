/* store.js — Data di browser: cache IndexedDB, antrean tulis, dan panggilan REST API.
   Layar selalu membaca S.db (data server + antrean yang belum terkirim), jadi setiap klik terasa langsung. */
var S = { base: {}, rev: '', hargaVer: '0', hargaPada: '', antre: [], db: null, harga: {}, gambar: {}, status: 'siap', siap: false, segar: false };
var Store = (function () {
  'use strict';
  var T = Object.keys(Domain.SKEMA), idb = null, dengar = function () { }, jalan = false, mundur = 0, timer = null, saluran = null;

  /* ---------- IndexedDB (boleh gagal: aplikasi tetap jalan tanpa cache) */
  function buka() {
    return new Promise(function (ok) {
      try {
        var r = indexedDB.open('rab-pln', 1);
        r.onupgradeneeded = function () { r.result.createObjectStore('kv'); r.result.createObjectStore('antre', { keyPath: 'mid' }); };
        r.onsuccess = function () { idb = r.result; ok(); }; r.onerror = r.onblocked = function () { ok(); };
      } catch (e) { ok(); }
    });
  }
  function op(toko, mode, fn) { return new Promise(function (ok) { if (!idb) return ok(); try { var tx = idb.transaction(toko, mode), r = fn(tx.objectStore(toko)); tx.oncomplete = function () { ok(r && r.result); }; tx.onerror = tx.onabort = function () { ok(); }; } catch (e) { ok(); } }); }
  function kv(k, v) { return v === undefined ? op('kv', 'readonly', function (s) { return s.get(k); }) : op('kv', 'readwrite', function (s) { return s.put(v, k); }); }
  var tSimpan; function simpanBase() { clearTimeout(tSimpan); tSimpan = setTimeout(function () { kv('base', { base: S.base, rev: S.rev, hargaVer: S.hargaVer, hargaPada: S.hargaPada }); }, 150); }

  /* ---------- Sesi */
  function token(v) { try { if (v === undefined) return localStorage.getItem('rab_token') || ''; if (v) localStorage.setItem('rab_token', v); else localStorage.removeItem('rab_token'); } catch (e) { token.m = v; } return v || token.m || ''; }

  /* ---------- REST: POST text/plain supaya tidak memicu preflight CORS. Permintaan baca yang kembar digabung. */
  var terbang = {};
  function api(aksi, data, opsi) {
    var baca = /^(boot|gambar|harga\.area)$/.test(aksi), k = aksi + JSON.stringify(data || {});
    if (baca && terbang[k]) return terbang[k];
    var p = kirim(aksi, data, opsi || {}); if (baca) { terbang[k] = p; var h = function () { delete terbang[k]; }; p.then(h, h); } return p;
  }
  function kirim(aksi, data, o) {
    var url = (window.APP_CONFIG || {}).GAS_URL || '', ac = new AbortController(), t = setTimeout(function () { ac.abort(); }, o.batas || 90000);
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: aksi, data: data || {}, token: token() }), signal: ac.signal })
      .then(function (r) { return r.text(); })
      .then(function (s) { var j; try { j = JSON.parse(s); } catch (e) { throw salah('JARINGAN', 'Server membalas tidak valid. Periksa URL /exec dan akses "Siapa saja".'); } if (!j.success) throw salah(j.kode, j.message); return j; },
        function () { throw salah('JARINGAN', 'Tidak dapat terhubung ke server.'); })
      .finally(function () { clearTimeout(t); });
  }
  function salah(kode, pesan) { var e = new Error(pesan || 'Gagal.'); e.kode = kode; return e; }

  /* ---------- Data tampilan = data server + antrean lokal */
  function susun() {
    S.db = Domain.buatDb(function (t) { return (S.base[t] || []).map(function (l) { return Domain.urai(t, l); }); });
    S.antre.forEach(function (m) { try { lokal(S.db, m); } catch (e) { } });
    S.versi = (S.versi || 0) + 1;
  }
  function lokal(db, m) {
    if (m.aksi === 'berkas.unggah') return Domain.jalankan(db, 'berkas.catat', { jenis: m.data.jenis, ref: m.data.ref, file_id: 'mengunggah' }, { now: m.waktu });
    return Domain.jalankan(db, m.aksi, m.data, { now: m.waktu });
  }
  function terapkan(delta) {
    Object.keys(delta.hapus || {}).forEach(function (t) { var h = {}; delta.hapus[t].forEach(function (k) { h[k] = 1; }); S.base[t] = S.base[t].filter(function (l) { return !h[Domain.kunciDari(t, Domain.urai(t, l))]; }); });
    Object.keys(delta.ubah || {}).forEach(function (t) {
      var pos = {}, a = (S.base[t] || []).slice(); a.forEach(function (l, i) { pos[Domain.kunciDari(t, Domain.urai(t, l))] = i; });
      delta.ubah[t].forEach(function (l) { var k = Domain.kunciDari(t, Domain.urai(t, l)); if (pos[k] === undefined) { pos[k] = a.length; a.push(l); } else a[pos[k]] = l; }); S.base[t] = a;
    });
  }

  /* Muat: tampilkan cache dulu, lalu cek server di belakang layar */
  function mulai(cb) {
    dengar = cb;
    try { saluran = new BroadcastChannel('rab-pln'); saluran.onmessage = function (e) { if (e.data === 'segar') muat(); else if (e.data === 'keluar') location.reload(); }; } catch (e) { }
    window.addEventListener('online', function () { mundur = 0; proses(); muat(); });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && token() && Date.now() - (S.cek || 0) > 60000) muat(); });
    return buka().then(function () { return Promise.all([kv('base'), op('antre', 'readonly', function (s) { return s.getAll(); }), kv('harga'), kv('gambar')]); }).then(function (r) {
      if (r[0]) { S.base = r[0].base; S.rev = r[0].rev; S.hargaVer = r[0].hargaVer; S.hargaPada = r[0].hargaPada; S.siap = true; }
      S.antre = (r[1] || []).sort(function (a, b) { return a.urut - b.urut; }); S.harga = r[2] && r[2].ver === S.hargaVer ? r[2].area : {}; S.gambar = r[3] || {};
      susun(); if (token()) { proses(); return muat(); }
    });
  }
  function muat(paksa) {
    if (!token()) return Promise.resolve(); S.cek = Date.now(); setStatus();
    return api('boot', { rev: S.siap && !paksa ? S.rev : '', paksa: !!paksa }).then(function (r) {
      if (Number(r.rev) < Number(S.rev || 0)) { setStatus(); return; }   // balasan lama yang tiba setelah tulisan baru
      var baru = !r.sama; if (baru) { S.base = r.tabel; }
      if (r.hargaVer !== S.hargaVer) { S.harga = {}; kv('harga', { ver: r.hargaVer, area: {} }); baru = true; }
      S.rev = r.rev; S.hargaVer = r.hargaVer; S.hargaPada = r.hargaPada; var awal = !S.segar; S.siap = S.segar = true; S.galat = '';
      if (baru) { susun(); simpanBase(); } if (baru || awal) dengar('data'); setStatus(); siapkan();
    }, function (e) { if (e.kode === 'SESI') { token(''); dengar('keluar'); } else { S.galat = e.message; dengar(S.siap ? 'status' : 'data'); } throw e; }).catch(function (e) { if (paksa) throw e; });
  }
  /* Saat browser senggang: ambil harga tiap area dan gambar logo, supaya form & PDF tidak pernah menunggu */
  function siapkan() {
    var area = {}; S.db.semua('Master_Wilayah').forEach(function (w) { if (w.aktif) area[w.area] = 1; });
    var p = Promise.resolve(); if (S.hargaVer !== '0') Object.keys(area).forEach(function (a) { if (!S.harga[a]) p = p.then(function () { return hargaArea(a); }).catch(function () { }); });
    var s = Domain.setelan(S.db); if (['logo_file_id', 'ttd_file_id'].some(function (k) { return s[k] && s[k] !== 'mengunggah' && (S.gambar[k] || {}).id !== s[k]; })) p.then(gambar).catch(function () { });
  }
  function gambar() { return api('gambar').then(function (r) { S.gambar = r.gambar; kv('gambar', S.gambar); dengar('data'); }); }
  function hargaArea(a) {
    if (S.harga[a]) return Promise.resolve(S.harga[a]); if (S.hargaVer === '0') return Promise.resolve(null);
    return api('harga.area', { area: a }).then(function (r) { if (r.ver === S.hargaVer) { S.harga[a] = { item: r.item, nc: r.nc, baris: r.baris }; kv('harga', { ver: S.hargaVer, area: S.harga }); dengar('harga'); } return S.harga[a]; });
  }

  /* ---------- Tulis: layar berubah sekarang, server menyusul */
  function acak() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function jam() { var d = new Date(Date.now() + 7 * 3600e3).toISOString(); return d.slice(0, 10) + ' ' + d.slice(11, 19); }
  function tulis(aksi, data) {
    var m = { mid: acak(), aksi: aksi, data: JSON.parse(JSON.stringify(data)), waktu: jam(), urut: Date.now() + Math.random() };
    m.prediksi = lokal(S.db, m);            // melempar galat validasi yang sama dengan server
    S.versi++; S.antre.push(m); op('antre', 'readwrite', function (s) { return s.put(m); }); dengar('data'); mundur = 0; proses(); return m.prediksi;
  }
  function ambilPaket() { var l = [], besar = 0; S.antre.some(function (m) { var n = m.data.isi ? m.data.isi.length : 2000; if (l.length && (l.length >= 8 || besar + n > 7e6)) return true; l.push(m); besar += n; }); return l; }
  function proses() {
    if (jalan || !S.antre.length || !token()) { setStatus(); return; }
    jalan = true; setStatus(); clearTimeout(timer); var paket = ambilPaket();
    api('mutasi', { daftar: paket.map(function (m) { return { mid: m.mid, aksi: m.aksi, data: m.data, prediksi: m.prediksi }; }) }).then(function (r) {
      var ulang = r.revSebelum !== S.rev, tolak = [];
      r.hasil.forEach(function (h) {
        var m = S.antre.filter(function (x) { return x.mid === h.mid; })[0]; if (!m) return;
        S.antre.splice(S.antre.indexOf(m), 1); op('antre', 'readwrite', function (s) { return s.delete(m.mid); });
        if (h.ulang) ulang = true; if (!h.ok) { tolak.push(h.pesan); return; }
        if (h.kunci !== m.prediksi) { gantiKunci(m.prediksi, h.kunci); dengar('kunci', { lama: m.prediksi, baru: h.kunci }); }
      });
      if (r.delta) terapkan(r.delta); S.rev = r.rev; susun(); simpanBase(); mundur = 0; jalan = false;
      dengar('data'); if (r.delta && r.delta.ubah.Pengaturan) siapkan(); tolak.forEach(function (p) { dengar('tolak', p); });
      try { if (saluran) saluran.postMessage('segar'); } catch (e) { }
      if (!S.antre.length && ulang) { S.rev = ''; muat(); } setStatus(); proses();
    }).catch(function (e) {
      jalan = false; if (e.kode === 'SESI') { token(''); dengar('keluar'); return; }
      mundur = Math.min(mundur + 1, 6); S.galat = e.message; setStatus(); timer = setTimeout(proses, 1500 * Math.pow(2, mundur));
    });
  }
  /* Nomor dari server berbeda dengan perkiraan (mis. tab lain menyimpan lebih dulu): perbaiki sisa antrean */
  function gantiKunci(a, b) { var ubah = function (v) { if (v === a) return b; if (Array.isArray(v)) return v.map(ubah); if (v && typeof v === 'object') { var o = {}; Object.keys(v).forEach(function (k) { o[k] = ubah(v[k]); }); return o; } return v; }; S.antre.forEach(function (m) { m.data = ubah(m.data); op('antre', 'readwrite', function (s) { return s.put(m); }); }); }
  function setStatus() { var s = S.antre.length ? (jalan ? 'menyimpan' : (mundur ? 'tertunda' : 'menyimpan')) : 'tersimpan'; if (s !== S.status || s === 'tertunda') { S.status = s; dengar('status'); } }

  function masuk(sandi, ingat) { return api('auth.masuk', { sandi: sandi, ingat: ingat }).then(function (r) { token(r.token); proses(); return muat(); }); }
  function keluar() { token(''); return Promise.all([op('kv', 'readwrite', function (s) { return s.clear(); }), op('antre', 'readwrite', function (s) { return s.clear(); })]).then(function () { try { if (saluran) saluran.postMessage('keluar'); } catch (e) { } location.reload(); }); }
  /* Setelah harga diganti di server */
  function hargaBaru(r) { S.harga = {}; S.hargaVer = r.hargaVer; S.hargaPada = r.hargaPada; kv('harga', { ver: r.hargaVer, area: {} }); return muat(); }

  return { mulai: mulai, muat: muat, api: api, tulis: tulis, token: token, masuk: masuk, keluar: keluar, hargaArea: hargaArea, hargaBaru: hargaBaru, proses: proses, jam: jam };
})();
