(()=>{
  const db=window.hyraDb;
  const link=document.getElementById('homeBrandLink');
  const avatar=document.getElementById('homeBrandAvatar');
  const label=document.getElementById('homeBrandName');
  if(!link||!avatar||!label||!db)return;
  const initials=name=>String(name||'Pelanggan').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase()||'P';
  function showInitial(name){
    const canvas=document.createElement('canvas');canvas.width=96;canvas.height=96;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#e4f0e8';ctx.fillRect(0,0,96,96);
    ctx.fillStyle='#176f5c';ctx.font='700 38px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(initials(name),48,50);
    avatar.src=canvas.toDataURL('image/png');avatar.alt='Inisial '+name;
  }
  async function render(){
    try{
      const {data:{session},error:sessionError}=await db.auth.getSession();
      if(sessionError||!session?.user)return;
      const user=session.user;
      const meta=user.user_metadata||{};
      let profile=null;
      try{
        const result=await db.from('profiles').select('full_name,avatar_url').eq('id',user.id).maybeSingle();
        if(!result.error)profile=result.data;
      }catch(_){}
      const name=String(profile?.full_name||meta.full_name||meta.name||'Pelanggan DAPUR HYRA').trim();
      const photo=profile?.avatar_url||meta.avatar_url||meta.picture||'';
      label.textContent=name;
      avatar.alt='Foto profil '+name;
      if(photo){
        avatar.src=photo;
        avatar.onerror=()=>showInitial(name);
      }else showInitial(name);
      link.classList.add('is-customer');
      link.href='profile.html';
      link.setAttribute('aria-label','Profil '+name);
    }catch(error){console.warn('Header profil pelanggan:',error);}
  }
  render();
  db.auth.onAuthStateChange((event,session)=>{
    if(event==='SIGNED_OUT'){
      link.classList.remove('is-customer');link.href='index.html';
      avatar.src='assets/images/dapur-hyra-mascot.png';avatar.alt='Maskot Dapur Hyra';
      label.textContent='Dapur Hyra';
    }else if(session?.user){render();}
  });
})();
