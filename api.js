/* api.js - semua komunikasi dengan Supabase, Google Apps Script, dan Push. Tanpa rahasia server. */

const sb = supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce', storage: window.localStorage },
  realtime: { params: { eventsPerSecond: 5 } }
});

const KOLOM_LIST_JAMAAH = 'id,no_jamaah,nama_lengkap,no_hp,status_aktif,kategori,foto_drive_url,zawiyah_id,synced_to_sheet,zawiyah(nama_zawiyah)';

// Buang karakter yang merusak sintaks filter PostgREST
const bersihQ = (q) => String(q || '').replace(/[,()%*\\]/g, ' ').trim();
const cekError = ({ data, error }) => { if (error) throw new Error(pesanError(error)); return data; };

function pesanError(e) {
  const m = (e && e.message) || String(e);
  if (/duplicate key/i.test(m) && /no_jamaah/.test(m)) return 'Nomor jamaah sudah dipakai';
  if (/duplicate key/i.test(m) && /kode_zawiyah/.test(m)) return 'Kode zawiyah sudah dipakai';
  if (/row-level security/i.test(m)) return 'Anda tidak berhak melakukan ini';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Tidak ada koneksi internet';
  return m;
}

const API = {
  // ---------------- Autentikasi ----------------
  async loginUser(username, password) {
    const u = String(username || '').trim().toLowerCase().replace(/\s+/g, '');
    if (!u || !password) throw new Error('Isi username dan kata sandi');
    const { error } = await sb.auth.signInWithPassword({ email: u + CONFIG.INTERNAL_EMAIL_DOMAIN, password });
    if (error) throw new Error(/invalid login/i.test(error.message) ? 'Username atau kata sandi salah' : pesanError(error));
  },

  async loginAdminWithGoogle() {
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + '/', queryParams: { prompt: 'select_account' } }
    });
    if (error) throw new Error(pesanError(error));
  },

  async logout() {
    try { await API.unsubscribePushLocal(); } catch (_) { /* abaikan */ }
    await sb.auth.signOut();
  },

  /** Mengembalikan { sesi, akses } atau null. Jika akun tidak punya akses / nonaktif -> otomatis signOut. */
  async verifyCurrentSession() {
    const { data } = await sb.auth.getSession();
    if (!data.session) return null;
    const { data: akses, error } = await sb.rpc('my_access');
    if (error) {
      if (/Failed to fetch|NetworkError/i.test(error.message)) throw new Error('Tidak ada koneksi internet');
      await sb.auth.signOut();
      return null;
    }
    if (!akses) { await sb.auth.signOut(); return { ditolak: true }; }
    return { sesi: data.session, akses };
  },

  async accessToken() {
    const { data } = await sb.auth.getSession();
    if (!data.session) throw new Error('Sesi berakhir, silakan login ulang');
    return data.session.access_token;
  },

  // ---------------- Zawiyah ----------------
  async daftarZawiyahRingkas() { return cekError(await sb.rpc('daftar_zawiyah_ringkas')) || []; },

  async listZawiyah({ q = '', page = 0, size = CONFIG.PAGE_SIZE } = {}) {
    let query = sb.from('zawiyah')
      .select('id,kode_zawiyah,nama_zawiyah,wilayah,alamat,lat,lng,pj_nama,pj_hp,aktif', { count: 'exact' })
      .order('nama_zawiyah').range(page * size, page * size + size - 1);
    const s = bersihQ(q);
    if (s) query = query.or(`nama_zawiyah.ilike.%${s}%,kode_zawiyah.ilike.%${s}%,wilayah.ilike.%${s}%`);
    const { data, error, count } = await query;
    if (error) throw new Error(pesanError(error));
    return { rows: data, total: count };
  },

  async simpanZawiyah(z) {
    const baris = {
      kode_zawiyah: z.kode_zawiyah.trim().toUpperCase(), nama_zawiyah: z.nama_zawiyah.trim(),
      wilayah: z.wilayah || null, alamat: z.alamat || null, lat: z.lat ?? null, lng: z.lng ?? null,
      pj_nama: z.pj_nama || null, pj_hp: z.pj_hp || null, aktif: !!z.aktif
    };
    return cekError(z.id
      ? await sb.from('zawiyah').update(baris).eq('id', z.id).select('id').single()
      : await sb.from('zawiyah').insert(baris).select('id').single());
  },

  // ---------------- Jamaah ----------------
  async statistik() { return cekError(await sb.rpc('statistik_ringkas')); },

  async listJamaah({ q = '', zawiyah = '', status = 'aktif', page = 0, size = CONFIG.PAGE_SIZE, hitung = false } = {}) {
    let query = sb.from('jamaah').select(KOLOM_LIST_JAMAAH, hitung ? { count: 'exact' } : undefined)
      .order('nama_lengkap').range(page * size, page * size + size - 1);
    if (zawiyah) query = query.eq('zawiyah_id', zawiyah);
    if (status === 'aktif') query = query.eq('status_aktif', true);
    if (status === 'nonaktif') query = query.eq('status_aktif', false);
    const s = bersihQ(q);
    if (s) query = query.or(`nama_lengkap.ilike.%${s}%,no_jamaah.ilike.%${s}%,no_hp.ilike.%${s}%`);
    const { data, error, count } = await query;
    if (error) throw new Error(pesanError(error));
    return { rows: data, total: count };
  },

  async jamaahTerbaru(n = 5) {
    return cekError(await sb.from('jamaah').select(KOLOM_LIST_JAMAAH).order('created_at', { ascending: false }).limit(n)) || [];
  },

  async getJamaah(id) {
    return cekError(await sb.from('jamaah').select('*,zawiyah(nama_zawiyah)').eq('id', id).single());
  },

  async simpanJamaah(j) {
    const baris = {
      no_jamaah: j.no_jamaah.trim(), nama_lengkap: j.nama_lengkap.trim(), jenis_kelamin: j.jenis_kelamin || null,
      tanggal_lahir: j.tanggal_lahir || null, alamat: j.alamat || null, no_hp: j.no_hp || null,
      kategori: j.kategori || 'Jamaah', status_aktif: !!j.status_aktif, lat: j.lat ?? null, lng: j.lng ?? null,
      catatan: j.catatan || null, foto_drive_id: j.foto_drive_id || null, foto_drive_url: j.foto_drive_url || null
    };
    if (j.id) return cekError(await sb.from('jamaah').update(baris).eq('id', j.id).select('id').single());
    baris.zawiyah_id = j.zawiyah_id;
    return cekError(await sb.from('jamaah').insert(baris).select('id').single());
  },

  async hapusJamaah(id) { cekError(await sb.from('jamaah').delete().eq('id', id)); },

  async saranNoJamaah(zawiyahId) { return cekError(await sb.rpc('saran_no_jamaah', { p_zawiyah: zawiyahId })); },

  async mutasiJamaah(jamaahId, keZawiyahId, keterangan) {
    return cekError(await sb.rpc('mutasi_jamaah', { p_jamaah: jamaahId, p_ke_zawiyah: keZawiyahId, p_keterangan: keterangan || null }));
  },

  async riwayatJamaah(jamaahId) {
    return cekError(await sb.from('riwayat_mutasi')
      .select('id,created_at,jenis,keterangan,dari:zawiyah!dari_zawiyah_id(nama_zawiyah),ke:zawiyah!ke_zawiyah_id(nama_zawiyah)')
      .eq('jamaah_id', jamaahId).order('created_at', { ascending: false }).limit(20)) || [];
  },

  // ---------------- Pengurus (lewat Edge Function admin-users) ----------------
  async listPengurus({ q = '', page = 0, size = CONFIG.PAGE_SIZE } = {}) {
    let query = sb.from('profiles')
      .select('id,username,nama_lengkap,role,no_hp,aktif,zawiyah_id,zawiyah(nama_zawiyah)', { count: 'exact' })
      .order('nama_lengkap').range(page * size, page * size + size - 1);
    const s = bersihQ(q);
    if (s) query = query.or(`username.ilike.%${s}%,nama_lengkap.ilike.%${s}%`);
    const { data, error, count } = await query;
    if (error) throw new Error(pesanError(error));
    return { rows: data, total: count };
  },

  async adminUsers(payload) { return API.panggilFungsi('admin-users', payload); },

  async panggilFungsi(nama, payload) {
    const token = await API.accessToken();
    let res;
    try {
      res = await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/${nama}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, apikey: CONFIG.SUPABASE_ANON_KEY },
        body: JSON.stringify(payload)
      });
    } catch (_) { throw new Error('Tidak ada koneksi internet'); }
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || `Gagal (${res.status})`);
    return j;
  },

  // ---------------- Google Apps Script ----------------
  async gas(action, payload) {
    const token = await API.accessToken();
    let res;
    try {
      // text/plain agar tidak memicu preflight CORS (Apps Script tidak menjawab OPTIONS)
      res = await fetch(CONFIG.GAS_URL, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, token, payload })
      });
    } catch (_) { throw new Error('Tidak ada koneksi internet'); }
    const j = await res.json().catch(() => null);
    if (!j) throw new Error('Server arsip tidak merespons. Periksa GAS_URL dan deployment Apps Script.');
    if (!j.ok) throw new Error(j.error || 'Terjadi kesalahan di server arsip');
    return j.data;
  },

  async uploadFileToDrive(blobBase64, mimeType, label) { return API.gas('uploadFileToDrive', { base64: blobBase64, mimeType, label }); },
  searchArchive(p) { return API.gas('searchArchive', p); },
  rehydrateRecord(jenis, id) { return API.gas('rehydrateRecord', { jenis, id }); },
  syncNow() { return API.gas('syncNow', {}); },
  sendWaNotification(no_hp, pesan, jenis) { return API.gas('sendWaNotification', { no_hp, pesan, jenis }); },
  sendWaBlast(p) { return API.gas('sendWaBlast', p); },
  scanMemberCardWithAi(base64, mimeType) { return API.gas('scanMemberCard', { base64, mimeType }); },
  askAssistantAi(pertanyaan, riwayat) { return API.gas('askAssistantAi', { pertanyaan, riwayat }); },

  // ---------------- Gambar ----------------
  /** Kompres di browser sebelum diunggah. Mengembalikan { base64, mimeType, dataUrl }. */
  compressImage(file, maks = 1024, kualitas = 0.75) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const skala = Math.min(1, maks / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * skala); c.height = Math.round(img.height * skala);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        const dataUrl = c.toDataURL('image/jpeg', kualitas);
        resolve({ base64: dataUrl.split(',')[1], mimeType: 'image/jpeg', dataUrl });
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Gambar tidak dapat dibaca')); };
      img.src = url;
    });
  },

  // ---------------- Realtime (hemat koneksi: hanya halaman aktif) ----------------
  _kanal: [],
  subscribeTable(tabel, callback) {
    const k = sb.channel('rt-' + tabel + '-' + Date.now())
      .on('postgres_changes', { event: '*', schema: 'public', table: tabel }, callback)
      .subscribe();
    API._kanal.push(k);
    return k;
  },
  unsubscribeAll() {
    API._kanal.forEach((k) => sb.removeChannel(k));
    API._kanal = [];
  },

  // ---------------- Push Notification ----------------
  pushDidukung() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; },

  _kunciVapid(b64) {
    const pad = '='.repeat((4 - (b64.length % 4)) % 4);
    const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
  },

  async statusPush() {
    if (!API.pushDidukung()) return 'tidak_didukung';
    if (Notification.permission === 'denied') return 'ditolak';
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    return sub && Notification.permission === 'granted' ? 'aktif' : 'mati';
  },

  async registerPushSubscription(userId, zawiyahId) {
    if (!API.pushDidukung()) throw new Error('Perangkat ini belum mendukung notifikasi');
    const izin = await Notification.requestPermission();
    if (izin !== 'granted') throw new Error('Izin notifikasi tidak diberikan. Aktifkan lewat pengaturan aplikasi di HP.');
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) ||
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: API._kunciVapid(CONFIG.VAPID_PUBLIC_KEY) }));
    const j = sub.toJSON();
    cekError(await sb.from('push_subscriptions').upsert({
      user_id: userId, zawiyah_id: zawiyahId || null, endpoint: j.endpoint,
      p256dh: j.keys.p256dh, auth_key: j.keys.auth, updated_at: new Date().toISOString()
    }, { onConflict: 'endpoint' }));
  },

  async unsubscribePushLocal() {
    if (!API.pushDidukung()) return;
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await sb.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
      await sub.unsubscribe();
    }
  },

  /** Khusus admin: kirim push ke semua / zawiyah tertentu. */
  triggerSendPush({ title, body, url, semua, zawiyahIds }) {
    return API.panggilFungsi('send-push', { title, body, url: url || '/', semua: !!semua, target_zawiyah_ids: zawiyahIds || [] });
  }
};
