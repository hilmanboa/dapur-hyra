(()=>{
  const db=window.hyraDb;
  const $=s=>document.querySelector(s);
  let mode='login';
  const msg=t=>{const el=$('#customerAuthMessage');if(el)el.textContent=t;};
  // Nomor HP menjadi alias email internal untuk Supabase Email Auth.
  // Password tetap dikelola dan di-hash oleh Supabase Auth.
  function normalizePhone(value){
    let n=String(value||'').replace(/\D/g,'');
    if(n.startsWith('0')) n='62'+n.slice(1);
    else if(n.startsWith('8')) n='62'+n;
    return n;
  }
  function phoneAlias(phone){return phone+'@customers.hyrastore.invalid';}
  function setMode(next){
    mode=next;
    $('#authTitle').textContent=next==='login'?'Masuk ke DAPUR HYRA':'Buat akun DAPUR HYRA';
    $('#customerNameField').hidden=next!=='signup';
    $('#customerName').required=next==='signup';
    $('#modeLogin').classList.toggle('is-active',next==='login');
    $('#modeSignup').classList.toggle('is-active',next==='signup');
    $('#modeLogin').setAttribute('aria-selected',String(next==='login'));
    $('#modeSignup').setAttribute('aria-selected',String(next==='signup'));
    $('#authHelper').textContent=next==='login'
      ?'Masuk menggunakan nomor HP dan kata sandi akun HYRASTORE.'
      :'Daftar dengan nama lengkap, nomor HP aktif, dan kata sandi minimal 8 karakter.';
    $('#customerPassword').autocomplete=next==='login'?'current-password':'new-password';
    $('#customerSubmit').textContent=next==='login'?'Masuk':'Daftar sekarang';
    msg('');
  }
  $('#modeLogin').onclick=()=>setMode('login');
  $('#modeSignup').onclick=()=>setMode('signup');
  $('#customerSubmit').onclick=async()=>{
    if(!db)return msg('Supabase belum terhubung. Periksa konfigurasi.');
    const phone=normalizePhone($('#customerPhoneAuth').value);
    const password=$('#customerPassword').value;
    const name=$('#customerName').value.trim();
    const btn=$('#customerSubmit');
    if(phone.length<9||phone.length>15)return msg('Masukkan nomor HP yang valid, contoh 081234567890.');
    if(password.length<8)return msg('Kata sandi minimal 8 karakter.');
    if(mode==='signup'&&!name)return msg('Nama lengkap wajib diisi.');
    btn.disabled=true;msg('Memproses akun...');
    try{
      const email=phoneAlias(phone);
      let result;
      if(mode==='signup'){
        result=await db.auth.signUp({
          email,password,
          options:{data:{full_name:name,phone}}
        });
        if(result.error)throw result.error;
        if(!result.data.session){
          msg('Akun terkirim, tetapi sesi belum aktif. Pastikan Confirm email sudah OFF di Supabase Authentication > Sign In / Providers > Email, lalu coba masuk.');
          return;
        }
      }else{
        result=await db.auth.signInWithPassword({email,password});
        if(result.error)throw result.error;
      }
      const user=result.data.user;
      const {data:profile,error:profileError}=await db.from('profiles')
        .select('full_name,phone,is_active,role').eq('id',user.id).maybeSingle();
      if(profileError)throw profileError;
      if(!profile||profile.is_active===false){
        await db.auth.signOut();
        throw new Error('Akun belum aktif atau profil belum tersedia. Hubungi Admin HYRASTORE.');
      }
      if(profile.role==='admin'){location.href='admin/dashboard.html';return;}
      const next=new URLSearchParams(location.search).get('next')||'profile.html';
      location.href=next;
    }catch(error){
      console.error('HYRASTORE customer auth:',error);
      const raw=String(error?.message||'');
      if(/already registered|user already exists/i.test(raw))msg('Nomor HP sudah terdaftar. Pilih Masuk.');
      else if(/invalid login credentials/i.test(raw))msg('Nomor HP atau password salah.');
      else if(/email not confirmed/i.test(raw))msg('Konfirmasi email masih aktif di Supabase. Matikan Confirm email lalu coba lagi.');
      else msg(raw||'Tidak dapat memproses akun. Coba kembali.');
    }finally{btn.disabled=false;}
  };
  db?.auth.getSession().then(({data})=>{
    if(data.session){
      const next=new URLSearchParams(location.search).get('next')||'profile.html';
      location.href=next;
    }
  });
})();