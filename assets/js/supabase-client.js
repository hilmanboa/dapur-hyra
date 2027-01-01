(()=>{
  if(!window.supabase?.createClient){console.error('Supabase JS SDK belum termuat');return;}
  window.hyraDb=window.supabase.createClient(window.HYRA_SUPABASE_URL,window.HYRA_SUPABASE_PUBLISHABLE_KEY);
})();
