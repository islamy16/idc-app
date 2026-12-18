'use strict';
/* app.js - logika aplikasi Idrisiyyah Data Center (UI, navigasi, perangkat HP). */

/* ================= Utilitas ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inisial = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase();
const fmt = (n) => Number(n || 0).toLocaleString('id-ID');
const tunda = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const rapikanHp = (s) => String(s || '').replace(/[^0-9+]/g, '');
const tglPendek = (s) => (s ? new Date(s).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '-');
const tglLahir = (s) => (s ? new Date(s + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '-');
const noWa = (s) => { let n = String(s || '').replace(/\D/g, ''); if (n.startsWith('0')) n = '62' + n.slice(1); else if (n.startsWith('8')) n = '62' + n; return n; };

const IKON = {
  home: '<path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 5.2a3.2 3.2 0 010 6M18 14.4c1.8.8 3 2.6 3 5.6"/>',
  building: '<path d="M4 21V9l8-5 8 5v12M9 21v-6h6v6M4 21h16"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>'
};
const svg = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${IKON[n]}</svg>`;
const PERAN = { super_admin: 'Super admin', admin_pusat: 'Admin pusat', admin_zawiyah: 'Admin zawiyah', viewer: 'Penampil (hanya lihat)' };

const S = {
  sesi: null, akses: null, zawiyah: [], renderId: 0, suara: true, chat: [],
  jam: { q: '', zawiyah: '', status: 'aktif', page: 0, total: 0 },
  zaw: { q: '', page: 0 }, pgr: { q: '', page: 0 }
};
const adalahAdmin = () => !!S.akses && S.akses.jenis === 'admin';
const superAdmin = () => !!S.akses && S.akses.peran === 'super_admin';
const bolehTulis = () => adalahAdmin() || (S.akses && S.akses.peran === 'admin_zawiyah');
const namaZawiyah = (id) => (S.zawiyah.find((z) => z.id === id) || {}).nama_zawiyah || 'Zawiyah lain';
const opsiZawiyah = (pilih, kecuali) => S.zawiyah.filter((z) => z.id !== kecuali)
  .map((z) => `<option value="${z.id}" ${z.id === pilih ? 'selected' : ''}>${esc(z.nama_zawiyah)}</option>`).join('');

let _tt;
function toast(pesan, jenis = '') {
  const t = $('#toast'); t.textContent = pesan; t.className = 'tampil ' + jenis;
  clearTimeout(_tt); _tt = setTimeout(() => { t.className = ''; }, 3800);
}

/* ================= Bottom sheet ================= */
function bukaSheet(judul, isiHtml) {
  const latar = document.createElement('div');
  latar.className = 'latar-sheet';
  latar.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(judul)}">
    <div class="pegangan"></div>
    <div class="sheet-kepala"><h3>${esc(judul)}</h3><button type="button" data-aksi="tutup-sheet">Tutup</button></div>
    <div class="sheet-isi">${isiHtml}</div></div>`;
  latar.addEventListener('click', (e) => { if (e.target === latar) tutupSheet(latar); });
  $('#sheet-root').appendChild(latar);
  return $('.sheet-isi', latar);
}
function tutupSheet(el) {
  const target = el || $('#sheet-root').lastElementChild;
  if (!target) return;
  target.dispatchEvent(new Event('ditutup'));
  target.remove();
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') tutupSheet(); });

function konfirmasi(judul, teks, ya = 'Lanjutkan', bahaya = false) {
  return new Promise((selesai) => {
    const isi = bukaSheet(judul, `<p>${esc(teks)}</p><div class="aksi-baris">
      <button class="btn" data-n="0">Batal</button>
      <button class="btn ${bahaya ? 'bahaya' : 'utama'}" data-n="1">${esc(ya)}</button></div>`);
    const latar = isi.closest('.latar-sheet');
    latar.addEventListener('ditutup', () => selesai(false));
    isi.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-n]'); if (!b) return;
      selesai(b.dataset.n === '1'); latar.remove();
    });
  });
}

/* ================= Perangkat HP ================= */
function ambilGps() {
  return new Promise((ok, gagal) => {
    if (!navigator.geolocation) return gagal(new Error('Perangkat ini tidak mendukung GPS'));
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6) }),
      (err) => gagal(new Error(err.code === 1
        ? 'Izin lokasi ditolak. Izinkan lokasi untuk aplikasi ini di pengaturan HP.'
        : err.code === 3 ? 'Lokasi belum ditemukan. Coba lagi di tempat terbuka.' : 'Lokasi belum tersedia')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
  });
}

/* ================= Aksi (delegasi klik) ================= */
const AKSI = {};
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-aksi]');
  if (!el) return;
  const f = AKSI[el.dataset.aksi];
  if (f) { e.preventDefault(); f(el, e); }
});
AKSI['tutup-sheet'] = (el) => tutupSheet(el.closest('.latar-sheet'));
AKSI['muat-ulang'] = () => render();
AKSI.nav = (el) => pergi(el.dataset.ke);
AKSI.keluar = async () => {
  if (!(await konfirmasi('Keluar dari aplikasi?', 'Anda perlu login lagi untuk membuka data.', 'Keluar'))) return;
  await API.logout();
};

/* ================= Login & sesi ================= */
function tampilLogin(pesan, mode) {
  S.akses = null; S.sesi = null;
  API.unsubscribeAll();
  $('#app').hidden = true; $('#login').hidden = false;
  setModeLogin(mode || 'pengurus');
  const id = (mode === 'admin') ? '#lg-error-admin' : '#lg-error';
  if (pesan) { $(id).textContent = pesan; $(id).hidden = false; }
  $('#splash').classList.add('hilang');
}
function setModeLogin(mode) {
  $$('.tab').forEach((t) => { const a = t.dataset.mode === mode; t.classList.toggle('aktif', a); t.setAttribute('aria-selected', a); });
  $('#form-pengurus').hidden = mode !== 'pengurus';
  $('#form-admin').hidden = mode !== 'admin';
  $('#lg-error').hidden = true; $('#lg-error-admin').hidden = true;
}
$$('.tab').forEach((t) => t.addEventListener('click', () => setModeLogin(t.dataset.mode)));
$('#lg-lihat').addEventListener('click', () => {
  const i = $('#lg-pass'); const tampil = i.type === 'password';
  i.type = tampil ? 'text' : 'password'; $('#lg-lihat').textContent = tampil ? 'Sembunyikan' : 'Lihat';
});
$('#form-pengurus').addEventListener('submit', async (e) => {
  e.preventDefault();
  const tombol = $('#lg-kirim'); $('#lg-error').hidden = true;
  tombol.disabled = true; tombol.textContent = 'Memeriksa...';
  try {
    await API.loginUser($('#lg-user').value, $('#lg-pass').value);
    await mulaiSetelahLogin();
  } catch (err) {
    $('#lg-error').textContent = err.message; $('#lg-error').hidden = false;
  } finally { tombol.disabled = false; tombol.textContent = 'Masuk'; }
});
$('#lg-google').addEventListener('click', async () => {
  $('#lg-error-admin').hidden = true;
  try { await API.loginAdminWithGoogle(); }
  catch (err) { $('#lg-error-admin').textContent = err.message; $('#lg-error-admin').hidden = false; }
});

async function mulaiSetelahLogin() {
  const r = await API.verifyCurrentSession();
  if (r && r.akses) { S.sesi = r.sesi; S.akses = r.akses; await masukApp(); }
  else if (r && r.ditolak) throw new Error('Akun ini tidak punya akses. Pengurus dibuat oleh admin pusat; admin pusat harus terdaftar di daftar putih.');
  else throw new Error('Login gagal, coba lagi');
}

async function masukApp() {
  try { S.zawiyah = await API.daftarZawiyahRingkas(); } catch (_) { S.zawiyah = []; }
  $('#login').hidden = true; $('#app').hidden = false;
  $('#splash').classList.add('hilang');
  if (!location.hash) history.replaceState(null, '', '#beranda');
  render();
}

/* ================= Navigasi ================= */
const JUDUL = {
  beranda: 'Beranda', jamaah: 'Data jamaah', zawiyah: 'Zawiyah', pengurus: 'Pengurus', lainnya: 'Lainnya',
  asisten: 'Asisten bantuan', arsip: 'Arsip lama', kirim: 'Kirim pesan', profil: 'Profil'
};
const NAV_ADMIN = [['beranda', 'Beranda', 'home'], ['jamaah', 'Jamaah', 'users'], ['zawiyah', 'Zawiyah', 'building'], ['pengurus', 'Pengurus', 'shield'], ['lainnya', 'Lainnya', 'menu']];
const NAV_PENGURUS = [['beranda', 'Beranda', 'home'], ['jamaah', 'Jamaah', 'users'], ['tambah', 'Tambah', 'plus'], ['asisten', 'Asisten', 'chat'], ['profil', 'Profil', 'user']];
const NAV_VIEWER = NAV_PENGURUS.filter((n) => n[0] !== 'tambah');
const HALAMAN_ADMIN = ['zawiyah', 'pengurus', 'lainnya', 'kirim'];
const INDUK_NAV = { asisten: 'lainnya', arsip: 'lainnya', kirim: 'lainnya', profil: 'lainnya' };

function pergi(nama) {
  if (nama === 'tambah') return bukaFormJamaah();
  if (location.hash === '#' + nama) render(); else location.hash = nama;
}
window.addEventListener('hashchange', () => { if (S.akses) render(); });

function renderNav(aktif) {
  const daftar = adalahAdmin() ? NAV_ADMIN : (S.akses.peran === 'viewer' ? NAV_VIEWER : NAV_PENGURUS);
  const induk = adalahAdmin() ? (INDUK_NAV[aktif] || aktif) : aktif;
  $('#nav').innerHTML = daftar.map(([k, label, ikon]) => k === 'tambah'
    ? `<button class="nav-item tengah" data-aksi="nav" data-ke="tambah" aria-label="Tambah jamaah"><span class="bulat">${svg(ikon)}</span><small>${label}</small></button>`
    : `<button class="nav-item ${k === induk ? 'aktif' : ''}" data-aksi="nav" data-ke="${k}" ${k === induk ? 'aria-current="page"' : ''}>${svg(ikon)}<span>${label}</span></button>`).join('');
}

const VIEWS = {};
async function render() {
  if (!S.akses) return;
  API.unsubscribeAll();
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  let nama = (location.hash || '#beranda').slice(1).split('?')[0];
  if (!JUDUL[nama]) nama = 'beranda';
  if (!adalahAdmin() && HALAMAN_ADMIN.includes(nama)) nama = 'beranda';
  if (nama === 'kirim' && !adalahAdmin()) nama = 'beranda';
  const id = ++S.renderId;
  $('#judul-halaman').textContent = JUDUL[nama];
  $('#aksi-atas').innerHTML = '';
  renderNav(nama);
  window.scrollTo(0, 0);
  try { await VIEWS[nama](id); }
  catch (err) {
    if (id !== S.renderId) return;
    $('#view').innerHTML = `<div class="kosong"><h3>Data belum bisa dimuat</h3><p>${esc(err.message)}</p><button class="btn utama" data-aksi="muat-ulang">Coba lagi</button></div>`;
  }
}
const skeleton = (n = 6) => `<div class="daftar">${'<div class="skeleton"></div>'.repeat(n)}</div>`;
const masihAktif = (id) => id === S.renderId;
function setAksiAtas(html) { $('#aksi-atas').innerHTML = html; }

window.addEventListener('online', () => { $('#banner-offline').hidden = true; });
window.addEventListener('offline', () => { $('#banner-offline').hidden = false; });

/* ================= Beranda ================= */
VIEWS.beranda = async (id) => {
  $('#view').innerHTML = skeleton(5);
  const admin = adalahAdmin();
  const [st, terbaru, pushStatus] = await Promise.all([
    API.statistik(), admin ? Promise.resolve([]) : API.jamaahTerbaru(5), API.statusPush().catch(() => 'tidak_didukung')
  ]);
  if (!masihAktif(id)) return;

  const namaZ = admin ? '' : namaZawiyah(S.akses.zawiyah_id);
  const maks = Math.max(1, ...(st.per_zawiyah || []).map((z) => z.total));
  const tundaPush = localStorage.getItem('idc_push_tunda') === '1';

  $('#view').innerHTML = `
    <div class="hero">
      <svg class="lengkung" viewBox="0 0 150 170" aria-hidden="true">
        <path d="M10 170V70C10 30 38 6 75 6s65 24 65 64v100" fill="none" stroke="#C9A03B" stroke-width="7"/>
        <path d="M34 170V76c0-26 17-46 41-46s41 20 41 46v94" fill="#0F5B3E" stroke="#1B8057" stroke-width="5"/>
      </svg>
      <small>${admin ? 'Jamaah aktif di seluruh zawiyah' : 'Jamaah aktif di ' + esc(namaZ)}</small>
      <div class="angka">${fmt(st.jamaah_aktif)}</div>
      <div class="keterangan">dari ${fmt(st.total_jamaah)} jamaah terdaftar</div>
    </div>
    <div class="ringkas">
      <div><b>${fmt(admin ? st.total_zawiyah : st.total_jamaah)}</b><span>${admin ? 'Zawiyah aktif' : 'Terdaftar'}</span></div>
      <div><b>${fmt(st.jamaah_baru_30h)}</b><span>Baru 30 hari</span></div>
      <div><b>${fmt(st.mutasi_30h)}</b><span>Mutasi 30 hari</span></div>
    </div>
    ${pushStatus === 'mati' && !tundaPush ? `<div class="kotak" style="margin-top:16px">
      <h3>Aktifkan notifikasi</h3><p class="k">Terima kabar jamaah baru dan pengumuman walau aplikasi ditutup.</p>
      <div class="aksi-baris"><button class="btn" data-aksi="tunda-push">Nanti saja</button><button class="btn utama" data-aksi="aktifkan-push">Aktifkan</button></div></div>` : ''}
    <div class="sinkron ${st.belum_sinkron ? '' : 'ok'}">
      <span>${st.belum_sinkron ? fmt(st.belum_sinkron) + ' data menunggu disalin ke arsip' : 'Semua data sudah tersalin ke arsip'}</span>
      ${st.belum_sinkron && admin ? '<button class="btn kecil" data-aksi="sinkron-sekarang">Salin sekarang</button>' : ''}
    </div>
    ${admin ? `<div class="judul-seksi"><h3>Zawiyah dengan jamaah terbanyak</h3><a href="#zawiyah">Semua</a></div>
      ${(st.per_zawiyah || []).length ? (st.per_zawiyah || []).map((z) => `<div class="baris-bar"><span>${esc(z.nama)}</span><b>${fmt(z.total)}</b>
        <div class="bar"><i style="width:${Math.round((z.total / maks) * 100)}%"></i></div></div>`).join('') : '<p class="bantuan kiri">Belum ada data.</p>'}`
    : `<div class="judul-seksi"><h3>Jamaah terbaru</h3><a href="#jamaah">Semua</a></div>
      ${terbaru.length ? `<div class="daftar">${terbaru.map(barisJamaah).join('')}</div>` : '<p class="bantuan kiri">Belum ada jamaah di zawiyah ini.</p>'}`}`;
};

AKSI['tunda-push'] = () => { localStorage.setItem('idc_push_tunda', '1'); render(); };
AKSI['aktifkan-push'] = async (el) => {
  el.disabled = true;
  try { await API.registerPushSubscription(S.sesi.user.id, S.akses.zawiyah_id); toast('Notifikasi aktif di HP ini', 'sukses'); }
  catch (err) { toast(err.message, 'galat'); }
  render();
};
AKSI['matikan-push'] = async () => {
  try { await API.unsubscribePushLocal(); toast('Notifikasi dimatikan di HP ini'); } catch (err) { toast(err.message, 'galat'); }
  render();
};
AKSI['sinkron-sekarang'] = async (el) => {
  el.disabled = true; el.textContent = 'Menyalin...';
  try { await API.syncNow(); toast('Data tersalin ke arsip', 'sukses'); }
  catch (err) { toast(err.message, 'galat'); }
  render();
};

/* ================= Jamaah ================= */
function avatarHtml(j) {
  return `<div class="avatar">${j.foto_drive_url ? `<img src="${esc(j.foto_drive_url)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : esc(inisial(j.nama_lengkap))}</div>`;
}
function barisJamaah(j) {
  const z = adalahAdmin() && j.zawiyah ? ', ' + esc(j.zawiyah.nama_zawiyah) : '';
  return `<button class="item" data-aksi="detail-jamaah" data-id="${j.id}">
    ${avatarHtml(j)}
    <div class="teks"><b>${esc(j.nama_lengkap)}</b><span>${esc(j.no_jamaah)}${z}</span></div>
    <span class="chip ${j.status_aktif ? '' : 'mati'}">${j.status_aktif ? 'Aktif' : 'Nonaktif'}</span></button>`;
}
function paginasi(page, total, size, aksi) {
  const maks = Math.max(1, Math.ceil(total / size));
  return `<div class="halaman"><button class="btn kecil" data-aksi="${aksi}" data-arah="-1" ${page <= 0 ? 'disabled' : ''}>Sebelumnya</button>
    <span>Halaman ${page + 1} dari ${maks}</span>
    <button class="btn kecil" data-aksi="${aksi}" data-arah="1" ${page + 1 >= maks ? 'disabled' : ''}>Berikutnya</button></div>`;
}

VIEWS.jamaah = async (id) => {
  const J = S.jam; const admin = adalahAdmin();
  if (bolehTulis()) setAksiAtas('<button class="btn kecil terang" data-aksi="tambah-jamaah">Tambah</button>');
  $('#view').innerHTML = `
    <div class="cari"><input id="j-q" type="search" placeholder="Cari nama, nomor jamaah, atau HP" value="${esc(J.q)}" aria-label="Cari jamaah"></div>
    <div class="filter">
      ${admin ? `<select id="j-z" aria-label="Filter zawiyah"><option value="">Semua zawiyah</option>${opsiZawiyah(J.zawiyah)}</select>` : ''}
      <select id="j-s" aria-label="Filter status">
        <option value="aktif" ${J.status === 'aktif' ? 'selected' : ''}>Aktif</option>
        <option value="nonaktif" ${J.status === 'nonaktif' ? 'selected' : ''}>Nonaktif</option>
        <option value="semua" ${J.status === 'semua' ? 'selected' : ''}>Semua status</option></select>
    </div>
    <div id="j-hasil">${skeleton(6)}</div>`;
  const muat = () => muatJamaah(id);
  $('#j-q').addEventListener('input', tunda((e) => { J.q = e.target.value; J.page = 0; muat(); }, 350));
  if (admin) $('#j-z').addEventListener('change', (e) => { J.zawiyah = e.target.value; J.page = 0; muat(); });
  $('#j-s').addEventListener('change', (e) => { J.status = e.target.value; J.page = 0; muat(); });
  await muat();
  if (masihAktif(id)) API.subscribeTable('jamaah', tunda(() => { if (masihAktif(id) && !$('#sheet-root').children.length) muat(); }, 800));
};

async function muatJamaah(id) {
  const J = S.jam; const box = $('#j-hasil');
  if (!box) return;
  try {
    const r = await API.listJamaah({ q: J.q, zawiyah: J.zawiyah, status: J.status, page: J.page, hitung: J.page === 0 });
    if (!masihAktif(id) || !$('#j-hasil')) return;
    if (J.page === 0) J.total = r.total || 0;
    if (!r.rows.length) {
      const dicari = J.q || J.zawiyah || J.status !== 'aktif';
      box.innerHTML = `<div class="kosong"><h3>${dicari ? 'Tidak ada yang cocok' : 'Belum ada jamaah'}</h3>
        <p>${dicari ? 'Ubah kata kunci atau filter, lalu coba lagi.' : 'Data jamaah akan muncul di sini setelah ditambahkan.'}</p>
        ${!dicari && bolehTulis() ? '<button class="btn utama" data-aksi="tambah-jamaah">Tambah jamaah pertama</button>' : ''}</div>`;
      return;
    }
    box.innerHTML = `<div class="daftar">${r.rows.map(barisJamaah).join('')}</div>` + paginasi(J.page, J.total, CONFIG.PAGE_SIZE, 'hal-jamaah');
  } catch (err) {
    if (box) box.innerHTML = `<div class="kosong"><h3>Gagal memuat</h3><p>${esc(err.message)}</p><button class="btn utama" data-aksi="muat-ulang">Coba lagi</button></div>`;
  }
}
AKSI['hal-jamaah'] = (el) => { S.jam.page = Math.max(0, S.jam.page + Number(el.dataset.arah)); muatJamaah(S.renderId); window.scrollTo(0, 0); };
AKSI['tambah-jamaah'] = () => bukaFormJamaah();
AKSI['detail-jamaah'] = (el) => bukaDetailJamaah(el.dataset.id);

/* ---------- Detail ---------- */
async function bukaDetailJamaah(id) {
  const isi = bukaSheet('Detail jamaah', '<div class="skeleton"></div><div class="skeleton"></div>');
  try {
    const [j, riwayat] = await Promise.all([API.getJamaah(id), API.riwayatJamaah(id)]);
    const baris = (k, v) => `<dt>${k}</dt><dd>${v ? esc(v) : '-'}</dd>`;
    const bolehUbah = adalahAdmin() || (S.akses.peran === 'admin_zawiyah' && j.zawiyah_id === S.akses.zawiyah_id);
    isi.innerHTML = `
      <div class="profil-kepala">${avatarHtml(j)}<div><b>${esc(j.nama_lengkap)}</b><span>${esc(j.no_jamaah)}</span></div>
        <span class="chip ${j.status_aktif ? '' : 'mati'}" style="margin-left:auto">${j.status_aktif ? 'Aktif' : 'Nonaktif'}</span></div>
      <dl style="margin:0">
        ${baris('Zawiyah', j.zawiyah && j.zawiyah.nama_zawiyah)}${baris('Kategori', j.kategori)}
        ${baris('Jenis kelamin', j.jenis_kelamin === 'L' ? 'Laki-laki' : j.jenis_kelamin === 'P' ? 'Perempuan' : '')}
        ${baris('Tanggal lahir', j.tanggal_lahir ? tglLahir(j.tanggal_lahir) : '')}
        ${baris('No. HP', j.no_hp)}${baris('Alamat', j.alamat)}${baris('Catatan', j.catatan)}
        ${baris('Titik lokasi', j.lat != null ? j.lat + ', ' + j.lng : '')}
        ${baris('Terdaftar', tglPendek(j.created_at))}
      </dl>
      ${riwayat.length ? `<div class="judul-seksi"><h3>Riwayat mutasi</h3></div><ul class="garis-waktu">${riwayat.map((r) =>
        `<li>${esc(r.dari ? r.dari.nama_zawiyah : '-')} ke ${esc(r.ke ? r.ke.nama_zawiyah : '-')}<span>${tglPendek(r.created_at)}${r.keterangan ? ', ' + esc(r.keterangan) : ''}</span></li>`).join('')}</ul>` : ''}
      <div class="aksi-baris">
        ${j.no_hp ? `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${noWa(j.no_hp)}">WhatsApp</a>` : ''}
        ${j.lat != null ? `<a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${j.lat},${j.lng}">Lihat peta</a>` : ''}
        ${bolehUbah ? `<button class="btn utama" data-aksi="edit-jamaah" data-id="${j.id}">Ubah data</button>
          <button class="btn" data-aksi="mutasi-jamaah" data-id="${j.id}" data-z="${j.zawiyah_id}">Mutasi</button>` : ''}
        ${superAdmin() ? `<button class="btn bahaya" data-aksi="hapus-jamaah" data-id="${j.id}" data-nama="${esc(j.nama_lengkap)}">Hapus</button>` : ''}
      </div>`;
  } catch (err) { isi.innerHTML = `<p class="pesan-error">${esc(err.message)}</p>`; }
}
AKSI['edit-jamaah'] = (el) => { tutupSheet(el.closest('.latar-sheet')); bukaFormJamaah(el.dataset.id); };
AKSI['hapus-jamaah'] = async (el) => {
  if (!(await konfirmasi('Hapus jamaah?', `${el.dataset.nama} akan dihapus dari database. Salinan di arsip Sheets tetap ada dan bisa dipulihkan.`, 'Hapus', true))) return;
  try { await API.hapusJamaah(el.dataset.id); tutupSheet(); toast('Jamaah dihapus', 'sukses'); render(); }
  catch (err) { toast(err.message, 'galat'); }
};

/* ---------- Mutasi ---------- */
AKSI['mutasi-jamaah'] = (el) => {
  const id = el.dataset.id; const asal = el.dataset.z;
  const isi = bukaSheet('Mutasi jamaah', `<form id="f-mutasi">
    <label for="m-z">Zawiyah tujuan</label>
    <select id="m-z" required><option value="">Pilih zawiyah</option>${opsiZawiyah('', asal)}</select>
    <label for="m-ket">Keterangan (boleh dikosongkan)</label>
    <textarea id="m-ket" maxlength="200" placeholder="Misalnya: pindah domisili"></textarea>
    <p class="pesan-error" id="m-err" hidden></p>
    <div class="aksi-baris"><button class="btn utama" type="submit">Pindahkan jamaah</button></div></form>`);
  $('#f-mutasi', isi).addEventListener('submit', async (e) => {
    e.preventDefault();
    const tujuan = $('#m-z', isi).value;
    if (!tujuan) { $('#m-err', isi).textContent = 'Pilih zawiyah tujuan'; $('#m-err', isi).hidden = false; return; }
    const tombol = e.submitter; tombol.disabled = true;
    try { await API.mutasiJamaah(id, tujuan, $('#m-ket', isi).value.trim()); tutupSheet(); tutupSheet(); toast('Jamaah dipindahkan', 'sukses'); render(); }
    catch (err) { tombol.disabled = false; $('#m-err', isi).textContent = err.message; $('#m-err', isi).hidden = false; }
  });
};

/* ---------- Form tambah / ubah ---------- */
async function bukaFormJamaah(id) {
  if (!bolehTulis()) return toast('Peran Anda hanya bisa melihat data', 'galat');
  let j = { status_aktif: true, kategori: 'Jamaah', zawiyah_id: adalahAdmin() ? '' : S.akses.zawiyah_id };
  if (id) { try { j = await API.getJamaah(id); } catch (err) { return toast(err.message, 'galat'); } }
  const admin = adalahAdmin();
  const kunciZ = !!id || !admin;
  const isi = bukaSheet(id ? 'Ubah jamaah' : 'Tambah jamaah', `
    <form id="f-jam" novalidate>
      <div class="foto-box">
        <div class="avatar" id="f-prev">${j.foto_drive_url ? `<img src="${esc(j.foto_drive_url)}" alt="" referrerpolicy="no-referrer">` : esc(inisial(j.nama_lengkap || '+'))}</div>
        <div class="kolom">
          <label class="btn kecil">Ambil foto<input type="file" accept="image/*" capture="environment" id="f-kamera" hidden></label>
          <label class="btn kecil">Pilih dari galeri<input type="file" accept="image/*" id="f-galeri" hidden></label>
        </div>
      </div>
      <label class="btn emas" style="width:100%;margin-top:14px" id="f-scan-label"><span id="f-scan-teks">Scan kartu dengan AI</span>
        <input type="file" accept="image/*" capture="environment" id="f-scan" hidden></label>
      <p class="bantuan-kecil">Foto kartu atau formulir, isian akan terisi otomatis. Periksa lagi sebelum menyimpan.</p>

      <label for="f-z">Zawiyah</label>
      <select id="f-z" ${kunciZ ? 'disabled' : ''}>${admin && !id ? '<option value="">Pilih zawiyah</option>' : ''}${opsiZawiyah(j.zawiyah_id)}</select>
      ${id ? '<p class="bantuan-kecil">Untuk pindah zawiyah, gunakan tombol Mutasi di halaman detail.</p>' : ''}
      <label for="f-no">Nomor jamaah</label><input id="f-no" value="${esc(j.no_jamaah)}" autocomplete="off">
      <label for="f-nama">Nama lengkap</label><input id="f-nama" value="${esc(j.nama_lengkap)}" autocomplete="off">
      <div class="grid2">
        <div><label for="f-jk">Jenis kelamin</label><select id="f-jk"><option value="">-</option>
          <option value="L" ${j.jenis_kelamin === 'L' ? 'selected' : ''}>Laki-laki</option><option value="P" ${j.jenis_kelamin === 'P' ? 'selected' : ''}>Perempuan</option></select></div>
        <div><label for="f-lahir">Tanggal lahir</label><input id="f-lahir" type="date" value="${esc(j.tanggal_lahir)}"></div>
      </div>
      <label for="f-hp">No. HP</label><input id="f-hp" type="tel" inputmode="tel" value="${esc(j.no_hp)}">
      <label for="f-kat">Kategori</label><input id="f-kat" list="kat-list" value="${esc(j.kategori)}">
      <datalist id="kat-list"><option value="Jamaah"><option value="Pengurus"></datalist>
      <label for="f-alamat">Alamat</label><textarea id="f-alamat">${esc(j.alamat)}</textarea>
      <label>Titik lokasi</label>
      <div class="aksi-baris" style="margin-top:6px"><button type="button" class="btn" id="f-gps">Ambil titik GPS</button></div>
      <p class="bantuan-kecil" id="f-gps-teks">${j.lat != null ? esc(j.lat + ', ' + j.lng) : 'Belum diambil'}</p>
      <label for="f-cat">Catatan</label><textarea id="f-cat">${esc(j.catatan)}</textarea>
      <div class="saklar"><label for="f-aktif" style="margin:0">Jamaah aktif</label><input id="f-aktif" type="checkbox" ${j.status_aktif ? 'checked' : ''}></div>
      <p class="pesan-error" id="f-err" hidden></p>
      <div class="aksi-baris"><button class="btn utama" type="submit" id="f-simpan">Simpan</button></div>
    </form>`);

  const q = (s) => $(s, isi);
  let foto = null; let koordinat = j.lat != null ? { lat: j.lat, lng: j.lng } : null;
  let noOtomatis = !id;
  const tampilError = (m) => { q('#f-err').textContent = m; q('#f-err').hidden = !m; };

  const isiSaran = async () => {
    const z = q('#f-z').value || j.zawiyah_id;
    if (!z || !noOtomatis) return;
    try { const s = await API.saranNoJamaah(z); if (s && noOtomatis) q('#f-no').value = s; } catch (_) { /* usulan opsional */ }
  };
  q('#f-no').addEventListener('input', () => { noOtomatis = false; });
  q('#f-z').addEventListener('change', isiSaran);
  isiSaran();

  const pakaiFoto = async (file) => {
    if (!file) return;
    try { foto = await API.compressImage(file, 1024, 0.75); q('#f-prev').innerHTML = `<img src="${foto.dataUrl}" alt="">`; }
    catch (err) { toast(err.message, 'galat'); }
  };
  q('#f-kamera').addEventListener('change', (e) => pakaiFoto(e.target.files[0]));
  q('#f-galeri').addEventListener('change', (e) => pakaiFoto(e.target.files[0]));

  q('#f-scan').addEventListener('change', async (e) => {
    const file = e.target.files[0]; if (!file) return;
    const teks = q('#f-scan-teks'); const asli = teks.textContent;
    teks.textContent = 'Membaca kartu...'; q('#f-scan-label').style.pointerEvents = 'none';
    try {
      const g = await API.compressImage(file, 1600, 0.8);
      const h = await API.scanMemberCardWithAi(g.base64, g.mimeType);
      const set = (sel, v) => { if (v) q(sel).value = v; };
      set('#f-nama', h.nama_lengkap); set('#f-hp', h.no_hp); set('#f-alamat', h.alamat);
      set('#f-kat', h.kategori); set('#f-lahir', h.tanggal_lahir); set('#f-jk', h.jenis_kelamin);
      if (h.no_jamaah) { q('#f-no').value = h.no_jamaah; noOtomatis = false; }
      toast('Isian terisi dari kartu. Periksa dulu sebelum menyimpan.', 'sukses');
    } catch (err) { toast(err.message, 'galat'); }
    teks.textContent = asli; q('#f-scan-label').style.pointerEvents = ''; e.target.value = '';
  });

  q('#f-gps').addEventListener('click', async (e) => {
    const t = e.currentTarget; t.disabled = true; t.textContent = 'Mencari lokasi...';
    try { koordinat = await ambilGps(); q('#f-gps-teks').textContent = koordinat.lat + ', ' + koordinat.lng; }
    catch (err) { toast(err.message, 'galat'); }
    t.disabled = false; t.textContent = 'Ambil titik GPS';
  });

  q('#f-jam').addEventListener('submit', async (e) => {
    e.preventDefault(); tampilError('');
    const data = {
      id: id || null, zawiyah_id: q('#f-z').value || j.zawiyah_id,
      no_jamaah: q('#f-no').value, nama_lengkap: q('#f-nama').value, jenis_kelamin: q('#f-jk').value,
      tanggal_lahir: q('#f-lahir').value, no_hp: rapikanHp(q('#f-hp').value), kategori: q('#f-kat').value.trim(),
      alamat: q('#f-alamat').value.trim(), catatan: q('#f-cat').value.trim(), status_aktif: q('#f-aktif').checked,
      lat: koordinat ? koordinat.lat : null, lng: koordinat ? koordinat.lng : null,
      foto_drive_id: j.foto_drive_id, foto_drive_url: j.foto_drive_url
    };
    if (!data.zawiyah_id) return tampilError('Pilih zawiyah dulu');
    if (!data.no_jamaah.trim()) return tampilError('Isi nomor jamaah');
    if (!data.nama_lengkap.trim()) return tampilError('Isi nama lengkap');
    const tombol = q('#f-simpan'); tombol.disabled = true; tombol.textContent = 'Menyimpan...';
    try {
      if (foto) {
        const up = await API.uploadFileToDrive(foto.base64, foto.mimeType, 'jamaah');
        data.foto_drive_id = up.fileId; data.foto_drive_url = up.fileUrl;
      }
      await API.simpanJamaah(data);
      tutupSheet(); toast(id ? 'Perubahan disimpan' : 'Jamaah ditambahkan', 'sukses');
      const v = (location.hash || '#beranda').slice(1);
      if (['jamaah', 'beranda'].includes(v)) render();
    } catch (err) { tampilError(err.message); tombol.disabled = false; tombol.textContent = 'Simpan'; }
  });
}

/* ================= Zawiyah (admin) ================= */
VIEWS.zawiyah = async (id) => {
  const Z = S.zaw;
  setAksiAtas('<button class="btn kecil terang" data-aksi="tambah-zawiyah">Tambah</button>');
  $('#view').innerHTML = `<div class="cari"><input id="z-q" type="search" placeholder="Cari nama, kode, atau wilayah" value="${esc(Z.q)}" aria-label="Cari zawiyah"></div><div id="z-hasil">${skeleton(6)}</div>`;
  const muat = () => muatZawiyah(id);
  $('#z-q').addEventListener('input', tunda((e) => { Z.q = e.target.value; Z.page = 0; muat(); }, 350));
  await muat();
};
async function muatZawiyah(id) {
  const Z = S.zaw; const box = $('#z-hasil'); if (!box) return;
  try {
    const r = await API.listZawiyah({ q: Z.q, page: Z.page });
    if (!masihAktif(id) || !$('#z-hasil')) return;
    Z.total = r.total || 0;
    box.innerHTML = r.rows.length
      ? `<div class="daftar">${r.rows.map((z) => `<button class="item" data-aksi="ubah-zawiyah" data-id="${z.id}">
          <div class="avatar">${esc(z.kode_zawiyah.slice(0, 3))}</div>
          <div class="teks"><b>${esc(z.nama_zawiyah)}</b><span>${esc(z.wilayah || z.kode_zawiyah)}</span></div>
          <span class="chip ${z.aktif ? '' : 'mati'}">${z.aktif ? 'Aktif' : 'Nonaktif'}</span></button>`).join('')}</div>` + paginasi(Z.page, Z.total, CONFIG.PAGE_SIZE, 'hal-zawiyah')
      : `<div class="kosong"><h3>${Z.q ? 'Tidak ada yang cocok' : 'Belum ada zawiyah'}</h3><p>Tambahkan zawiyah dulu sebelum membuat akun pengurus dan data jamaah.</p>
         ${Z.q ? '' : '<button class="btn utama" data-aksi="tambah-zawiyah">Tambah zawiyah</button>'}</div>`;
    S._zawRows = r.rows;
  } catch (err) { box.innerHTML = `<div class="kosong"><h3>Gagal memuat</h3><p>${esc(err.message)}</p></div>`; }
}
AKSI['hal-zawiyah'] = (el) => { S.zaw.page = Math.max(0, S.zaw.page + Number(el.dataset.arah)); muatZawiyah(S.renderId); window.scrollTo(0, 0); };
AKSI['tambah-zawiyah'] = () => bukaFormZawiyah();
AKSI['ubah-zawiyah'] = (el) => bukaFormZawiyah((S._zawRows || []).find((z) => z.id === el.dataset.id));

function bukaFormZawiyah(z) {
  z = z || { aktif: true };
  const isi = bukaSheet(z.id ? 'Ubah zawiyah' : 'Tambah zawiyah', `<form id="f-zaw" novalidate>
    <div class="grid2"><div><label for="z-kode">Kode</label><input id="z-kode" value="${esc(z.kode_zawiyah)}" maxlength="12" autocapitalize="characters"></div>
    <div><label for="z-wil">Wilayah</label><input id="z-wil" value="${esc(z.wilayah)}"></div></div>
    <label for="z-nama">Nama zawiyah</label><input id="z-nama" value="${esc(z.nama_zawiyah)}">
    <label for="z-alamat">Alamat</label><textarea id="z-alamat">${esc(z.alamat)}</textarea>
    <div class="grid2"><div><label for="z-pj">Penanggung jawab</label><input id="z-pj" value="${esc(z.pj_nama)}"></div>
    <div><label for="z-hp">HP penanggung jawab</label><input id="z-hp" type="tel" inputmode="tel" value="${esc(z.pj_hp)}"></div></div>
    <p class="bantuan-kecil">Nomor HP penanggung jawab dipakai untuk pesan WhatsApp otomatis saat ada jamaah baru atau mutasi.</p>
    <label>Titik lokasi</label>
    <div class="aksi-baris" style="margin-top:6px"><button type="button" class="btn" id="z-gps">Ambil titik GPS</button></div>
    <p class="bantuan-kecil" id="z-gps-teks">${z.lat != null ? esc(z.lat + ', ' + z.lng) : 'Belum diambil'}</p>
    <div class="saklar"><label for="z-aktif" style="margin:0">Zawiyah aktif</label><input id="z-aktif" type="checkbox" ${z.aktif ? 'checked' : ''}></div>
    <p class="pesan-error" id="z-err" hidden></p>
    <div class="aksi-baris"><button class="btn utama" type="submit" id="z-simpan">Simpan</button></div></form>`);
  const q = (s) => $(s, isi);
  let koordinat = z.lat != null ? { lat: z.lat, lng: z.lng } : null;
  q('#z-gps').addEventListener('click', async (e) => {
    const t = e.currentTarget; t.disabled = true; t.textContent = 'Mencari lokasi...';
    try { koordinat = await ambilGps(); q('#z-gps-teks').textContent = koordinat.lat + ', ' + koordinat.lng; } catch (err) { toast(err.message, 'galat'); }
    t.disabled = false; t.textContent = 'Ambil titik GPS';
  });
  q('#f-zaw').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = (m) => { q('#z-err').textContent = m; q('#z-err').hidden = !m; };
    err('');
    if (!q('#z-kode').value.trim()) return err('Isi kode zawiyah');
    if (!q('#z-nama').value.trim()) return err('Isi nama zawiyah');
    const tombol = q('#z-simpan'); tombol.disabled = true; tombol.textContent = 'Menyimpan...';
    try {
      await API.simpanZawiyah({
        id: z.id, kode_zawiyah: q('#z-kode').value, nama_zawiyah: q('#z-nama').value, wilayah: q('#z-wil').value.trim(),
        alamat: q('#z-alamat').value.trim(), pj_nama: q('#z-pj').value.trim(), pj_hp: rapikanHp(q('#z-hp').value),
        lat: koordinat ? koordinat.lat : null, lng: koordinat ? koordinat.lng : null, aktif: q('#z-aktif').checked
      });
      S.zawiyah = await API.daftarZawiyahRingkas();
      tutupSheet(); toast('Zawiyah disimpan', 'sukses'); render();
    } catch (er) { err(er.message); tombol.disabled = false; tombol.textContent = 'Simpan'; }
  });
}

/* ================= Pengurus (admin) ================= */
VIEWS.pengurus = async (id) => {
  const P = S.pgr;
  setAksiAtas('<button class="btn kecil terang" data-aksi="tambah-pengurus">Tambah</button>');
  $('#view').innerHTML = `<div class="cari"><input id="p-q" type="search" placeholder="Cari username atau nama" value="${esc(P.q)}" aria-label="Cari pengurus"></div><div id="p-hasil">${skeleton(6)}</div>`;
  const muat = () => muatPengurus(id);
  $('#p-q').addEventListener('input', tunda((e) => { P.q = e.target.value; P.page = 0; muat(); }, 350));
  await muat();
};
async function muatPengurus(id) {
  const P = S.pgr; const box = $('#p-hasil'); if (!box) return;
  try {
    const r = await API.listPengurus({ q: P.q, page: P.page });
    if (!masihAktif(id) || !$('#p-hasil')) return;
    P.total = r.total || 0; S._pgrRows = r.rows;
    box.innerHTML = r.rows.length
      ? `<div class="daftar">${r.rows.map((p) => `<button class="item" data-aksi="detail-pengurus" data-id="${p.id}">
          <div class="avatar">${esc(inisial(p.nama_lengkap || p.username))}</div>
          <div class="teks"><b>${esc(p.nama_lengkap || p.username)}</b><span>${esc(p.username)}, ${esc(p.zawiyah ? p.zawiyah.nama_zawiyah : '-')}</span></div>
          <span class="chip ${p.aktif ? '' : 'mati'}">${p.aktif ? PERAN[p.role].split(' (')[0] : 'Nonaktif'}</span></button>`).join('')}</div>` + paginasi(P.page, P.total, CONFIG.PAGE_SIZE, 'hal-pengurus')
      : `<div class="kosong"><h3>${P.q ? 'Tidak ada yang cocok' : 'Belum ada akun pengurus'}</h3><p>Buat akun agar pengurus bisa masuk dengan username dan kata sandi.</p>
         ${P.q ? '' : '<button class="btn utama" data-aksi="tambah-pengurus">Tambah pengurus</button>'}</div>`;
  } catch (err) { box.innerHTML = `<div class="kosong"><h3>Gagal memuat</h3><p>${esc(err.message)}</p></div>`; }
}
AKSI['hal-pengurus'] = (el) => { S.pgr.page = Math.max(0, S.pgr.page + Number(el.dataset.arah)); muatPengurus(S.renderId); window.scrollTo(0, 0); };

const buatSandi = () => {
  const h = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const a = new Uint32Array(10); crypto.getRandomValues(a);
  return [...a].map((n) => h[n % h.length]).join('');
};

AKSI['tambah-pengurus'] = () => {
  const isi = bukaSheet('Tambah pengurus', `<form id="f-pgr" novalidate>
    <label for="g-user">Username</label><input id="g-user" autocapitalize="none" autocomplete="off" spellcheck="false">
    <p class="bantuan-kecil">Huruf kecil, angka, titik, strip. Minimal 3 karakter.</p>
    <label for="g-nama">Nama lengkap</label><input id="g-nama">
    <label for="g-pass">Kata sandi awal</label>
    <div class="cari"><input id="g-pass" value="${buatSandi()}" autocomplete="off"><button type="button" class="btn" id="g-acak">Acak</button></div>
    <div class="grid2"><div><label for="g-peran">Peran</label><select id="g-peran"><option value="admin_zawiyah">Admin zawiyah</option><option value="viewer">Hanya lihat</option></select></div>
    <div><label for="g-hp">No. HP</label><input id="g-hp" type="tel" inputmode="tel"></div></div>
    <label for="g-z">Zawiyah</label><select id="g-z"><option value="">Pilih zawiyah</option>${opsiZawiyah('')}</select>
    <p class="pesan-error" id="g-err" hidden></p>
    <div class="aksi-baris"><button class="btn utama" type="submit" id="g-simpan">Buat akun</button></div></form>`);
  const q = (s) => $(s, isi);
  q('#g-acak').addEventListener('click', () => { q('#g-pass').value = buatSandi(); });
  q('#f-pgr').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = (m) => { q('#g-err').textContent = m; q('#g-err').hidden = !m; }; err('');
    const u = { username: q('#g-user').value.trim().toLowerCase(), password: q('#g-pass').value, nama_lengkap: q('#g-nama').value.trim(),
      role: q('#g-peran').value, zawiyah_id: q('#g-z').value, no_hp: rapikanHp(q('#g-hp').value) };
    if (!u.zawiyah_id) return err('Pilih zawiyah');
    const tombol = q('#g-simpan'); tombol.disabled = true; tombol.textContent = 'Membuat akun...';
    try {
      const r = await API.adminUsers({ action: 'create', users: [u] });
      const h = r.hasil[0];
      if (!h.ok) throw new Error(h.error);
      tampilSandi(u.username, u.password); render();
    } catch (er) { err(er.message); tombol.disabled = false; tombol.textContent = 'Buat akun'; }
  });
};
function tampilSandi(username, sandi) {
  tutupSheet();
  const isi = bukaSheet('Akun siap dipakai', `<p>Bagikan data masuk ini kepada pengurus. Kata sandi tidak akan ditampilkan lagi.</p>
    <dl style="margin:12px 0 0"><div class="data-baris"><dt>Username</dt><dd><b>${esc(username)}</b></dd></div>
    <div class="data-baris"><dt>Kata sandi</dt><dd><b>${esc(sandi)}</b></dd></div></dl>
    <div class="aksi-baris"><button class="btn utama" id="g-salin">Salin data masuk</button></div>`);
  $('#g-salin', isi).addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(`Username: ${username}\nKata sandi: ${sandi}`); toast('Tersalin', 'sukses'); }
    catch (_) { toast('Salin manual dari layar', 'galat'); }
  });
}

AKSI['detail-pengurus'] = (el) => {
  const p = (S._pgrRows || []).find((x) => x.id === el.dataset.id); if (!p) return;
  const isi = bukaSheet(p.nama_lengkap || p.username, `
    <dl style="margin:0"><div class="data-baris"><dt>Username</dt><dd>${esc(p.username)}</dd></div>
    <div class="data-baris"><dt>Peran</dt><dd>${esc(PERAN[p.role])}</dd></div>
    <div class="data-baris"><dt>Zawiyah</dt><dd>${esc(p.zawiyah ? p.zawiyah.nama_zawiyah : '-')}</dd></div>
    <div class="data-baris"><dt>No. HP</dt><dd>${esc(p.no_hp || '-')}</dd></div>
    <div class="data-baris"><dt>Status</dt><dd>${p.aktif ? 'Aktif' : 'Nonaktif, tidak bisa masuk'}</dd></div></dl>
    <label for="r-pass" style="margin-top:16px">Kata sandi baru</label>
    <div class="cari"><input id="r-pass" value="${buatSandi()}" autocomplete="off"><button class="btn utama" id="r-simpan">Reset</button></div>
    <div class="aksi-baris">
      <button class="btn ${p.aktif ? 'bahaya' : ''}" id="r-aktif">${p.aktif ? 'Nonaktifkan akun' : 'Aktifkan akun'}</button>
      ${superAdmin() ? '<button class="btn bahaya" id="r-hapus">Hapus akun</button>' : ''}</div>`);
  const q = (s) => $(s, isi);
  q('#r-simpan').addEventListener('click', async (e) => {
    e.target.disabled = true;
    try { const sandi = q('#r-pass').value; await API.adminUsers({ action: 'reset_password', id: p.id, password: sandi }); tampilSandi(p.username, sandi); }
    catch (err) { toast(err.message, 'galat'); e.target.disabled = false; }
  });
  q('#r-aktif').addEventListener('click', async () => {
    const aktifkan = !p.aktif;
    if (!(await konfirmasi(aktifkan ? 'Aktifkan akun?' : 'Nonaktifkan akun?', aktifkan ? `${p.username} bisa masuk lagi.` : `${p.username} langsung tidak bisa membuka data.`, aktifkan ? 'Aktifkan' : 'Nonaktifkan', !aktifkan))) return;
    try { await API.adminUsers({ action: 'set_active', id: p.id, aktif: aktifkan }); tutupSheet(); toast('Status akun diperbarui', 'sukses'); render(); }
    catch (err) { toast(err.message, 'galat'); }
  });
  const hapus = q('#r-hapus');
  if (hapus) hapus.addEventListener('click', async () => {
    if (!(await konfirmasi('Hapus akun permanen?', `Akun ${p.username} dihapus dan tidak bisa dikembalikan.`, 'Hapus', true))) return;
    try { await API.adminUsers({ action: 'delete', id: p.id }); tutupSheet(); toast('Akun dihapus', 'sukses'); render(); }
    catch (err) { toast(err.message, 'galat'); }
  });
};

/* ================= Lainnya (admin) ================= */
VIEWS.lainnya = async () => {
  const baris = (ke, judul, ket) => `<button class="item" data-aksi="nav" data-ke="${ke}"><div class="teks"><b>${judul}</b><span>${ket}</span></div></button>`;
  $('#view').innerHTML = `<div class="menu-list">
    ${baris('kirim', 'Kirim WhatsApp dan notifikasi', 'Pengumuman ke jamaah atau pengurus')}
    ${baris('arsip', 'Arsip lama', 'Cari data di Google Sheets dan pulihkan')}
    ${baris('asisten', 'Asisten bantuan', 'Tanya cara memakai aplikasi')}
    ${baris('profil', 'Profil dan notifikasi', 'Akun, izin notifikasi, keluar')}</div>`;
};

/* ================= Kirim WA & Push (admin) ================= */
VIEWS.kirim = async () => {
  const pilihZ = `<div class="k-wrap" hidden><select multiple size="6" class="k-z" aria-label="Pilih zawiyah">${opsiZawiyah('')}</select><p class="bantuan-kecil">Tahan lalu pilih untuk memilih lebih dari satu.</p></div>`;
  $('#view').innerHTML = `
    <div class="kotak" id="kt-push"><h3>Notifikasi ke HP pengurus</h3><p class="k">Muncul di HP walau aplikasi ditutup.</p>
      <label for="p-tujuan">Tujuan</label><select id="p-tujuan" class="k-tujuan"><option value="semua">Semua pengurus</option><option value="pilih">Zawiyah tertentu</option></select>
      ${pilihZ}
      <label for="p-judul">Judul</label><input id="p-judul" maxlength="80">
      <label for="p-isi">Isi</label><textarea id="p-isi" maxlength="240"></textarea>
      <button class="btn utama besar" data-aksi="kirim-push">Kirim notifikasi</button></div>
    <div class="kotak" id="kt-wa"><h3>Pesan WhatsApp massal</h3><p class="k">Dikirim lewat nomor WhatsApp Fonnte dengan jeda aman antar pesan.</p>
      <label for="w-sumber">Penerima</label><select id="w-sumber"><option value="jamaah">Jamaah aktif</option><option value="pengurus">Pengurus</option></select>
      <label for="w-tujuan">Zawiyah</label><select id="w-tujuan" class="k-tujuan"><option value="semua">Semua zawiyah</option><option value="pilih">Zawiyah tertentu</option></select>
      ${pilihZ}
      <label for="w-templat">Isi pesan</label><textarea id="w-templat" placeholder="Assalamu'alaikum {nama}, ..."></textarea>
      <p class="bantuan-kecil">Gunakan {nama} dan {zawiyah} untuk menyisipkan nama penerima dan nama zawiyahnya.</p>
      <p class="k" id="w-status" role="status"></p>
      <button class="btn utama besar" data-aksi="kirim-wa">Kirim WhatsApp</button></div>`;
  $$('.k-tujuan').forEach((s) => s.addEventListener('change', () => { s.closest('.kotak').querySelector('.k-wrap').hidden = s.value !== 'pilih'; }));
};
const zawiyahTerpilih = (kotak) => {
  const mode = $('.k-tujuan', kotak).value;
  return mode === 'pilih' ? [...$('.k-z', kotak).selectedOptions].map((o) => o.value) : null;
};
AKSI['kirim-push'] = async (el) => {
  const kotak = $('#kt-push'); const ids = zawiyahTerpilih(kotak);
  const title = $('#p-judul').value.trim(); const body = $('#p-isi').value.trim();
  if (!title || !body) return toast('Isi judul dan isi notifikasi', 'galat');
  if (ids && !ids.length) return toast('Pilih minimal satu zawiyah', 'galat');
  if (!(await konfirmasi('Kirim notifikasi?', ids ? `Dikirim ke pengurus di ${ids.length} zawiyah.` : 'Dikirim ke semua pengurus.', 'Kirim'))) return;
  el.disabled = true; el.textContent = 'Mengirim...';
  try {
    const r = await API.triggerSendPush({ title, body, url: '/#beranda', semua: !ids, zawiyahIds: ids || [] });
    toast(`Terkirim ke ${r.terkirim} perangkat${r.gagal ? `, ${r.gagal} gagal` : ''}`, 'sukses');
    $('#p-judul').value = ''; $('#p-isi').value = '';
  } catch (err) { toast(err.message, 'galat'); }
  el.disabled = false; el.textContent = 'Kirim notifikasi';
};
AKSI['kirim-wa'] = async (el) => {
  const kotak = $('#kt-wa'); const ids = zawiyahTerpilih(kotak);
  const template = $('#w-templat').value.trim(); const sumber = $('#w-sumber').value;
  if (!template) return toast('Isi pesan dulu', 'galat');
  if (ids && !ids.length) return toast('Pilih minimal satu zawiyah', 'galat');
  if (!(await konfirmasi('Kirim WhatsApp massal?', `Pesan akan dikirim ke ${sumber === 'jamaah' ? 'jamaah aktif' : 'pengurus'} ${ids ? 'di ' + ids.length + ' zawiyah terpilih' : 'di semua zawiyah'}. Pesan yang sudah terkirim tidak bisa ditarik.`, 'Kirim sekarang'))) return;
  el.disabled = true; const status = $('#w-status');
  let offset = 0; let terkirim = 0; let gagal = 0;
  try {
    for (;;) {
      status.textContent = `Mengirim... terkirim ${terkirim}, gagal ${gagal}`;
      const r = await API.sendWaBlast({ sumber, zawiyah_ids: ids || [], template, offset });
      terkirim += r.terkirim; gagal += r.gagal; offset = r.berikutnya;
      if (r.selesai) break;
    }
    status.textContent = `Selesai. Terkirim ${terkirim}, gagal ${gagal}.`;
    toast('Pengiriman selesai', 'sukses');
  } catch (err) {
    status.textContent = `Berhenti di penerima ke-${offset}. Terkirim ${terkirim}, gagal ${gagal}. ${err.message}`;
    toast(err.message, 'galat');
  }
  el.disabled = false;
};

/* ================= Arsip lama ================= */
S.arsip = { jenis: 'jamaah', q: '', z: '', dari: '', sampai: '', page: 0, total: 0 };
VIEWS.arsip = async () => {
  const A = S.arsip; const admin = adalahAdmin();
  $('#view').innerHTML = `
    <div class="tabs"><button class="tab ${A.jenis === 'jamaah' ? 'aktif' : ''}" data-aksi="arsip-jenis" data-jenis="jamaah">Data jamaah</button>
      <button class="tab ${A.jenis === 'mutasi' ? 'aktif' : ''}" data-aksi="arsip-jenis" data-jenis="mutasi">Riwayat mutasi</button></div>
    <p class="bantuan kiri">Arsip memuat salinan permanen di Google Sheets, termasuk data yang sudah dihapus dari database.</p>
    <div class="cari"><input id="a-q" type="search" placeholder="Cari nama, nomor, atau kata kunci" value="${esc(A.q)}" aria-label="Cari arsip"></div>
    <div class="filter">${admin ? `<select id="a-z" aria-label="Zawiyah"><option value="">Semua zawiyah</option>${opsiZawiyah(A.z)}</select>` : ''}</div>
    <div class="grid2" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px">
      <input id="a-dari" type="date" value="${esc(A.dari)}" aria-label="Dari tanggal"><input id="a-sampai" type="date" value="${esc(A.sampai)}" aria-label="Sampai tanggal"></div>
    <button class="btn utama" style="width:100%" data-aksi="arsip-cari">Cari di arsip</button>
    <div id="a-hasil" style="margin-top:14px"></div>`;
  if (A.hasil) tampilArsip(A.hasil);
};
AKSI['arsip-jenis'] = (el) => { S.arsip.jenis = el.dataset.jenis; S.arsip.page = 0; S.arsip.hasil = null; render(); };
AKSI['arsip-cari'] = () => { S.arsip.page = 0; cariArsip(); };
AKSI['hal-arsip'] = (el) => { S.arsip.page = Math.max(0, S.arsip.page + Number(el.dataset.arah)); cariArsip(); };
async function cariArsip() {
  const A = S.arsip; const box = $('#a-hasil'); if (!box) return;
  A.q = $('#a-q').value; A.dari = $('#a-dari').value; A.sampai = $('#a-sampai').value; if (adalahAdmin()) A.z = $('#a-z').value;
  box.innerHTML = skeleton(4);
  try { const r = await API.searchArchive({ jenis: A.jenis, q: A.q, zawiyah_id: A.z, dari: A.dari, sampai: A.sampai, page: A.page, pageSize: 20 }); A.hasil = r; tampilArsip(r); }
  catch (err) { box.innerHTML = `<div class="kosong"><h3>Pencarian gagal</h3><p>${esc(err.message)}</p></div>`; }
}
function tampilArsip(r) {
  const box = $('#a-hasil'); if (!box) return; S.arsip.total = r.total;
  if (!r.rows.length) { box.innerHTML = '<div class="kosong"><h3>Tidak ada hasil</h3><p>Coba kata kunci atau rentang tanggal yang lain.</p></div>'; return; }
  const aksi = (x) => x.ada_di_supabase
    ? '<span class="chip">Sudah aktif</span>'
    : `<button class="btn kecil" data-aksi="pulihkan" data-jenis="${r.jenis}" data-id="${x.id}">Pulihkan${r.jenis === 'jamaah' ? ' dan ubah' : ''}</button>`;
  box.innerHTML = `<div class="daftar">${r.rows.map((x) => r.jenis === 'jamaah'
    ? `<div class="item"><div class="avatar">${esc(inisial(x.nama_lengkap))}</div><div class="teks"><b>${esc(x.nama_lengkap)}</b><span>${esc(x.no_jamaah)}, ${esc(namaZawiyah(x.zawiyah_id))}</span></div>${aksi(x)}</div>`
    : `<div class="item"><div class="avatar">${esc(inisial(x.nama_lengkap))}</div><div class="teks"><b>${esc(x.nama_lengkap)}</b><span>${esc(namaZawiyah(x.dari_zawiyah_id))} ke ${esc(namaZawiyah(x.ke_zawiyah_id))}, ${tglPendek(x.created_at)}</span></div>${aksi(x)}</div>`).join('')}</div>`
    + paginasi(S.arsip.page, r.total, 20, 'hal-arsip');
}
AKSI.pulihkan = async (el) => {
  el.disabled = true; el.textContent = 'Memulihkan...';
  try {
    const r = await API.rehydrateRecord(el.dataset.jenis, el.dataset.id);
    toast(r.dipulihkan ? 'Data dipulihkan ke database' : r.alasan, r.dipulihkan ? 'sukses' : '');
    if (el.dataset.jenis === 'jamaah') bukaFormJamaah(el.dataset.id);
    cariArsip();
  } catch (err) { toast(err.message, 'galat'); el.disabled = false; el.textContent = 'Pulihkan'; }
};

/* ================= Asisten bantuan (mikrofon + speaker) ================= */
const SARAN = ['Cara menambah jamaah baru', 'Cara memindahkan jamaah ke zawiyah lain', 'Cara mengaktifkan notifikasi'];
VIEWS.asisten = async () => {
  setAksiAtas('<button class="btn kecil terang" data-aksi="toggle-suara" id="btn-suara"></button>');
  labelSuara();
  $('#view').innerHTML = `
    <div class="obrolan" id="a-obrolan"></div>
    <div class="kotak-ketik"><input id="a-tanya" placeholder="Tulis pertanyaan" maxlength="600" aria-label="Pertanyaan"><button class="btn" data-aksi="mic" id="btn-mic" aria-label="Bicara">Bicara</button><button class="btn utama" data-aksi="kirim-tanya">Kirim</button></div>`;
  if (!S.chat.length) S.chat.push({ peran: 'ai', teks: 'Assalamu\'alaikum. Saya bisa membantu menjelaskan cara memakai aplikasi ini. Silakan tanya.' });
  gambarChat();
  $('#a-tanya').addEventListener('keydown', (e) => { if (e.key === 'Enter') kirimTanya(); });
};
const labelSuara = () => { const b = $('#btn-suara'); if (b) b.textContent = S.suara ? 'Suara hidup' : 'Suara mati'; };
AKSI['toggle-suara'] = () => { S.suara = !S.suara; if (!S.suara && 'speechSynthesis' in window) speechSynthesis.cancel(); labelSuara(); };
function gambarChat(menunggu) {
  const box = $('#a-obrolan'); if (!box) return;
  box.innerHTML = (S.chat.length <= 1 ? `<div class="saran">${SARAN.map((s) => `<button data-aksi="saran" data-t="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : '')
    + S.chat.map((c) => `<div class="gelembung ${c.peran}">${esc(c.teks)}</div>`).join('')
    + (menunggu ? '<div class="gelembung ai">Sedang menjawab...</div>' : '');
  window.scrollTo(0, document.body.scrollHeight);
}
AKSI.saran = (el) => { $('#a-tanya').value = el.dataset.t; kirimTanya(); };
AKSI['kirim-tanya'] = () => kirimTanya();
async function kirimTanya() {
  const input = $('#a-tanya'); if (!input) return;
  const t = input.value.trim(); if (!t) return;
  input.value = '';
  const riwayat = S.chat.slice(-6);
  S.chat.push({ peran: 'user', teks: t }); gambarChat(true);
  try {
    const r = await API.askAssistantAi(t, riwayat);
    S.chat.push({ peran: 'ai', teks: r.jawaban });
    if (S.suara && 'speechSynthesis' in window) {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(r.jawaban); u.lang = 'id-ID'; speechSynthesis.speak(u);
    }
  } catch (err) { S.chat.push({ peran: 'ai', teks: 'Maaf, belum bisa menjawab: ' + err.message }); }
  gambarChat();
}
AKSI.mic = (el) => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return toast('Input suara belum didukung di perangkat ini. Silakan ketik pertanyaan.', 'galat');
  const rec = new SR(); rec.lang = 'id-ID'; rec.interimResults = false; rec.maxAlternatives = 1;
  rec.onstart = () => { el.classList.add('rekam'); el.textContent = 'Mendengarkan...'; };
  rec.onend = () => { el.classList.remove('rekam'); el.textContent = 'Bicara'; };
  rec.onerror = (e) => toast(e.error === 'not-allowed' ? 'Izin mikrofon ditolak. Izinkan mikrofon untuk aplikasi ini di pengaturan HP.' : 'Suara tidak terdengar, coba lagi.', 'galat');
  rec.onresult = (e) => { $('#a-tanya').value = e.results[0][0].transcript; kirimTanya(); };
  try { rec.start(); } catch (_) { /* sedang merekam */ }
};

/* ================= Profil ================= */
VIEWS.profil = async (id) => {
  const a = S.akses; const st = await API.statusPush().catch(() => 'tidak_didukung');
  if (!masihAktif(id)) return;
  const teksPush = { aktif: 'Aktif di HP ini.', mati: 'Belum aktif di HP ini.', ditolak: 'Izin notifikasi diblokir. Buka pengaturan aplikasi di HP, lalu izinkan notifikasi.', tidak_didukung: 'Perangkat atau peramban ini belum mendukung notifikasi.' }[st];
  $('#view').innerHTML = `
    <div class="profil-kepala"><div class="avatar">${esc(inisial(a.nama))}</div><div><b>${esc(a.nama)}</b>
      <span>${esc(PERAN[a.peran] || a.peran)}${a.jenis === 'pengurus' ? ', ' + esc(namaZawiyah(a.zawiyah_id)) : ''}</span></div></div>
    <div class="kotak"><h3>Notifikasi</h3><p class="k">${teksPush}</p>
      ${st === 'mati' ? '<div class="aksi-baris"><button class="btn utama" data-aksi="aktifkan-push">Aktifkan notifikasi</button></div>' : ''}
      ${st === 'aktif' ? '<div class="aksi-baris"><button class="btn" data-aksi="matikan-push">Matikan di HP ini</button></div>' : ''}</div>
    ${a.jenis === 'pengurus' && a.peran === 'admin_zawiyah' ? `<div class="menu-list" style="margin-bottom:14px"><button class="item" data-aksi="nav" data-ke="arsip"><div class="teks"><b>Arsip lama</b><span>Cari dan pulihkan data dari Google Sheets</span></div></button></div>` : ''}
    <button class="btn bahaya besar" data-aksi="keluar">Keluar</button>
    <p class="bantuan">${esc(CONFIG.APP_NAME)}</p>`;
};

/* ================= Mulai ================= */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => { /* aplikasi tetap jalan tanpa SW */ }));
}
sb.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_OUT' && S.akses) tampilLogin();
});

async function boot() {
  if (!navigator.onLine) $('#banner-offline').hidden = false;
  try {
    const r = await API.verifyCurrentSession();
    if (r && r.akses) { S.sesi = r.sesi; S.akses = r.akses; await masukApp(); }
    else if (r && r.ditolak) tampilLogin('Akun Google ini belum terdaftar sebagai admin pusat. Hubungi super admin.', 'admin');
    else tampilLogin();
  } catch (err) {
    // Tidak bisa memeriksa sesi (misalnya offline): jangan paksa login ulang, beri kesempatan mencoba lagi.
    $('#splash').innerHTML = `<p>${esc(err.message)}</p><button class="btn" id="coba-lagi">Coba lagi</button>`;
    $('#coba-lagi').addEventListener('click', () => location.reload());
  }
}
boot();
