/**
 * Konfigurasi publik (aman ada di frontend). JANGAN taruh service_role key, Client Secret Google,
 * FONNTE_TOKEN, GEMINI/GROQ key, atau VAPID private key di sini.
 */
const CONFIG = {
  APP_NAME: 'Idrisiyyah Data Center',
  SUPABASE_URL: 'https://ooekpycyrlufkrqoavvh.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9vZWtweWN5cmx1ZmtycW9hdnZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc1NzU0MjUsImV4cCI6MjExMzE1MTQyNX0.DWOgY-rrDDXcj0dPul4RAT3xtquDU21OoJJVcH4fl3s',
  GAS_URL: 'https://script.google.com/macros/s/AKfycbzYVZcaYJsVbxp56GTDfsyNJrvbA7gHn9e_olk6h_JSERDzxeB2bAYuTEDKsHqafqNPbQ/exec',
  VAPID_PUBLIC_KEY: 'BGhESJOcF6XXTh0fpK1Kd6qx6cmNkS6godO9w3lwkVMFop_MwxUUqq-2Lj3oymAa9e-9Yd9jn-6ib1P9NOmPlmI',
  // Username pengurus dipetakan ke email internal ini. Harus sama dengan secret INTERNAL_EMAIL_DOMAIN di Edge Function admin-users.
  INTERNAL_EMAIL_DOMAIN: '@idc.local',
  PAGE_SIZE: 25
};
