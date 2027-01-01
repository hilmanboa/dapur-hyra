(()=>{
const db=window.hyraDb,$=id=>document.getElementById(id);
let methods=[];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const types={qris:'QRIS',bank:'Bank / Transfer',ewallet:'E-wallet',cod:'Bayar di tempat'};
function status(t){$('paymentAdminStatus').textContent=t;}
function typeFields(){const t=$('paymentType').value;$('paymentAccountField').hidden=!(t==='bank'||t==='ewallet');$('paymentOwnerField').hidden=!(t==='bank'||t==='ewallet'||t==='qris');$('paymentQrField').hidden=t!=='qris';}
function render(){
 methods.sort((a,b)=>(a.type==='cod'?0:1)-(b.type==='cod'?0:1));
 $('paymentAdminList').innerHTML=methods.map(m=>`<article class="hyra-payment-admin-item"><div><b>${esc(m.name)}</b><small>${types[m.type]||esc(m.type)} · ${m.active===false?'Disembunyikan':'Aktif'}</small>${m.type==='qris'&&m.qr_image?`<img src="${esc(m.qr_image)}" alt="QRIS" style="display:block;width:90px;margin-top:8px;border-radius:8px">`:''}${m.account_number?`<small>${esc(m.account_number)}</small>`:''}</div><div class="hyra-payment-admin-actions"><button class="action-link" data-pay-edit="${esc(m.id)}">Edit</button><button class="action-link" data-pay-toggle="${esc(m.id)}">${m.active===false?'Aktifkan':'Sembunyikan'}</button><button class="action-link" data-pay-delete="${esc(m.id)}">Hapus</button></div></article>`).join('')||'<p class="muted">Belum ada metode. Tambahkan metode pembayaran.</p>';
 document.querySelectorAll('[data-pay-edit]').forEach(b=>b.onclick=()=>edit(methods.find(m=>m.id===b.dataset.payEdit)));
 document.querySelectorAll('[data-pay-toggle]').forEach(b=>b.onclick=async()=>{const m=methods.find(x=>x.id===b.dataset.payToggle);const old=m.active;m.active=m.active===false?true:false;try{await saveAll();}catch(e){m.active=old;status('Gagal menyimpan: '+e.message);render();}});
 document.querySelectorAll('[data-pay-delete]').forEach(b=>b.onclick=async()=>{if(!confirm('Hapus metode pembayaran ini?'))return;const old=[...methods];methods=methods.filter(m=>m.id!==b.dataset.payDelete);try{await saveAll();}catch(e){methods=old;status('Gagal menghapus: '+e.message);render();}});
}
async function saveAll(){
 status('Menyimpan metode pembayaran…');
 const {error}=await db.from('store_settings').upsert({setting_key:'payment_methods',setting_value:methods,is_public:true},{onConflict:'setting_key'});
 if(error)throw error;
 status('Metode pembayaran berhasil disimpan.');render();
}
function edit(m){
 $('paymentMethodForm').reset();$('paymentId').value=m?.id||'';$('paymentName').value=m?.name||'';$('paymentType').value=m?.type||'qris';$('paymentAccount').value=m?.account_number||'';$('paymentOwner').value=m?.account_name||'';$('paymentDescription').value=m?.description||'';$('paymentActive').checked=m?.active!==false;
 $('paymentQrFile').value='';$('paymentQrFile').dataset.currentUrl=m?.qr_image||'';
 $('paymentQrPreviewWrap').classList.toggle('hidden',!m?.qr_image);if(m?.qr_image)$('paymentQrPreview').src=m.qr_image;
 $('paymentEditorTitle').textContent=m?'Edit metode pembayaran':'Tambah metode pembayaran';$('paymentEditorStatus').textContent='';typeFields();$('paymentEditor').hidden=false;$('paymentEditor').scrollIntoView({behavior:'smooth',block:'start'});
}
async function load(){
 const {data,error}=await db.from('store_settings').select('setting_value').eq('setting_key','payment_methods').maybeSingle();
 if(error)throw error;methods=Array.isArray(data?.setting_value)?data.setting_value:[];
 if(!methods.length)methods=[
 {id:'pay-qris',name:'QRIS',type:'qris',description:'Scan QRIS untuk membayar.',active:true,qr_image:''},
 {id:'pay-bank',name:'Transfer Bank',type:'bank',description:'Transfer ke rekening toko.',active:true,account_number:'',account_name:''},
 {id:'pay-cod',name:'Bayar di tempat',type:'cod',description:'Bayar saat pesanan diterima.',active:true}
 ];
 render();
}
document.addEventListener('DOMContentLoaded',async()=>{
 if(!db)return;
 try{await load();}catch(e){status('Gagal memuat: '+e.message);}
 $('addPaymentMethod')?.addEventListener('click',()=>edit(null));
 $('cancelPaymentEdit')?.addEventListener('click',()=>{$('paymentEditor').hidden=true;});
 $('paymentType')?.addEventListener('change',typeFields);
 $('paymentQrFile')?.addEventListener('change',()=>{const f=$('paymentQrFile').files?.[0];if(!f)return;if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>5*1024*1024){$('paymentQrFile').value='';$('paymentEditorStatus').textContent='Pilih JPG, PNG, WebP maksimal 5 MB.';return;}const url=URL.createObjectURL(f);$('paymentQrPreview').src=url;$('paymentQrPreviewWrap').classList.remove('hidden');});
 $('paymentMethodForm')?.addEventListener('submit',async e=>{
  e.preventDefault();const id=$('paymentId').value||'pay-'+Date.now(),type=$('paymentType').value,file=$('paymentQrFile').files?.[0],existing=methods.find(m=>m.id===$('paymentId').value);
  const name=$('paymentName').value.trim();if(!name)return;
  const btn=$('savePaymentMethod');btn.disabled=true;$('paymentEditorStatus').textContent='Menyimpan…';
  try{
   let qr_image=$('paymentQrFile').dataset.currentUrl||existing?.qr_image||'';
   if(file){const ext=file.type==='image/jpeg'?'jpg':file.type.split('/')[1],path='payment-qr/'+id+'/'+Date.now()+'.'+ext;const {data,error}=await db.storage.from('hyrastore-images').upload(path,file,{upsert:false,contentType:file.type});if(error)throw error;qr_image=db.storage.from('hyrastore-images').getPublicUrl(data.path).data.publicUrl;}
   if(type==='qris'&&!qr_image)throw new Error('Foto QRIS wajib diunggah untuk metode QRIS.');
   const item={id,name,type,account_number:$('paymentAccount').value.trim(),account_name:$('paymentOwner').value.trim(),description:$('paymentDescription').value.trim(),qr_image,active:$('paymentActive').checked};
   const index=methods.findIndex(m=>m.id===id);if(index>=0)methods[index]=item;else methods.push(item);
   try{await saveAll();$('paymentEditor').hidden=true;}catch(saveError){methods=methods.filter(m=>m.id!==id);if(existing)methods.push(existing);throw saveError;}
  }catch(err){$('paymentEditorStatus').textContent=err.message||'Gagal menyimpan.';}
  finally{btn.disabled=false;}
 });
});
})();