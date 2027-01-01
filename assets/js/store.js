(()=>{
const $=s=>document.querySelector(s), money=window.HYRA_MONEY, db=window.hyraDb;
let products=[],categoryData=[],cart=JSON.parse(localStorage.getItem('hyra_cart_guest')||'[]');
let activeCartStorageKey='hyra_cart_guest';
function setCartOwner(userId){
  const nextKey=userId?'hyra_cart_'+userId:'hyra_cart_guest';
  if(nextKey===activeCartStorageKey)return;
  activeCartStorageKey=nextKey;
  try{cart=JSON.parse(localStorage.getItem(activeCartStorageKey)||'[]');}catch{cart=[];}
  count();
}
const toast=m=>{let t=$('#toast');if(t){t.textContent=m;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2300)}};
let cartSyncTimer=null,cartOwner=null;
const saveCart=()=>{localStorage.setItem(activeCartStorageKey,JSON.stringify(cart));syncCartSoon();};
async function syncCartNow(){if(!db)return;const {data:{user}}=await db.auth.getUser();if(!user)return;setCartOwner(user.id);cartOwner=user.id;const rows=cart.map(l=>({customer_id:user.id,product_id:l.id,quantity:l.qty,variant:l.variant||'',size:l.size||'',updated_at:new Date().toISOString()}));const {data:existing,error:readErr}=await db.from('cart_items').select('id,product_id,variant,size').eq('customer_id',user.id);if(readErr)throw readErr;const key=r=>[r.product_id,r.variant||'',r.size||''].join('|');const wanted=new Set(rows.map(key));const stale=(existing||[]).filter(r=>!wanted.has(key(r)));if(stale.length){const ids=stale.map(r=>r.id);const {error}=await db.from('cart_items').delete().in('id',ids);if(error)throw error;}if(rows.length){const {error}=await db.from('cart_items').upsert(rows,{onConflict:'customer_id,product_id,variant,size'});if(error)throw error;}}
function syncCartSoon(){clearTimeout(cartSyncTimer);cartSyncTimer=setTimeout(()=>syncCartNow().catch(e=>console.warn('Cart cloud sync:',e.message)),350);}
async function restoreCustomerCart(){if(!db){setCartOwner(null);return;}const {data:{user}}=await db.auth.getUser();if(!user){setCartOwner(null);return;}setCartOwner(user.id);cartOwner=user.id;const {data,error}=await db.from('cart_items').select('product_id,quantity,variant,size').eq('customer_id',user.id);if(error)throw error;const remote=(data||[]).map(r=>({id:String(r.product_id),variant:r.variant||'',size:r.size||'',qty:r.quantity,key:[r.product_id,r.variant||'',r.size||''].join('|')}));if(remote.length){cart=remote;saveCart();}else if(cart.length){await syncCartNow();}count();}
const pmap=p=>({...p,id:p.id,name:p.name,cat:p.categories?.name||'Lainnya',price:Number(p.price),oldPrice:p.compare_at_price?Number(p.compare_at_price):null,stock:p.stock,image:p.product_images?.[0]?.image_url||'',emoji:'🛍️',desc:p.description||'',variants:(p.product_variants||[]).filter(v=>v.is_active!==false).sort((a,b)=>(a.sort_order||0)-(b.sort_order||0)),sizes:[]});
async function loadProducts(){
 if(!db)throw Error('Koneksi Supabase belum siap');
 let {data,error}=await db.from('products').select('*,categories(name),product_images(image_url,sort_order),product_variants(*,product_variant_images(image_url,sort_order))').eq('is_active',true).order('created_at',{ascending:false});
 if(error)throw error;products=(data||[]).map(pmap);window.HYRA_PRODUCTS=products;return products;
}
async function loadCategories(){
 let {data,error}=await db.from('categories').select('*').eq('is_active',true).order('sort_order');
 if(error)throw error;categoryData=data||[];return categoryData;
}
const product=id=>products.find(p=>String(p.id)===String(id));
function lineVariant(l){const p=product(l.id);return p?.variants?.find(v=>(v.name||'')===(l.variant||'')&&(v.size||'')===(l.size||''));}
function linePrice(l){return Number(lineVariant(l)?.price??product(l.id)?.price??0);}
function lineStock(l){return Number(lineVariant(l)?.stock??product(l.id)?.stock??0);}
const count=()=>document.querySelectorAll('[data-cart-count]').forEach(e=>e.textContent=cart.reduce((a,x)=>a+x.qty,0));
const img=p=>p.image?`<img src="${p.image}" alt="${p.name}" onerror="this.style.display='none'">`:`<span class="fallback">${p.emoji}</span>`;
function cards(){let el=$('#productGrid');if(!el)return;let q=($('#search')?.value||'').toLowerCase(),cat=new URLSearchParams(location.search).get('cat')||window.activeCategory||'Semua',list=products.filter(p=>(cat==='Semua'||p.cat===cat)&&(p.name+' '+p.cat).toLowerCase().includes(q));let sort=$('#sort')?.value;if(sort==='low')list.sort((a,b)=>a.price-b.price);if(sort==='high')list.sort((a,b)=>b.price-a.price);
el.innerHTML=list.map(p=>`<article class="g-product"><a class="g-photo" href="product.html?id=${p.id}">${img(p)}</a><div class="g-product-info"><small>${p.cat}</small><a href="product.html?id=${p.id}"><b>${p.name}</b></a><div class="g-price">${money(p.price)}</div></div></article>`).join('')||'<p class="empty">Produk belum tersedia.</p>';}
let quickProduct=null,quickVariant=null,quickSize=null,quickQty=1;
function openQuickChoice(id){
 const p=product(id);if(!p)return;
 const variants=p.variants||[];
 if(!variants.length){add(id,'','',1);return;}
 quickProduct=p;quickVariant=null;quickSize=null;quickQty=1;
 const modal=$('#quickChoice'),host=$('#quickChoiceOptions');
 if(!modal||!host){location.href='product.html?id='+encodeURIComponent(id);return;}
 $('#quickChoiceName').textContent=p.name;$('#quickQty').textContent='1';
 const names=[...new Set(variants.map(v=>v.name))];
 host.innerHTML=`<label class="hyra-choice-field">Varian<select id="quickVariant"><option value="">Pilih varian</option>${names.map(n=>`<option value="${String(n).replace(/&/g,'&amp;').replace(/"/g,'&quot;')}">${n}</option>`).join('')}</select></label><label class="hyra-choice-field">Ukuran<select id="quickSize" disabled><option value="">Pilih ukuran</option></select></label>`;
 $('#quickChoicePrice').textContent=money(p.price);
 const vsel=$('#quickVariant'),ssel=$('#quickSize');
 vsel.onchange=()=>{quickVariant=null;quickSize=null;const rows=variants.filter(v=>v.name===vsel.value);ssel.innerHTML='<option value="">Pilih ukuran</option>'+rows.map(v=>`<option value="${String(v.size).replace(/"/g,'&quot;')}">${v.size}</option>`).join('');ssel.disabled=!rows.length;$('#quickChoicePrice').textContent=money(rows[0]?.price??p.price);};
 ssel.onchange=()=>{quickVariant=vsel.value;quickSize=ssel.value;const v=variants.find(x=>x.name===quickVariant&&x.size===quickSize);$('#quickChoicePrice').textContent=money(v?.price??p.price);};
 modal.hidden=false;document.body.classList.add('hyra-choice-open');
}
function closeQuickChoice(){const m=$('#quickChoice');if(m)m.hidden=true;document.body.classList.remove('hyra-choice-open');}
function add(id,variant='',size='',qty=1){let p=product(id),v=p?.variants?.find(x=>x.name===variant&&x.size===size),stock=Number(v?.stock??p?.stock??0);if(!p||stock<=0)return toast('Stok produk habis');let key=[id,variant,size].join('|'),line=cart.find(x=>x.key===key);if(line)line.qty=Math.min(stock,line.qty+qty);else cart.push({key,id:String(id),variant,size,qty:Math.min(stock,qty)});saveCart();count();toast('Berhasil ditambahkan ke keranjang');}
function total(){return cart.reduce((a,l)=>a+linePrice(l)*l.qty,0)}
let activePromo=null;const promoKey='hyra_active_promo';function promoDiscount(){return activePromo?cart.reduce((sum,l)=>sum+Math.min(linePrice(l),Number(activePromo.discount_per_unit||5000))*l.qty,0):0;}function discountedTotal(){return Math.max(0,total()-promoDiscount());}function readSavedPromo(){try{activePromo=JSON.parse(localStorage.getItem(promoKey)||'null')}catch{activePromo=null;}}
async function applyPromoCode(raw){const code=String(raw||'').trim().toUpperCase();if(!code)return toast('Masukkan kode promo terlebih dahulu');if(!db)return toast('Koneksi promo belum tersedia');const {data,error}=await db.from('promo_codes').select('code,reseller_name,discount_per_unit,is_active').eq('code',code).eq('is_active',true).maybeSingle();if(error){console.error(error);return toast('Promo belum siap. Admin perlu menjalankan SQL promo.');}if(!data)return toast('Kode promo tidak valid atau tidak aktif');activePromo=data;localStorage.setItem(promoKey,JSON.stringify(data));renderCart();toast('Kode '+code+' berhasil digunakan');}
function renderCart(){let el=$('#cartItems');if(!el)return;cart=cart.filter(l=>product(l.id));el.innerHTML=cart.map(l=>{let p=product(l.id);return `<article class="cart-line"><div class="cart-pic">${img(p)}</div><div class="cart-detail"><b>${p.name}</b><small>${l.variant||''} ${l.size||''}</small><strong>${money(linePrice(l)*l.qty)}</strong><div class="stepper"><button data-change="${l.key}" data-step="-1">−</button><span>${l.qty}</span><button data-change="${l.key}" data-step="1">+</button><button class="remove" data-remove="${l.key}">Hapus</button></div></div></article>`}).join('')||'<section class="hyra-empty-cart"><div class="hyra-empty-art"><span class="hyra-empty-spark hyra-spark-one">✦</span><span class="hyra-empty-cookie">🍪</span><span class="hyra-empty-spark hyra-spark-two">✧</span><span class="hyra-empty-basket">🧺</span></div><p class="hyra-empty-kicker">DAPUR HYRA · WAKTUNYA NGEMIL</p><h2>Hihu Keranjang Kosong Nih!</h2><p class="hyra-empty-copy">Belum ada camilan yang dipilih. Yuk, cari yang manis, gurih, dan bikin happy!</p><a class="g-button hyra-empty-cta" href="index.html">Yuk, pilih camilan <span>➜</span></a><span class="hyra-empty-foot">Nastar, risoles, chicken, dan lainnya menunggumu 💚</span></section>';
if($('#subtotal'))$('#subtotal').textContent=money(total());if($('#cartGrand'))$('#cartGrand').textContent=money(discountedTotal());const drow=$('#promoDiscountRow');if(drow){drow.hidden=!activePromo;$('#promoDiscount').textContent='-'+money(promoDiscount());}const pm=$('#promoMessage');if(pm)pm.textContent=activePromo?'Kode '+activePromo.code+' · Reseller '+activePromo.reseller_name+' aktif':'Diskon Rp5.000 untuk setiap unit produk.';const pi=$('#promoInput');if(pi&&activePromo)pi.value=activePromo.code;const applyBtn=$('#applyPromo');if(applyBtn)applyBtn.onclick=()=>applyPromoCode($('#promoInput')?.value);
el.querySelectorAll('[data-change]').forEach(b=>b.onclick=()=>{let l=cart.find(x=>x.key===b.dataset.change),p=product(l.id);l.qty+=Number(b.dataset.step);if(l.qty<=0)cart=cart.filter(x=>x!==l);else l.qty=Math.min(l.qty,lineStock(l));saveCart();renderCart();count()});
el.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{cart=cart.filter(x=>x.key!==b.dataset.remove);saveCart();renderCart();count()});}
function detail(){
 let id=new URLSearchParams(location.search).get('id'),p=product(id);if(!p)return;
 $('#detailName').textContent=p.name;$('#detailCategory').textContent=p.cat;$('#detailDesc').textContent=p.desc;
 $('#sheetProductName').textContent=p.name;
 const sheetImg=$('#sheetProductImage');if(sheetImg){sheetImg.src=p.image||p.product_images?.[0]?.image_url||'';sheetImg.style.display=sheetImg.src?'block':'none';}
 const variants=p.variants||[],variantHost=$('#variantChoices'),sizeHost=$('#sizeChoices'),priceEl=$('#detailPrice'),stockEl=$('#detailStock'),gallery=$('#detailImage');
 let chosenVariantName='',chosenSize='';
 let selected=null,qty=1,images=(p.product_images||[]).map(x=>x.image_url).filter(Boolean),slide=0;
 // Galeri langsung berisi foto produk dan semua foto varian sejak halaman dibuka.
 const initialVariantImages=(p.variants||[]).flatMap(v=>(v.product_variant_images||[])
  .slice().sort((a,b)=>(a.sort_order||0)-(b.sort_order||0)).map(x=>x.image_url));
 images=[...new Set([...images,...initialVariantImages].filter(Boolean))];
 if(!images.length&&p.image)images=[p.image];
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function showGallery(){
  const current=images.length?images:(p.image?[p.image]:[]);
  gallery.innerHTML=current.length?`<div class="hyra-detail-gallery"><img class="hyra-detail-main" src="${esc(current[0])}" alt="${esc(p.name)}" draggable="false"><div class="hyra-gallery-dots">${current.map((_,i)=>`<button type="button" data-slide="${i}" class="${i===0?'active':''}" aria-label="Foto ${i+1}"></button>`).join('')}</div></div>`:`<div class="hyra-detail-gallery hyra-detail-empty">🛍️</div>`;
  const main=gallery.querySelector('.hyra-detail-main');
  const go=n=>{if(!main||!current.length)return;slide=(n+current.length)%current.length;main.src=current[slide];gallery.querySelectorAll('[data-slide]').forEach((b,i)=>b.classList.toggle('active',i===slide));};
  gallery.querySelectorAll('[data-slide]').forEach(b=>b.onclick=()=>go(Number(b.dataset.slide)));
  let x=0,y=0;
  main?.addEventListener('touchstart',e=>{x=e.touches[0].clientX;y=e.touches[0].clientY;},{passive:true});
  main?.addEventListener('touchend',e=>{const dx=e.changedTouches[0].clientX-x,dy=e.changedTouches[0].clientY-y;if(Math.abs(dx)>35&&Math.abs(dx)>Math.abs(dy))go(slide+(dx<0?1:-1));},{passive:true});
  main?.addEventListener('pointerdown',e=>{x=e.clientX;y=e.clientY;});
  main?.addEventListener('pointerup',e=>{const dx=e.clientX-x,dy=e.clientY-y;if(Math.abs(dx)>35&&Math.abs(dx)>Math.abs(dy))go(slide+(dx<0?1:-1));});
 }
 function uniqueImages(list){
  const seen=new Set();
  return list.filter(Boolean).filter(url=>{if(seen.has(url))return false;seen.add(url);return true;});
 }
 function variantImages(rows){
  return uniqueImages(rows.flatMap(v=>(v.product_variant_images||[])
   .slice().sort((a,b)=>(a.sort_order||0)-(b.sort_order||0))
   .map(x=>x.image_url)));
 }
 function setGalleryForRows(rows){
  // Saat varian dipilih tetapi ukuran belum dipilih, tampilkan semua foto
  // dari seluruh ukuran varian tersebut agar pelanggan bisa langsung menggeser.
  const chosenSizeValue=chosenSize;
  const row=chosenSizeValue?rows.find(v=>v.size===chosenSizeValue):null;
  let next=row?variantImages([row]):variantImages(rows);
  if(!next.length)next=(p.product_images||[]).map(x=>x.image_url).filter(Boolean);
  if(!next.length)next=variantImages(variants);
  if(!next.length&&p.image)next=[p.image];
  images=uniqueImages(next);slide=0;showGallery();
 }
 function updateSheetVariant(rows=[]){
  const nameEl=$('#sheetProductName'),imageEl=$('#sheetProductImage');
  const chosenRows=rows.length?rows:(chosenVariantName?variants.filter(v=>v.name===chosenVariantName):[]);
  const photos=variantImages(chosenRows);
  const chosenPhoto=photos[0]||p.image||p.product_images?.[0]?.image_url||'';
  if(nameEl)nameEl.textContent=chosenVariantName?`${p.name} · ${chosenVariantName}`:p.name;
  if(imageEl){if(chosenPhoto){imageEl.src=chosenPhoto;imageEl.style.display='block';}else{imageEl.removeAttribute('src');imageEl.style.display='none';}}
 }
 function stockOf(v){const raw=v?.stock??p.stock??0;const n=Number(raw);return Number.isFinite(n)?n:0;}
 function renderSizes(rows){
  const sizes=[...new Set(rows.map(v=>v.size).filter(Boolean))];
  sizeHost.innerHTML=sizes.length?sizes.map(s=>{
   const row=rows.find(v=>String(v.size)===String(s)),soldOut=stockOf(row)<=0;
   return `<button type="button" class="hyra-size-choice ${s===chosenSize?'active':''} ${soldOut?'sold-out':''}" data-size="${esc(s)}" ${soldOut?'disabled aria-label="'+esc(s)+' stok habis"':''}>${esc(s)}${soldOut?'<small class="hyra-soldout-size">HABIS</small>':''}</button>`;
  }).join(''):'<span class="hyra-no-variants">Pilih varian untuk melihat ukuran.</span>';
  sizeHost.querySelectorAll('[data-size]').forEach(btn=>btn.onclick=()=>{
   chosenSize=btn.dataset.size;
   selected=variants.find(v=>v.name===chosenVariantName&&String(v.size)===String(chosenSize))||null;
   if(selected&&stockOf(selected)<=0){selected=null;chosenSize='';toast('Maaf, ukuran ini sedang habis');renderSizes(rows);return;}
   renderSizes(rows);applyVariant();setGalleryForRows(rows);
  });
 }
 function renderVariants(){
  const names=[...new Set(variants.map(v=>v.name).filter(Boolean))];
  variantHost.innerHTML=names.length?names.map(name=>{
   const rows=variants.filter(v=>v.name===name),photo=variantImages(rows)[0]||p.image||p.product_images?.[0]?.image_url||'';
   const soldOut=rows.every(v=>stockOf(v)<=0);
   return `<button type="button" class="hyra-variant-choice ${name===chosenVariantName?'active':''} ${soldOut?'sold-out':''}" data-variant="${esc(name)}" ${soldOut?'disabled aria-label="'+esc(name)+' stok habis"':''}>${photo?`<span class="hyra-variant-thumb"><img src="${esc(photo)}" alt=""></span>`:''}<span class="hyra-variant-name">${esc(name)}</span>${soldOut?'<span class="hyra-soldout-badge">HABIS</span>':''}</button>`;
  }).join(''):'<span class="hyra-no-variants">Produk standar tanpa varian.</span>';
  variantHost.querySelectorAll('[data-variant]').forEach(btn=>btn.onclick=()=>{
   chosenVariantName=btn.dataset.variant;chosenSize='';selected=null;
   const rows=variants.filter(v=>v.name===chosenVariantName);
   renderVariants();renderSizes(rows);applyVariant();setGalleryForRows(rows);
  });
 }
 function applyVariant(){
<<<<<<< HEAD
  // Stok pada halaman detail utama menampilkan total stok seluruh varian.
  // Di panel pilihan varian, stok tetap menampilkan stok varian/ukuran terpilih.
  const totalVariantStock=variants.length
   ? variants.reduce((sum,v)=>sum+Math.max(0,stockOf(v)),0)
   : Number(p.stock||0);
  let selectedStock=Number(p.stock||0);
  if(selected){
   selectedStock=stockOf(selected);
   priceEl.textContent=money(selected.price);
   if($('#detailOld'))$('#detailOld').textContent='';
  }else{
   const rows=chosenVariantName?variants.filter(v=>v.name===chosenVariantName):[];
   const first=rows[0];
   selectedStock=first?stockOf(first):Number(p.stock||0);
   priceEl.textContent=money(first?.price??p.price);
  }
  stockEl.textContent=`Stok tersedia: ${totalVariantStock}`;
  if($('#sheetProductPrice'))$('#sheetProductPrice').textContent=priceEl.textContent;
  if($('#sheetProductStock'))$('#sheetProductStock').textContent=`Stok tersedia: ${selectedStock}`;
  updateSheetVariant(selected?[selected]:(chosenVariantName?variants.filter(v=>v.name===chosenVariantName):[]));
  const qtyLimit=selected
   ? Math.max(0,stockOf(selected))
   : (chosenVariantName
      ? variants.filter(v=>v.name===chosenVariantName).reduce((sum,v)=>sum+Math.max(0,stockOf(v)),0)
      : totalVariantStock);
  qty=qtyLimit>0?Math.min(Math.max(1,Number(qty)||1),qtyLimit):0;
  $('#detailQty').textContent=qty;
  $('#qtyMinus').disabled=qty<=0||qty<=1;
  $('#qtyPlus').disabled=qty<=0||qty>=qtyLimit;
 }
 if(variants.length){
  // Jika produk memiliki varian bernama Random, jadikan varian itu pilihan awal
  // agar stok awal mengikuti stok varian Random, bukan stok induk produk.
  const randomRows=variants.filter(v=>String(v.name||'').trim().toLowerCase()==='random');
  if(randomRows.length){
   chosenVariantName=randomRows[0].name;
   const firstAvailable=randomRows.find(v=>stockOf(v)>0);
   const initialRow=firstAvailable||randomRows[0];
   chosenSize=initialRow.size||'';
   selected=initialRow;
   renderVariants();
   renderSizes(randomRows);
  }else{
   renderVariants();renderSizes([]);
  }
=======
  if(selected){priceEl.textContent=money(selected.price);stockEl.textContent=`Stok tersedia: ${selected.stock}`;if($('#detailOld'))$('#detailOld').textContent='';}
  else{
   const rows=chosenVariantName?variants.filter(v=>v.name===chosenVariantName):[];
   const first=rows[0];
   priceEl.textContent=money(first?.price??p.price);
   stockEl.textContent=`Stok tersedia: ${first?.stock??p.stock}`;
  }
  if($('#sheetProductPrice'))$('#sheetProductPrice').textContent=priceEl.textContent;
  if($('#sheetProductStock'))$('#sheetProductStock').textContent=stockEl.textContent;
  updateSheetVariant(selected?[selected]:(chosenVariantName?variants.filter(v=>v.name===chosenVariantName):[]));
  qty=Math.min(qty,Math.max(1,Number(selected?.stock??p.stock)));$('#detailQty').textContent=qty;
 }
 if(variants.length){
  renderVariants();renderSizes([]);
>>>>>>> 4dde8690d6996e9ae2431f7b936a3ae08ec9e215
 }else{
  variantHost.innerHTML='<span class="hyra-no-variants">Produk standar tanpa varian.</span>';
  sizeHost.innerHTML='<span class="hyra-no-variants">Ukuran standar.</span>';
  selected=null;
 }
 showGallery();applyVariant();
<<<<<<< HEAD
 const currentQtyLimit=()=>selected
  ? Math.max(0,stockOf(selected))
  : (chosenVariantName
     ? variants.filter(v=>v.name===chosenVariantName).reduce((sum,v)=>sum+Math.max(0,stockOf(v)),0)
     : (variants.length?variants.reduce((sum,v)=>sum+Math.max(0,stockOf(v)),0):Math.max(0,Number(p.stock||0))));
 const syncQty=()=>{
  const limit=currentQtyLimit();
  qty=limit>0?Math.max(1,Math.min(Number(qty)||1,limit)):0;
  $('#detailQty').textContent=qty;
  $('#qtyMinus').disabled=qty<=0||qty<=1;
  $('#qtyPlus').disabled=qty<=0||qty>=limit;
 };
 $('#qtyMinus').onclick=()=>{qty=Math.max(1,qty-1);syncQty();};
 $('#qtyPlus').onclick=()=>{const limit=currentQtyLimit();if(limit>0)qty=Math.min(limit,Math.max(1,qty)+1);syncQty();};
=======
 $('#qtyMinus').onclick=()=>{$('#detailQty').textContent=qty=Math.max(1,qty-1)};
 $('#qtyPlus').onclick=()=>{$('#detailQty').textContent=qty=Math.min(Number(selected?.stock??p.stock),qty+1)};
>>>>>>> 4dde8690d6996e9ae2431f7b936a3ae08ec9e215
 const sheet=$('#variantSheet'),openSheet=()=>{sheet.classList.add('open');sheet.setAttribute('aria-hidden','false');document.body.classList.add('hyra-sheet-open');};
 const closeSheet=()=>{sheet.classList.remove('open');sheet.setAttribute('aria-hidden','true');document.body.classList.remove('hyra-sheet-open');};
 $('#openCartOptions').onclick=()=>{ $('#detailAdd').dataset.mode='cart';openSheet();};
 $('#openBuyOptions').onclick=()=>{ $('#detailAdd').dataset.mode='buy';openSheet();};
 $('#closeVariantSheet').onclick=closeSheet;
 sheet.addEventListener('click',e=>{if(e.target===sheet)closeSheet();});
 const completePurchase=()=>{if(variants.length&&!selected)return toast('Silakan pilih varian dan ukuran yang masih tersedia');if((selected&&stockOf(selected)<=0)||(!variants.length&&Number(p.stock||0)<=0))return toast('Maaf, produk sedang habis');add(p.id,selected?.name||'',selected?.size||'',qty);const mode=$('#detailAdd').dataset.mode;closeSheet();if(mode==='buy')location.href='cart.html';};
 $('#detailAdd').onclick=completePurchase;
 $('#sheetBuyNow').onclick=()=>{$('#detailAdd').dataset.mode='buy';completePurchase();};
}
async function checkout(){
 readSavedPromo();
 let summary=$('#checkoutItems');if(!summary)return;
 const {data:{user}}=await db.auth.getUser();
 if(!user){location.href='customer-auth.html?next=checkout.html';return;}
 let paymentMethods=[],selectedPayment='',activeMethod=null;
 const fmt=v=>money(Number(v||0));
 const escapeHtml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function drawSummary(){
  const subtotal=total();
  const discount=promoDiscount();
  const delivery=0;
  summary.innerHTML=cart.map(l=>{
   const p=product(l.id),unit=linePrice(l);
   return `<div class="summary-line"><span>${escapeHtml(p.name)} × ${l.qty}</span><b>${fmt(unit*l.qty)}</b></div>`;
  }).join('');
  summary.innerHTML+=`<div class="g-summary-row"><span>Subtotal</span><b>${fmt(subtotal)}</b></div>`;
  if(activePromo){
   summary.innerHTML+=`<div class="g-summary-row hyra-checkout-discount"><span>Diskon reseller ${escapeHtml(activePromo.reseller_name||activePromo.code)}</span><b>−${fmt(discount)}</b></div>`;
  }
  $('#deliveryFee').textContent=fmt(delivery);
  $('#checkoutTotal').textContent=fmt(Math.max(0,subtotal-discount)+delivery);
 }
 function ensurePaymentModal(){
  let modal=$('#hyraPaymentModal');if(modal)return modal;
  modal=document.createElement('div');modal.id='hyraPaymentModal';modal.className='hyra-pay-modal';modal.hidden=true;modal.setAttribute('aria-hidden','true');
  modal.innerHTML=`<div class="hyra-pay-dialog" role="dialog" aria-modal="true" aria-labelledby="hyraPayTitle"><button type="button" class="hyra-pay-close" id="hyraPayClose" aria-label="Tutup">×</button><div id="hyraPayContent"></div></div>`;
  document.body.appendChild(modal);
  modal.addEventListener('click',e=>{if(e.target===modal)closePaymentModal();});
  modal.querySelector('#hyraPayClose').onclick=closePaymentModal;
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closePaymentModal();});
  return modal;
 }
 function closePaymentModal(){const modal=$('#hyraPaymentModal');if(!modal)return;modal.hidden=true;modal.setAttribute('aria-hidden','true');document.body.classList.remove('hyra-payment-modal-open');}
 function openPaymentModal(method){
  activeMethod=method;const modal=ensurePaymentModal(),content=$('#hyraPayContent');
  const title=escapeHtml(method.name||'Pembayaran');
  if(method.type==='qris'){
   content.innerHTML=`<div class="hyra-pay-eyebrow">PEMBAYARAN QRIS</div><h2 id="hyraPayTitle">${title}</h2><p class="hyra-pay-note">Screenshot gambar QRIS atau pindai langsung menggunakan aplikasi pembayaran Anda.</p>${method.qr_image?`<div class="hyra-pay-qr-wrap"><img class="hyra-pay-qr" src="${escapeHtml(method.qr_image)}" alt="Kode QRIS ${title}"></div>`:'<p class="hyra-payment-warning">QRIS belum diunggah. Silakan pilih metode lain atau hubungi toko.</p>'}${method.account_name?`<p class="hyra-payment-owner">Atas nama: <b>${escapeHtml(method.account_name)}</b></p>`:''}${method.description?`<p class="hyra-pay-description">${escapeHtml(method.description)}</p>`:''}<button type="button" class="g-button g-wide hyra-pay-primary" id="hyraPayConfirm" ${method.qr_image?'':'disabled'}>Konfirmasi & Pesan via WhatsApp <span>➜</span></button><button type="button" class="hyra-pay-secondary" id="hyraPayCancel">Tutup</button>`;
   $('#hyraPayConfirm')?.addEventListener('click',()=>{closePaymentModal();submitOrder();});
  }else if(method.type==='bank'||method.type==='ewallet'){
   const number=String(method.account_number||'');
   content.innerHTML=`<div class="hyra-pay-eyebrow">DETAIL PEMBAYARAN</div><h2 id="hyraPayTitle">${title}</h2><p class="hyra-pay-note">${method.type==='bank'?'Transfer ke nomor rekening berikut.':'Kirim pembayaran ke nomor akun berikut.'}</p><div class="hyra-pay-account-label">${method.type==='bank'?'Nomor rekening':'Nomor akun'}</div><div class="hyra-pay-account"><strong id="hyraPayAccountNumber">${escapeHtml(number||'Nomor belum diatur')}</strong><button type="button" id="hyraPayCopy" ${number?'':'disabled'}>Salin</button></div>${method.account_name?`<p class="hyra-payment-owner">Atas nama: <b>${escapeHtml(method.account_name)}</b></p>`:''}${method.description?`<p class="hyra-pay-description">${escapeHtml(method.description)}</p>`:''}<button type="button" class="g-button g-wide hyra-pay-primary" id="hyraPayCancel">Tutup</button><p class="hyra-pay-footnote">Setelah menyalin detail pembayaran, lanjutkan pemesanan melalui tombol WhatsApp di halaman ini.</p>`;
   $('#hyraPayCopy')?.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(number);toast('Nomor berhasil disalin');}catch(e){const input=document.createElement('textarea');input.value=number;document.body.appendChild(input);input.select();const ok=document.execCommand('copy');input.remove();toast(ok?'Nomor berhasil disalin':'Tidak dapat menyalin nomor');}});
  }else{
   content.innerHTML=`<div class="hyra-pay-eyebrow">METODE PEMBAYARAN</div><h2 id="hyraPayTitle">${title}</h2><p class="hyra-pay-note">${escapeHtml(method.description||'Pembayaran dilakukan saat pesanan diterima.')}</p><button type="button" class="g-button g-wide hyra-pay-primary" id="hyraPayCancel">Tutup</button>`;
  }
  $('#hyraPayCancel')?.addEventListener('click',closePaymentModal);
  modal.hidden=false;modal.setAttribute('aria-hidden','false');document.body.classList.add('hyra-payment-modal-open');
 }
 async function loadPaymentMethods(){
  const {data,error}=await db.from('store_settings').select('setting_value').eq('setting_key','payment_methods').maybeSingle();
  if(error)throw error;
  paymentMethods=Array.isArray(data?.setting_value)?data.setting_value.filter(x=>x&&x.active!==false):[];
  // Selalu tampilkan COD paling atas; urutan metode lain tetap mengikuti pengaturan admin.
  paymentMethods.sort((a,b)=>(a.type==='cod'?0:1)-(b.type==='cod'?0:1));
  if(!paymentMethods.length)paymentMethods=[
   {id:'qris-default',name:'QRIS',type:'qris',description:'Scan QRIS untuk membayar pesanan.',active:true},
   {id:'bank-default',name:'Transfer Bank',type:'bank',description:'Konfirmasi pembayaran melalui WhatsApp.',active:true},
   {id:'cod-default',name:'Bayar di Tempat',type:'cod',description:'Bayar saat pesanan diterima.',active:true}
  ];
  const host=$('#paymentMethods');
  host.innerHTML=paymentMethods.map((m,i)=>`<label class="hyra-payment-option"><input type="radio" name="paymentMethod" value="${escapeHtml(m.id)}" ${i===0?'checked':''}><span class="hyra-payment-icon">${m.type==='qris'?'▦':m.type==='bank'?'▤':m.type==='ewallet'?'▣':'◉'}</span><span class="hyra-payment-option-copy"><b>${escapeHtml(m.name)}</b><small>${escapeHtml(m.description||({qris:'Lihat kode QR untuk membayar',bank:'Lihat nomor rekening',ewallet:'Lihat nomor akun',cod:'Bayar saat pesanan diterima'}[m.type]||''))}</small></span><i>›</i></label>`).join('');
  selectedPayment=paymentMethods[0]?.id||'';
  host.querySelectorAll('.hyra-payment-option').forEach(label=>label.addEventListener('click',()=>{const radio=label.querySelector('input');if(radio){radio.checked=true;selectedPayment=radio.value;const method=paymentMethods.find(m=>m.id===selectedPayment);if(method)openPaymentModal(method);}}));
 }
 async function submitOrder(){
  if(!cart.length)return toast('Keranjang masih kosong');
  const name=$('#customerName').value.trim(),phone=$('#customerPhone').value.trim(),address=$('#customerAddress').value.trim();
  if(!name||!phone||!address)return toast('Lengkapi nama, WhatsApp, dan alamat');
  const method=paymentMethods.find(m=>m.id===selectedPayment);
  if(!method)return toast('Pilih metode pembayaran terlebih dahulu');
  if(method.type==='qris'&&!method.qr_image)return toast('QRIS belum tersedia. Hubungi toko atau pilih metode lain.');
  const btn=$('#placeOrder'),original=btn.innerHTML;btn.disabled=true;btn.textContent='Memproses pesanan…';
  try{
   const {data:{user:currentUser}}=await db.auth.getUser();
   const itemSnapshot=cart.map(l=>{const p=product(l.id);const original=linePrice(l),discount=activePromo?Math.min(original,Number(activePromo.discount_per_unit||5000)):0;return {name:p.name,variant:l.variant,size:l.size,qty:l.qty,price:original-discount,originalPrice:original,subtotal:(original-discount)*l.qty};});
   const {data:order,error}=await db.rpc('hyra_create_order',{p_customer_name:name,p_customer_phone:phone,p_delivery_address:address,p_delivery_method:'regular',p_delivery_fee:0,p_items:cart.map(l=>({product_id:l.id,quantity:l.qty,variant:l.variant||'',size:l.size||'',variant_id:lineVariant(l)?.id||null})),p_promo_code:activePromo?.code||null});
   if(error)throw error;
   const orderNo=order.order_number||order.id,paymentLabel=method.name;
   if(order.id)await db.from('orders').update({payment_method:paymentLabel}).eq('id',order.id);
   else if(order.order_number)await db.from('orders').update({payment_method:paymentLabel}).eq('order_number',order.order_number);
   const totalAmount=Number(order.total||itemSnapshot.reduce((a,x)=>a+x.subtotal,0));
   const lines=itemSnapshot.map(x=>`*${x.name}${x.variant?' — '+x.variant:''}${x.size?' ('+x.size+')':''}*\n- Jumlah: ${x.qty} x ${fmt(x.price)} = ${fmt(x.subtotal)}`).join('\n\n');
   const waSettings=await db.from('store_settings').select('setting_value').eq('setting_key','store_whatsapp').maybeSingle();
   let wa=String(waSettings.data?.setting_value?.phone||'085161231424').replace(/\D/g,'');if(wa.startsWith('0'))wa='62'+wa.slice(1);
   const greeting='Hallo Dapur HYRA, Saya Mau Pesan:\n\n'+lines+(activePromo?'\n\n*Kode Promo: '+activePromo.code+' ('+activePromo.reseller_name+')*\n*Diskon: '+fmt(Number(order.discount_amount||promoDiscount()) )+'*':'')+'\n\n*Total Pembayaran: '+fmt(totalAmount)+'*\n*Metode Pembayaran: '+paymentLabel+'*\n\nNama: '+name+'\nNo. WhatsApp: '+phone+'\nAlamat: '+address+'\nNo. Pesanan: '+orderNo+'\n\nMohon konfirmasi pesanan saya. Terima kasih.';
   localStorage.setItem('hyra_last_order',JSON.stringify({id:orderNo,total:totalAmount,name,phone,address,payment:paymentLabel,items:itemSnapshot,promo:activePromo?.code||null,discount:Number(order.discount_amount||promoDiscount())}));
   activePromo=null;localStorage.removeItem(promoKey);cart=[];saveCart();await db.from('cart_items').delete().eq('customer_id',currentUser.id);
   btn.disabled=true;btn.textContent='Pesanan berhasil dicatat! Cek WhatsApp & Pesanan Saya';
   setTimeout(()=>{location.href='https://wa.me/'+wa+'?text='+encodeURIComponent(greeting);},900);
  }catch(error){console.error(error);toast('Pesanan gagal: '+(error.message||error));btn.disabled=false;btn.innerHTML=original;}
 }
 drawSummary();
 try{await loadPaymentMethods();}catch(e){console.error(e);$('#paymentMethods').innerHTML='<p class="muted">Metode pembayaran gagal dimuat: '+(e.message||'')+'</p>';}
 $('#placeOrder').onclick=submitOrder;
}
async function success(){let o=JSON.parse(localStorage.getItem('hyra_last_order')||'null');if(!o)return;if($('#successId'))$('#successId').textContent=o.id;if($('#successTotal'))$('#successTotal').textContent=money(o.total);$('#sendWhatsApp')?.addEventListener('click',()=>{let wa=localStorage.getItem('hyra_whatsapp')||'';window.open(`https://wa.me/${wa.replace(/\D/g,'')}?text=${encodeURIComponent('Halo HYRASTORE, saya ingin konfirmasi pesanan '+o.id+'. Total '+money(o.total))}`,'_blank')});}
function categories(){
 let el=$('#categoryCards');
 if(el)el.innerHTML=categoryData.map(c=>`<a class="category-row" href="index.html?cat=${encodeURIComponent(c.name)}">${c.image_url?`<img class="category-row-photo" src="${c.image_url}" alt="${c.name}">`:'<span class="category-row-photo" style="display:grid;place-items:center">🛍️</span>'}<div><b>${c.name}</b><small>${c.description||'Produk pilihan'}</small></div><i>›</i></a>`).join('')||'<p>Belum ada kategori.</p>';
 const home=$('#categoryLinks');
 if(home){
  const selected=window.activeCategory||new URLSearchParams(location.search).get('cat')||'Semua';
  const allButton=`<button type="button" class="${selected==='Semua'?'is-active':''}" data-cat="Semua" aria-pressed="${selected==='Semua'}"><span class="g-cat-chip-icon" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/></svg></span><small>Semua</small></button>`;
  const categoryButtons=categoryData.map(c=>{
   const name=String(c.name||'');
   const active=name===selected;
   const safeName=name.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
   const visual=c.image_url?`<img class="g-cat-photo" src="${c.image_url}" alt="" loading="lazy">`:'<span class="g-cat-chip-icon">🛍</span>';
   return `<button type="button" data-cat="${safeName}" class="${active?'is-active':''}" aria-pressed="${active}">${visual}<small>${safeName}</small></button>`;
  }).join('');
  home.innerHTML=allButton+categoryButtons;
  home.querySelectorAll('[data-cat]').forEach(b=>b.onclick=()=>{
   window.activeCategory=b.dataset.cat;
   home.querySelectorAll('[data-cat]').forEach(x=>{const on=x===b;x.classList.toggle('is-active',on);x.setAttribute('aria-pressed',String(on));});
   cards();
   document.querySelector('#products')?.scrollIntoView({behavior:'smooth',block:'start'});
  });
 }
}
async function ordersPage(){
 const el=$('#ordersList');if(!el)return;
 if(!db){el.innerHTML='<div class="hyra-orders-login"><span class="hyra-orders-login-icon" aria-hidden="true"><img src="assets/images/dapur-hyra-mascot.png" alt=""></span><h2>Masuk untuk melihat pesanan</h2><p>Riwayat belanja tersimpan aman di akun DAPUR HYRA kamu.</p><a class="g-button" href="customer-auth.html?next=orders.html">Masuk ke akun</a></div>';return;}
 const {data:{user}}=await db.auth.getUser();
 if(!user){el.innerHTML='<div class="hyra-orders-login"><span class="hyra-orders-login-icon" aria-hidden="true"><img src="assets/images/dapur-hyra-mascot.png" alt=""></span><h2>Masuk untuk melihat pesanan</h2><p>Riwayat belanja tersimpan aman di akun DAPUR HYRA kamu.</p><a class="g-button" href="customer-auth.html?next=orders.html">Masuk ke akun</a></div>';return;}
 const {data,error}=await db.from('orders').select('*,order_items(*,products(name))').eq('customer_id',user.id).order('created_at',{ascending:false});
 if(error){el.innerHTML='<p class="empty">Pesanan belum dapat dimuat. '+String(error.message||'')+'</p>';return;}
 const orders=data||[];
 const statusMap={pending:['Menunggu konfirmasi','wait'],confirmed:['Dikonfirmasi','info'],processing:['Sedang diproses','info'],shipped:['Dalam pengiriman','ship'],completed:['Selesai','done'],cancelled:['Dibatalkan','cancel']};
 const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const itemCount=o=>(o.order_items||[]).reduce((n,i)=>n+Number(i.quantity||1),0);
 const tabs=[['all','Semua'],['pending','Menunggu'],['confirmed','Dikonfirmasi'],['processing','Diproses'],['shipped','Dikirim'],['completed','Selesai'],['cancelled','Dibatalkan']];
 const counts=Object.fromEntries(tabs.map(([k])=>[k,k==='all'?orders.length:orders.filter(o=>o.status===k).length]));
 const renderCards=(filter='all')=>{
  const shown=filter==='all'?orders:orders.filter(o=>o.status===filter);
  const cards=shown.map((o,index)=>{
   const st=statusMap[o.status]||[o.status||'Diproses','info'];
   const items=o.order_items||[];
   const itemHtml=items.map(i=>`<div class="hyra-order-item"><span>${safe(i.products?.name||i.product_name||'Produk')} × ${Number(i.quantity||1)}${i.variant_name||i.variant||i.size?` <small>(${safe(i.variant_name||i.variant||i.size)})</small>`:''}</span><b>${money(i.line_total??i.subtotal??(Number(i.unit_price||i.price||0)*Number(i.quantity||1)))}</b></div>`).join('');
   const proof=o.delivery_proof_url?`<button class="hyra-proof-link" type="button" data-proof-open="${safe(o.id)}">Lihat bukti pengiriman ↗</button>`:'';
   return `<article class="hyra-order-card hyra-order-compact"><button class="hyra-order-summary" type="button" data-order-toggle="${safe(o.id)}" aria-expanded="false"><span class="hyra-order-summary-main"><small>NO. PESANAN</small><b>${safe(o.order_number||o.id)}</b><span>${new Date(o.created_at).toLocaleDateString('id-ID')} · ${itemCount(o)} produk</span></span><span class="hyra-order-summary-side"><i class="hyra-order-status ${st[1]}">${st[0]}</i><b>${money(o.total)}</b><small class="hyra-detail-hint">Lihat detail⌄</small></span></button><div class="hyra-order-detail" id="order-detail-${safe(o.id)}" hidden><div class="hyra-order-date">${new Date(o.created_at).toLocaleString('id-ID')}</div><div class="hyra-order-items">${itemHtml||'<p class="muted">Rincian produk tidak tersedia.</p>'}</div><div class="hyra-order-total"><span>Total pembayaran</span><b>${money(o.total)}</b></div>${proof}</div></article>`;
  }).join('');
  const list=$('#hyraOrderCards');if(list)list.innerHTML=cards||'<div class="hyra-orders-empty"><b>Belum ada pesanan di tab ini</b><p>Pesanan kamu akan muncul di sini.</p></div>';
 };
 el.innerHTML=`<div class="hyra-order-tabs" role="tablist" aria-label="Filter status pesanan">${tabs.map(([k,label],i)=>`<button type="button" class="hyra-order-tab ${i===0?'is-active':''}" data-order-filter="${k}">${label}<span>${counts[k]}</span></button>`).join('')}</div><div id="hyraOrderCards"></div><div class="hyra-proof-modal" id="hyraProofModal" hidden role="dialog" aria-modal="true" aria-label="Bukti pengiriman"><div class="hyra-proof-modal-panel"><img id="hyraProofImage" alt="Bukti pengiriman"><p>Bukti pengiriman pesanan</p><button type="button" class="hyra-proof-close" data-proof-close aria-label="Tutup">Tutup</button></div></div>`;
 renderCards('all');
 el.querySelectorAll('[data-order-filter]').forEach(btn=>btn.addEventListener('click',()=>{el.querySelectorAll('[data-order-filter]').forEach(x=>x.classList.toggle('is-active',x===btn));renderCards(btn.dataset.orderFilter);}));
 el.onclick=e=>{
  const toggle=e.target.closest('[data-order-toggle]');
  if(toggle){const detail=$('#order-detail-'+CSS.escape(toggle.dataset.orderToggle));if(detail){const open=detail.hidden;detail.hidden=!open;toggle.setAttribute('aria-expanded',String(open));const hint=toggle.querySelector('.hyra-detail-hint');if(hint)hint.textContent=open?'Tutup detail⌃':'Lihat detail⌄';}return;}
  const proof=e.target.closest('[data-proof-open]');
  if(proof){const order=orders.find(o=>String(o.id)===proof.dataset.proofOpen);if(order?.delivery_proof_url){$('#hyraProofImage').src=order.delivery_proof_url;$('#hyraProofModal').hidden=false;document.body.classList.add('hyra-modal-open');}return;}
  if(e.target.closest('[data-proof-close]')||e.target.id==='hyraProofModal'){const modal=$('#hyraProofModal');modal.hidden=true;$('#hyraProofImage').removeAttribute('src');document.body.classList.remove('hyra-modal-open');}
 };
}

document.addEventListener('DOMContentLoaded',async()=>{
 if(db){const {data:{user}}=await db.auth.getUser();setCartOwner(user?.id||null);}else setCartOwner(null);
 count();
 $('#search')?.addEventListener('input',cards);
 $('#sort')?.addEventListener('change',cards);
 $('#quickChoiceClose')?.addEventListener('click',closeQuickChoice);
 $('#quickChoice')?.addEventListener('click',e=>{if(e.target.id==='quickChoice')closeQuickChoice();});
 $('#quickQtyMinus')?.addEventListener('click',()=>{$('#quickQty').textContent=quickQty=Math.max(1,quickQty-1);});
 $('#quickQtyPlus')?.addEventListener('click',()=>{const v=quickProduct?.variants?.find(x=>x.name===quickVariant&&x.size===quickSize);const max=Number(v?.stock??quickProduct?.stock??99);$('#quickQty').textContent=quickQty=Math.min(max,quickQty+1);});
 $('#quickChoiceAdd')?.addEventListener('click',()=>{if(!quickProduct)return;if(quickProduct.variants?.length&&(!quickVariant||!quickSize))return toast('Pilih varian dan ukuran terlebih dahulu');add(quickProduct.id,quickVariant||'',quickSize||'',quickQty);closeQuickChoice();});

 try{
   // Load categories and products independently: a products RLS error must not hide categories.
   const categoryTask=loadCategories().then(()=>{categories();}).catch(e=>{
     console.error('HYRA categories:',e);
     const list=$('#categoryCards');if(list)list.innerHTML='<p class="empty">Kategori belum dapat dimuat. Periksa izin SELECT tabel categories.</p>';
     const home=$('#categoryLinks');if(home)home.innerHTML='<p class="muted">Kategori belum dapat dimuat.</p>';
     toast('Kategori gagal dimuat: '+(e.message||'periksa koneksi'));
   });
   const productTask=loadProducts().then(()=>{cards();detail();renderCart();}).catch(e=>{
     console.error('HYRA products:',e);
     const grid=$('#productGrid');if(grid)grid.innerHTML='<p class="empty">Produk belum tersedia atau akses baca produk belum diizinkan.</p>';
     products=[];window.HYRA_PRODUCTS=products;
   });
   await Promise.allSettled([categoryTask,productTask]);
   await restoreCustomerCart().catch(e=>console.warn('Cart restore:',e.message));
   categories();
   cards();
   renderCart();
   await checkout().catch(e=>console.error('HYRA checkout:',e));
   success();
   await ordersPage().catch(e=>console.error('HYRA orders:',e));
   if($('#ordersList')&&!window.__hyraOrdersRefreshBound){window.__hyraOrdersRefreshBound=true;window.addEventListener('focus',()=>ordersPage().catch(console.error));document.addEventListener('visibilitychange',()=>{if(!document.hidden&&$('#ordersList'))ordersPage().catch(console.error);});}
   document.querySelectorAll('#categoryLinks [data-cat]').forEach(b=>b.onclick=()=>{
     window.activeCategory=b.dataset.cat;
     document.querySelectorAll('#categoryLinks [data-cat]').forEach(x=>{
       const on=x===b;
       x.classList.toggle('is-active',on);
       x.setAttribute('aria-pressed',String(on));
     });
     cards();
     document.querySelector('#products')?.scrollIntoView({behavior:'smooth',block:'start'});
   });
 }catch(e){console.error('HYRA startup:',e);toast('Ada bagian toko yang gagal dimuat.');}
});
window.HYRA={add,refresh:loadProducts};
})();
