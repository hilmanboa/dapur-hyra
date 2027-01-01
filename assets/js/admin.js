(()=>{
const $=s=>document.querySelector(s),db=window.hyraDb,money=window.HYRA_MONEY;
let products=[],categories=[],orders=[];
const toast=m=>{let t=$('#toast');if(t){t.textContent=m;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2200)}};
async function load(){
 const hasCategoryView=!!$('#adminCategoryRows');
 const hasProductView=!!$('#adminProductRows');
 const hasOrderView=!!$('#orderRows');
 const isDashboard=!!$('#statRevenue');
 const tasks=[];
 if(hasProductView)tasks.push(['products',db.from('products').select('*,categories(name),product_images(image_url),product_variants(*,product_variant_images(image_url,sort_order))').order('created_at',{ascending:false})]);
 if(hasCategoryView||hasProductView)tasks.push(['categories',db.from('categories').select('*').order('sort_order')]);
 if(hasOrderView||isDashboard){
   let oq=isDashboard
    ?db.from('orders').select('*,order_items(product_id,quantity,unit_price,price,subtotal,product_name,products(name))').order('created_at',{ascending:false}).limit(1000)
    :db.from('orders').select('*').order('created_at',{ascending:false}).limit(100);
   tasks.push(['orders',oq]);
 }
 if(isDashboard)tasks.push(['dashboardProducts',db.from('products').select('id,name,stock,is_active').limit(2000)]);
 const results=await Promise.all(tasks.map(async ([key,q])=>[key,await q]));
 for(const [key,result] of results){
   if(result.error){
     if(key==='orders'&&isDashboard){
       const fallback=await db.from('orders').select('*,order_items(*)').order('created_at',{ascending:false}).limit(1000);
       if(fallback.error)throw fallback.error;
       orders=fallback.data||[];
     }else throw result.error;
   }else{
     if(key==='products')products=result.data||[];
     if(key==='categories')categories=result.data||[];
     if(key==='orders')orders=result.data||[];
     if(key==='dashboardProducts')products=result.data||[];
   }
 }
 if(hasProductView||$('#statProduct'))render();
 if(hasCategoryView)renderCategories();
}
function renderProductSalesChart(){
 const host=$('#productSalesChart');if(!host)return;
 const totals=new Map();
 // Gunakan nama terbaru dari katalog berdasarkan product_id, bukan snapshot
 // product_name di order_items yang bisa berisi nama lama.
 const catalogById=new Map((products||[])
   .filter(p=>p&&p.id&&p.is_active===true)
   .map(p=>[String(p.id),String(p.name||'').trim()])
   .filter(([,name])=>name));
 orders.filter(o=>o.status!=='cancelled').forEach(o=>(o.order_items||[]).forEach(i=>{
   const productId=i.product_id;
   const name=productId?catalogById.get(String(productId)):null;
   // Lewati item yang produknya sudah tidak ada / tidak aktif di katalog.
   if(!name)return;
   const qty=Number(i.quantity||1);
   totals.set(name,(totals.get(name)||0)+qty);
 }));
 const rows=[...totals.entries()].sort((a,b)=>b[1]-a[1]);
 if(!rows.length){host.innerHTML='<div class="chart-empty">Belum ada produk terjual. Grafik akan terisi otomatis setelah pesanan masuk.</div>';return;}
 const max=Math.max(...rows.map(x=>x[1]),1);
 host.innerHTML=rows.map(([name,qty])=>`<div class="product-chart-item" title="${escapeHtml(name)}: ${qty} pcs"><div class="product-chart-value">${qty} pcs</div><div class="product-chart-track"><div class="product-chart-bar" style="height:${Math.max(4,qty/max*100)}%"></div></div><div class="product-chart-label">${escapeHtml(name)}</div></div>`).join('');
 const cap=$('#productChartCaption');if(cap)cap.textContent='Produk terjual (pcs), diurutkan dari jumlah terbanyak. Pesanan dibatalkan tidak dihitung.';
}

function variantRow(v={}){
 const host=$('#variantEditor');if(!host)return;
 const row=document.createElement('div');row.className='hyra-variant-editor-row';
 row.style.cssText='border:1px solid #e5e9e2;border-radius:13px;padding:12px;display:grid;grid-template-columns:1fr 1fr;gap:9px;background:white';
 const imgs=(v.product_variant_images||[]).sort((a,b)=>(a.sort_order||0)-(b.sort_order||0)).map(x=>x.image_url);
 row.dataset.images=JSON.stringify(imgs);
 row.innerHTML=`<label style="grid-column:1/-1;font-size:12px;color:#718078">Nama varian<input data-vname value="${escapeHtml(v.name||'')}" placeholder="Opsional, contoh: Original" style="width:100%;margin-top:5px"></label>
 <label style="font-size:12px;color:#718078">Ukuran<input data-vsize value="${escapeHtml(v.size||'')}" placeholder="Opsional, contoh: 250 gram" style="width:100%;margin-top:5px"></label>
 <label style="font-size:12px;color:#718078">Harga (Rp)<input data-vprice type="number" min="0" value="${v.price??''}" placeholder="30000" style="width:100%;margin-top:5px"></label>
 <label style="font-size:12px;color:#718078">Stok<input data-vstock type="number" min="0" value="${v.stock??0}" style="width:100%;margin-top:5px"></label>
 <label style="grid-column:1/-1;font-size:12px;color:#718078">Foto varian (bisa pilih beberapa)<input data-vfiles type="file" accept="image/jpeg,image/png,image/webp" multiple style="display:block;width:100%;margin-top:5px"><small class="muted">${imgs.length?imgs.length+' foto tersimpan':''}</small></label>
 <div data-vpreview style="grid-column:1/-1;display:flex;gap:7px;flex-wrap:wrap">${imgs.map(u=>`<img src="${escapeHtml(u)}" style="width:66px;height:66px;object-fit:cover;border-radius:9px">`).join('')}</div>
 <button type="button" data-vremove class="action-link" style="grid-column:1/-1;justify-self:end;color:#b45b50">Hapus varian</button>`;
 row.querySelector('[data-vremove]').onclick=()=>row.remove();host.appendChild(row);
}
function readVariantRows(){
 return [...($('#variantEditor')?.querySelectorAll('.hyra-variant-editor-row')||[])].map(row=>({
  name:row.querySelector('[data-vname]').value.trim()||'Standar',
  size:row.querySelector('[data-vsize]').value.trim()||'Standar',
  price:Number(row.querySelector('[data-vprice]').value),
  stock:Number(row.querySelector('[data-vstock]').value),
  files:[...(row.querySelector('[data-vfiles]').files||[])],
  images:JSON.parse(row.dataset.images||'[]')
 }));
}
async function saveVariants(productId){
 const rows=readVariantRows();
 for(const v of rows){
  if(!Number.isFinite(v.price)||v.price<0||!Number.isInteger(v.stock)||v.stock<0)throw Error('Lengkapi harga dan stok setiap pilihan produk. Nama varian dan ukuran boleh dikosongkan jika tidak digunakan.');
  for(const f of v.files){if(f.size>5*1024*1024)throw Error('Foto varian maksimal 5 MB per file.');}
 }
 const {error:delErr}=await db.from('product_variants').delete().eq('product_id',productId);
 if(delErr)throw delErr;
 for(let i=0;i<rows.length;i++){
  const v=rows[i],{data:variant,error}=await db.from('product_variants').insert({product_id:productId,name:v.name,size:v.size,price:v.price,stock:v.stock,sort_order:i,is_active:true}).select().single();
  if(error)throw error;
  const urls=[...v.images];
  for(const file of v.files)urls.push(await upload(file,'products/variants'));
  if(urls.length){
   const {error:imgErr}=await db.from('product_variant_images').insert(urls.map((image_url,j)=>({variant_id:variant.id,image_url,sort_order:j})));
   if(imgErr)throw imgErr;
  }
 }
}
function render(){let body=$('#adminProductRows');if(body)body.innerHTML=products.map(p=>`<tr><td>${p.product_images?.[0]?.image_url?`<img class="admin-thumb" src="${escapeHtml(p.product_images[0].image_url)}" alt=""> `:''}${escapeHtml(p.name)}</td><td>${escapeHtml(p.categories?.name||'-')}</td><td>${money(p.price)}</td><td>${p.stock}</td><td><button class="action-link" data-edit="${p.id}">Edit</button> <button class="action-link" data-delete="${p.id}">Hapus</button></td></tr>`).join('')||'<tr><td colspan="5">Belum ada produk.</td></tr>';body?.querySelectorAll('[data-delete]').forEach(b=>b.onclick=async()=>{if(!confirm('Nonaktifkan produk ini?'))return;let {error}=await db.from('products').update({is_active:false}).eq('id',b.dataset.delete);if(error)return toast(error.message);await load();toast('Produk dinonaktifkan');});body?.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{let p=products.find(x=>x.id===b.dataset.edit);$('#pId').value=p.id;$('#pName').value=p.name;$('#pCat').value=p.category_id||'';$('#pPrice').value=p.price;$('#pStock').value=p.stock;$('#pCompare').value=p.compare_at_price??'';$('#pDescription').value=p.description||'';$('#pFeatured').checked=!!p.is_featured;$('#variantEditor').innerHTML='';(p.product_variants||[]).sort((a,b)=>(a.sort_order||0)-(b.sort_order||0)).forEach(variantRow);if($('#pImage')){$('#pImage').value='';$('#pImage').dataset.currentUrl=p.product_images?.[0]?.image_url||'';setPreview('pImage',$('#pImage').dataset.currentUrl);}$('#productModal').classList.remove('hidden');});let sel=$('#pCat');if(sel)sel.innerHTML=categories.map(c=>`<option value="${c.id}">${c.name}</option>`).join('');if($('#statProduct'))$('#statProduct').textContent=products.filter(p=>p.is_active).length;
if($('#statStock'))$('#statStock').textContent=products.reduce((a,p)=>a+Number(p.stock||0),0);
if($('#statOrders'))$('#statOrders').textContent=orders.filter(o=>o.status!=='cancelled').length;
if($('#statRevenue'))$('#statRevenue').textContent=money(orders.filter(o=>o.status!=='cancelled'&&(o.payment_status==='paid'||o.status==='completed')).reduce((a,o)=>a+Number(o.total||0),0));
if($('#statRevenue'))renderProductSalesChart();
const notice=$('#dashboardNotice');if(notice)notice.textContent='Data ringkasan diambil langsung dari Supabase. Pesanan dibatalkan tidak dihitung sebagai penjualan.';
let ob=$('#orderRows');if(ob)ob.innerHTML=orders.map(o=>`<tr><td>${o.order_number}</td><td>${o.customer_name}</td><td>${new Date(o.created_at).toLocaleDateString('id-ID')}</td><td>${money(o.total)}</td><td><select data-order-status="${o.id}"><option value="pending" ${o.status==='pending'?'selected':''}>Menunggu</option><option value="confirmed" ${o.status==='confirmed'?'selected':''}>Dikonfirmasi</option><option value="processing" ${o.status==='processing'?'selected':''}>Diproses</option><option value="shipped" ${o.status==='shipped'?'selected':''}>Dikirim</option><option value="completed" ${o.status==='completed'?'selected':''}>Selesai</option><option value="cancelled" ${o.status==='cancelled'?'selected':''}>Dibatalkan</option></select></td></tr>`).join('')||'<tr><td colspan="5">Belum ada pesanan.</td></tr>';
ob?.querySelectorAll('[data-order-status]').forEach(sel=>sel.onchange=async()=>{let {error}=await db.from('orders').update({status:sel.value,updated_at:new Date().toISOString()}).eq('id',sel.dataset.orderStatus);if(error){toast(error.message);return;}await db.from('order_status_history').insert({order_id:sel.dataset.orderStatus,status:sel.value,note:'Status diperbarui admin'});toast('Status pesanan diperbarui');});}

function slugify(value){return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');}
function renderCategories(){
 const body=$('#adminCategoryRows');if(!body)return;
 body.innerHTML=categories.map(c=>`<tr><td>${c.image_url?`<img class="admin-thumb" src="${escapeHtml(c.image_url)}" alt="">`:''}</td><td><strong>${escapeHtml(c.name)}</strong><br><small class="muted">${escapeHtml(c.description||'')}</small></td><td>${escapeHtml(c.slug)}</td><td>${c.sort_order}</td><td><span class="status ${c.is_active?'':'cancel'}">${c.is_active?'Aktif':'Nonaktif'}</span></td><td><button class="action-link" data-cat-edit="${c.id}">Edit</button> <button class="action-link" data-cat-toggle="${c.id}">${c.is_active?'Nonaktifkan':'Aktifkan'}</button></td></tr>`).join('')||'<tr><td colspan="6">Belum ada kategori. Tekan Tambah kategori untuk membuatnya.</td></tr>';
 body.querySelectorAll('[data-cat-edit]').forEach(b=>b.onclick=()=>{let c=categories.find(x=>x.id===b.dataset.catEdit);$('#catId').value=c.id;$('#catName').value=c.name;$('#catSlug').value=c.slug;$('#catSort').value=c.sort_order;$('#catImageFile').value='';$('#catImageFile').dataset.currentUrl=c.image_url||'';setPreview('catImage',c.image_url||'');$('#catDescription').value=c.description||'';$('#catActive').checked=!!c.is_active;$('#categoryModalTitle').textContent='Edit kategori';$('#categoryFormStatus').textContent='';$('#categoryModal').classList.remove('hidden');});
 body.querySelectorAll('[data-cat-toggle]').forEach(b=>b.onclick=async()=>{let c=categories.find(x=>x.id===b.dataset.catToggle);let {error}=await db.from('categories').update({is_active:!c.is_active,updated_at:new Date().toISOString()}).eq('id',c.id);if(error)return toast(error.message);await load();toast(c.is_active?'Kategori dinonaktifkan':'Kategori diaktifkan');});
}
function escapeHtml(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

async function upload(file,folder='products'){
 if(!file)return null;
 if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Gunakan JPG, PNG, atau WebP');
 if(file.size>5*1024*1024)throw Error('Ukuran gambar maksimal 5 MB');
 const ext=file.type==='image/jpeg'?'jpg':file.type.split('/')[1];
 const name=crypto.randomUUID()+'.'+ext;
 const path=folder+'/'+name;
 const {data,error}=await db.storage.from('hyrastore-images').upload(path,file,{upsert:false,contentType:file.type,cacheControl:'3600'});
 if(error)throw error;
 return db.storage.from('hyrastore-images').getPublicUrl(data.path).data.publicUrl;
}
function setPreview(prefix,url){
 const wrap=$('#'+prefix+'PreviewWrap'),img=$('#'+prefix+'Preview');
 if(!wrap||!img)return;
 if(url){img.src=url;wrap.classList.remove('hidden');}
 else{img.removeAttribute('src');wrap.classList.add('hidden');}
}
function bindImagePreview(inputId,prefix,removeId){
 const input=$('#'+inputId),remove=$('#'+removeId);
 input?.addEventListener('change',()=>{
   const file=input.files?.[0];
   if(!file){setPreview(prefix,input.dataset.currentUrl||'');return;}
   if(!['image/jpeg','image/png','image/webp'].includes(file.type)){input.value='';return toast('Format foto harus JPG, PNG, atau WebP');}
   if(file.size>5*1024*1024){input.value='';return toast('Ukuran foto maksimal 5 MB');}
   setPreview(prefix,URL.createObjectURL(file));
 });
 remove?.addEventListener('click',()=>{input.value='';input.dataset.currentUrl='';setPreview(prefix,'');});
}
async function applyAdminStoreName(){
 try{
  const {data,error}=await db.from('store_settings').select('setting_value').eq('setting_key','store_profile').maybeSingle();
  if(error)throw error;
  const name=String(data?.setting_value?.store_name||'').trim();
  if(!name)return;
  document.querySelectorAll('.admin-sidebar .logo span,.mobile-admin-header .logo span').forEach(el=>{
   const small=el.querySelector('small');
   el.textContent=name;
   if(small)el.appendChild(small);
  });
  document.querySelectorAll('.admin-top p').forEach(el=>{
   el.textContent=el.textContent.replace(/HYRASTORE/g,name);
  });
 }catch(err){console.warn('Nama toko admin belum dapat dimuat:',err);}
}
document.addEventListener('DOMContentLoaded',async()=>{if(!db)return;try{await Promise.all([load(),applyAdminStoreName()]);}catch(e){toast('Gagal memuat: '+e.message);console.error(e);}
bindImagePreview('catImageFile','catImage','catImageRemove');bindImagePreview('pImage','pImage','pImageRemove');

$('#addCategory')?.addEventListener('click',()=>{$('#categoryForm').reset();$('#catId').value='';$('#catImageFile').value='';$('#catImageFile').dataset.currentUrl='';setPreview('catImage','');$('#catSort').value=String(categories.length+1);$('#catActive').checked=true;$('#categoryModalTitle').textContent='Tambah kategori';$('#categoryFormStatus').textContent='';$('#categoryModal').classList.remove('hidden');});
$('#categoryModalClose')?.addEventListener('click',()=>$('#categoryModal').classList.add('hidden'));
$('#categoryCancel')?.addEventListener('click',()=>$('#categoryModal').classList.add('hidden'));
$('#categoryForm')?.addEventListener('submit',async e=>{
 e.preventDefault();
 const id=$('#catId').value,name=$('#catName').value.trim(),slug=slugify($('#catSlug').value.trim()||name),sort_order=Number($('#catSort').value),description=$('#catDescription').value.trim()||null,is_active=$('#catActive').checked,file=$('#catImageFile')?.files?.[0];
 if(!name||!slug)return toast('Nama dan slug wajib diisi');
 if(!Number.isInteger(sort_order)||sort_order<0)return toast('Urutan harus angka 0 atau lebih');
 const submit=e.submitter||$('#categoryForm button[type=submit]');if(submit){submit.disabled=true;submit.textContent='Menyimpan...';}
 try{
   let image_url=$('#catImageFile').dataset.currentUrl||null;
   if(file)image_url=await upload(file,'categories');
   const payload={name,slug,sort_order,image_url,description,is_active,updated_at:new Date().toISOString()};
   const result=id?await db.from('categories').update(payload).eq('id',id):await db.from('categories').insert(payload);
   if(result.error)throw result.error;
   $('#categoryModal').classList.add('hidden');await load();toast(id?'Kategori berhasil diperbarui':'Kategori berhasil ditambahkan');
 }catch(err){$('#categoryFormStatus').textContent=err.message||'Gagal menyimpan kategori';toast('Gagal menyimpan: '+(err.message||err));}
 finally{if(submit){submit.disabled=false;submit.textContent='Simpan kategori';}}
});
$('#addProduct')?.addEventListener('click',()=>{$('#productForm').reset();$('#pId').value='';$('#pImage').dataset.currentUrl='';$('#pCompare').value='';$('#pDescription').value='';$('#pFeatured').checked=false;$('#variantEditor').innerHTML='';setPreview('pImage','');$('#productModal').classList.remove('hidden')});
$('#modalClose')?.addEventListener('click',()=>$('#productModal').classList.add('hidden'));
$('#addVariantRow')?.addEventListener('click',()=>variantRow());
$('#productForm')?.addEventListener('submit',async e=>{
 e.preventDefault();
 const id=$('#pId').value,name=$('#pName').value.trim(),category_id=$('#pCat').value||null,price=Number($('#pPrice').value),stock=Number($('#pStock').value),compareRaw=$('#pCompare')?.value.trim()||'',compare_at_price=compareRaw===''?null:Number(compareRaw),description=$('#pDescription')?.value.trim()||null,is_featured=!!$('#pFeatured')?.checked,file=$('#pImage')?.files?.[0];
 if(!name)return toast('Nama produk wajib diisi');
 if(!Number.isFinite(price)||price<0||!Number.isInteger(stock)||stock<0||(compare_at_price!==null&&(!Number.isFinite(compare_at_price)||compare_at_price<0)))return toast('Harga, harga diskon, atau stok tidak valid');
 if(!category_id)return toast('Pilih kategori produk terlebih dahulu');
 const slug=name.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')+'-'+Date.now().toString().slice(-5);
 const submit=e.submitter||$('#productForm button[type=submit]');if(submit){submit.disabled=true;submit.textContent='Menyimpan...';}
 try{
   const payload={name,category_id,price,compare_at_price,description,stock,is_featured,is_active:true,slug,updated_at:new Date().toISOString()};
   const result=id?await db.from('products').update(payload).eq('id',id).select().single():await db.from('products').insert(payload).select().single();
   if(result.error)throw result.error;
   if(file){
     const url=await upload(file,'products');
     const {data:existing,error:readError}=await db.from('product_images').select('id').eq('product_id',result.data.id).order('sort_order',{ascending:true}).limit(1);
     if(readError)throw readError;
     let imageResult;
     if(existing?.length)imageResult=await db.from('product_images').update({image_url:url,alt_text:name,sort_order:0}).eq('id',existing[0].id);
     else imageResult=await db.from('product_images').insert({product_id:result.data.id,image_url:url,alt_text:name,sort_order:0});
     if(imageResult.error)throw imageResult.error;
   }
   await saveVariants(result.data.id);
   $('#productModal').classList.add('hidden');await load();toast('Produk dan foto berhasil disimpan');
 }catch(err){toast('Gagal menyimpan: '+(err.message||err));}
 finally{if(submit){submit.disabled=false;submit.textContent='Simpan produk';}}
});
$('#saveWa')?.addEventListener('click',async()=>{const name=($('#storeName')?.value||'').trim();const val=($('#waNumber')?.value||'').replace(/\D/g,'');if(!name){toast('Nama toko wajib diisi');$('#storeName')?.focus();return;}if(!val){toast('Nomor WhatsApp wajib diisi');$('#waNumber')?.focus();return;}try{const {data:current,error:readError}=await db.from('store_settings').select('setting_value').eq('setting_key','store_profile').maybeSingle();if(readError)throw readError;const profile={...(current?.setting_value||{}),store_name:name};const {error:nameError}=await db.from('store_settings').upsert({setting_key:'store_profile',setting_value:profile,is_public:true},{onConflict:'setting_key'});if(nameError)throw nameError;const {error:waError}=await db.from('store_settings').upsert({setting_key:'store_whatsapp',setting_value:{phone:val},is_public:true},{onConflict:'setting_key'});if(waError)throw waError;await db.from('store_settings').upsert({setting_key:'whatsapp',setting_value:{number:val},is_public:true},{onConflict:'setting_key'});if($('#profileStoreName'))$('#profileStoreName').value=name;if($('#profileWa'))$('#profileWa').value=val;toast('Nama toko dan WhatsApp berhasil disimpan');}catch(err){toast('Gagal menyimpan: '+(err.message||err));}});
});
})();
