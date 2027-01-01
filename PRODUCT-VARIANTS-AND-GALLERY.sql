-- DAPUR HYRA: product variants, variant pricing/stock and per-variant gallery
-- Run once in Supabase SQL Editor. Existing products and product photos are preserved.
create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null,
  size text not null,
  price numeric(14,2) not null default 0 check (price >= 0),
  stock integer not null default 0 check (stock >= 0),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists product_variants_product_idx on public.product_variants(product_id,sort_order);
create table if not exists public.product_variant_images (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.product_variants(id) on delete cascade,
  image_url text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists product_variant_images_variant_idx on public.product_variant_images(variant_id,sort_order);

alter table public.product_variants enable row level security;
alter table public.product_variant_images enable row level security;
drop policy if exists "Public can read active product variants" on public.product_variants;
create policy "Public can read active product variants" on public.product_variants for select to anon,authenticated using (is_active=true);
drop policy if exists "Admins manage product variants" on public.product_variants;
create policy "Admins manage product variants" on public.product_variants for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "Public can read variant images" on public.product_variant_images;
create policy "Public can read variant images" on public.product_variant_images for select to anon,authenticated using (
 exists(select 1 from public.product_variants v where v.id=variant_id and v.is_active=true)
);
drop policy if exists "Admins manage variant images" on public.product_variant_images;
create policy "Admins manage variant images" on public.product_variant_images for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Replace checkout RPC so selected variant price and stock are authoritative on the server.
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
  v_variant public.product_variants;
  v_variant_id uuid;
  v_qty integer;
  v_price numeric(14,2);
  v_subtotal numeric(14,2) := 0;
  v_total numeric(14,2);
  v_number text;
begin
  if v_uid is null then raise exception 'Silakan login terlebih dahulu'; end if;
  if coalesce(trim(p_customer_name),'')='' or coalesce(trim(p_customer_phone),'')='' or coalesce(trim(p_delivery_address),'')='' then
    raise exception 'Nama, nomor WhatsApp, dan alamat wajib diisi';
  end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'Keranjang kosong'; end if;
  if coalesce(p_delivery_fee,0)<0 then raise exception 'Biaya pengiriman tidak valid'; end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'quantity')::integer;
    if v_qty<1 then raise exception 'Jumlah produk tidak valid'; end if;
    v_variant_id := nullif(v_item->>'variant_id','')::uuid;
    if v_variant_id is not null then
      select * into v_variant from public.product_variants
       where id=v_variant_id and product_id=(v_item->>'product_id')::uuid and is_active=true for update;
      if not found then raise exception 'Varian produk tidak ditemukan'; end if;
      if v_variant.stock<v_qty then raise exception 'Stok varian tidak cukup: % - %',v_variant.name,v_variant.size; end if;
      v_price:=v_variant.price;
    else
      select * into v_product from public.products
       where id=(v_item->>'product_id')::uuid and is_active=true for update;
      if not found then raise exception 'Produk tidak ditemukan atau tidak aktif'; end if;
      if v_product.stock<v_qty then raise exception 'Stok tidak cukup untuk produk: %',v_product.name; end if;
      v_price:=v_product.price;
    end if;
    v_subtotal:=v_subtotal+(v_price*v_qty);
  end loop;

  v_total:=v_subtotal+coalesce(p_delivery_fee,0);
  v_number:='HYR-'||to_char(now() at time zone 'utc','YYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
  insert into public.orders(order_number,customer_id,customer_name,customer_phone,delivery_address,delivery_method,payment_method,payment_status,status,subtotal,delivery_fee,total)
  values(v_number,v_uid,trim(p_customer_name),trim(p_customer_phone),trim(p_delivery_address),coalesce(nullif(p_delivery_method,''),'regular'),'manual','unpaid','pending',v_subtotal,coalesce(p_delivery_fee,0),v_total)
  returning * into v_order;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_qty:=(v_item->>'quantity')::integer;
    v_variant_id:=nullif(v_item->>'variant_id','')::uuid;
    select * into v_product from public.products where id=(v_item->>'product_id')::uuid;
    if v_variant_id is not null then
      select * into v_variant from public.product_variants where id=v_variant_id for update;
      insert into public.order_items(order_id,product_id,product_name,variant_name,variant_value,quantity,unit_price,line_total)
      values(v_order.id,v_product.id,v_product.name,v_variant.name,v_variant.size,v_qty,v_variant.price,v_variant.price*v_qty);
      update public.product_variants set stock=stock-v_qty,updated_at=now() where id=v_variant.id;
    else
      insert into public.order_items(order_id,product_id,product_name,variant_name,variant_value,quantity,unit_price,line_total)
      values(v_order.id,v_product.id,v_product.name,coalesce(v_item->>'variant',''),coalesce(v_item->>'size',''),v_qty,v_product.price,v_product.price*v_qty);
      update public.products set stock=stock-v_qty,updated_at=now() where id=v_product.id;
    end if;
  end loop;
  insert into public.order_status_history(order_id,status,note,changed_by) values(v_order.id,'pending','Pesanan dibuat oleh pelanggan',v_uid);
  return v_order;
end;
$$;
revoke all on function public.hyra_create_order(text,text,text,text,numeric,jsonb) from public,anon;
grant execute on function public.hyra_create_order(text,text,text,text,numeric,jsonb) to authenticated;
