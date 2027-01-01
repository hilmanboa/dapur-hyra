-- HYRA SHOP integration migration v1
-- Run once in Supabase SQL Editor AFTER the initial 9-table schema.
-- Secure checkout: prices and stock are read/validated on the server.
create or replace function public.hyra_create_order(
  p_customer_name text,
  p_customer_phone text,
  p_delivery_address text,
  p_delivery_method text,
  p_delivery_fee numeric,
  p_items jsonb
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders;
  v_item jsonb;
  v_product public.products;
  v_qty integer;
  v_subtotal numeric(14,2) := 0;
  v_total numeric(14,2);
  v_number text;
begin
  if v_uid is null then raise exception 'Silakan login terlebih dahulu'; end if;
  if coalesce(trim(p_customer_name),'') = '' or coalesce(trim(p_customer_phone),'') = '' or coalesce(trim(p_delivery_address),'') = '' then
    raise exception 'Nama, nomor WhatsApp, dan alamat wajib diisi';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Keranjang kosong';
  end if;
  if p_delivery_fee < 0 then raise exception 'Biaya pengiriman tidak valid'; end if;

  -- Lock products and validate current stock and server-side price.
  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    if v_qty < 1 then raise exception 'Jumlah produk tidak valid'; end if;
    select * into v_product from public.products
      where id = (v_item->>'product_id')::uuid and is_active = true
      for update;
    if not found then raise exception 'Produk tidak ditemukan atau tidak aktif'; end if;
    if v_product.stock < v_qty then raise exception 'Stok tidak cukup untuk produk: %', v_product.name; end if;
    v_subtotal := v_subtotal + (v_product.price * v_qty);
  end loop;

  v_total := v_subtotal + p_delivery_fee;
  v_number := 'HYR-' || to_char(now() at time zone 'utc','YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));

  insert into public.orders(
    order_number,customer_id,customer_name,customer_phone,delivery_address,
    delivery_method,payment_method,payment_status,status,subtotal,delivery_fee,total
  ) values (
    v_number,v_uid,trim(p_customer_name),trim(p_customer_phone),trim(p_delivery_address),
    coalesce(nullif(p_delivery_method,''),'regular'),'manual','unpaid','pending',
    v_subtotal,p_delivery_fee,v_total
  ) returning * into v_order;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.products where id = (v_item->>'product_id')::uuid for update;
    insert into public.order_items(order_id,product_id,product_name,quantity,unit_price,line_total)
    values(v_order.id,v_product.id,v_product.name,v_qty,v_product.price,v_product.price*v_qty);
    update public.products set stock = stock - v_qty, updated_at = now() where id = v_product.id;
  end loop;

  insert into public.order_status_history(order_id,status,note,changed_by)
  values(v_order.id,'pending','Pesanan dibuat oleh pelanggan',v_uid);
  return v_order;
end;
$$;

revoke all on function public.hyra_create_order(text,text,text,text,numeric,jsonb) from public, anon;
grant execute on function public.hyra_create_order(text,text,text,text,numeric,jsonb) to authenticated;

-- Categories used by the initial storefront.
insert into public.categories(name,slug,description,sort_order)
values
 ('Buah & Sayur','buah-sayur','Buah dan sayuran segar',1),
 ('Dairy & Eggs','dairy-eggs','Susu, telur, dan produk segar',2),
 ('Snack','snack','Camilan pilihan',3),
 ('Bakery','bakery','Roti dan bakery',4),
 ('Minuman','minuman','Minuman segar',5)
on conflict (slug) do nothing;


-- Seed initial catalog so the storefront is not empty on first connection.
insert into public.products(category_id,name,slug,description,price,compare_at_price,stock,is_active,is_featured)
select c.id,v.name,v.slug,v.description,v.price,v.old_price,v.stock,true,v.featured
from (values
 ('Buah & Sayur','Fresh Avocado','fresh-avocado','Alpukat segar, creamy, bernutrisi dan dipilih dengan kualitas terbaik.',34500::numeric,42000::numeric,18,true),
 ('Buah & Sayur','Blueberry Fresh','blueberry-fresh','Blueberry segar dengan rasa manis dan sedikit asam.',22500::numeric,null::numeric,24,true),
 ('Buah & Sayur','Strawberry','strawberry','Strawberry pilihan, segar dan harum.',21500::numeric,null::numeric,35,false),
 ('Buah & Sayur','Kiwi Gold','kiwi-gold','Kiwi segar kaya vitamin.',18500::numeric,null::numeric,29,false),
 ('Buah & Sayur','Banana Cavendish','banana-cavendish','Pisang pilihan yang manis dan lembut.',12500::numeric,null::numeric,40,false),
 ('Dairy & Eggs','Fresh Milk Full Cream','fresh-milk-full-cream','Susu full cream untuk keluarga.',18000::numeric,null::numeric,22,false),
 ('Bakery','Whole Wheat Bread','whole-wheat-bread','Roti gandum lembut dan fresh setiap hari.',22500::numeric,null::numeric,15,false),
 ('Minuman','Orange Juice','orange-juice','Jus jeruk segar.',16000::numeric,null::numeric,30,false),
 ('Snack','Potato Chips','potato-chips','Camilan renyah untuk teman santai.',15000::numeric,null::numeric,50,false)
) as v(category_name,name,slug,description,price,old_price,stock,featured)
join public.categories c on c.name=v.category_name
on conflict (slug) do nothing;

insert into public.product_images(product_id,image_url,alt_text,sort_order)
select p.id,v.image_url,p.name,0
from (values
 ('fresh-avocado','https://images.unsplash.com/photo-1523047915028-0e9ba9a8b8a1?w=900'),
 ('blueberry-fresh','https://images.unsplash.com/photo-1498557850523-fd3d118b962e?w=900'),
 ('strawberry','https://images.unsplash.com/photo-1464965911861-746a04b4bca6?w=900'),
 ('kiwi-gold','https://images.unsplash.com/photo-1585059895524-72359e06133a?w=900'),
 ('banana-cavendish','https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?w=900'),
 ('fresh-milk-full-cream','https://images.unsplash.com/photo-1563636619-e9143da7973b?w=900'),
 ('whole-wheat-bread','https://images.unsplash.com/photo-1509440159596-0249088772ff?w=900'),
 ('orange-juice','https://images.unsplash.com/photo-1600271886742-f049cd451bba?w=900'),
 ('potato-chips','https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=900')
) as v(slug,image_url)
join public.products p on p.slug=v.slug
where not exists(select 1 from public.product_images i where i.product_id=p.id);

-- Store notice is public-readable; only admins can change it (existing admin policy).
insert into public.store_settings(setting_key,setting_value,is_public)
values ('customer_notices','[]'::jsonb,true)
on conflict (setting_key) do nothing;
