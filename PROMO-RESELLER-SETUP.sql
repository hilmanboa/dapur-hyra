-- DAPUR HYRA: KODE PROMO RESELLER (diskon Rp5.000 per unit produk)
-- Jalankan SEKALI di Supabase SQL Editor. Tidak menghapus data pesanan/produk.

create table if not exists public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  reseller_name text not null,
  discount_per_unit numeric(14,2) not null default 5000 check (discount_per_unit >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.promo_codes enable row level security;
drop policy if exists "HYRA public read active promo codes" on public.promo_codes;
create policy "HYRA public read active promo codes" on public.promo_codes
for select to anon, authenticated using (is_active = true);
drop policy if exists "HYRA admins manage promo codes" on public.promo_codes;
create policy "HYRA admins manage promo codes" on public.promo_codes
for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select on public.promo_codes to anon, authenticated;
grant insert, update, delete on public.promo_codes to authenticated;

alter table public.orders add column if not exists promo_code text;
alter table public.orders add column if not exists promo_reseller text;
alter table public.orders add column if not exists discount_amount numeric(14,2) not null default 0;

-- Keep the existing 6-argument RPC intact for compatibility. New checkout calls this 7-argument version.
create or replace function public.hyra_create_order(
  p_customer_name text,
  p_customer_phone text,
  p_delivery_address text,
  p_delivery_method text,
  p_delivery_fee numeric,
  p_items jsonb,
  p_promo_code text default null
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
  v_unit_discount numeric(14,2) := 0;
  v_subtotal numeric(14,2) := 0;
  v_discount numeric(14,2) := 0;
  v_total numeric(14,2);
  v_number text;
  v_code text := upper(trim(coalesce(p_promo_code,'')));
  v_reseller text := null;
begin
  if v_uid is null then raise exception 'Silakan login terlebih dahulu'; end if;
  if coalesce(trim(p_customer_name),'')='' or coalesce(trim(p_customer_phone),'')='' or coalesce(trim(p_delivery_address),'')='' then raise exception 'Nama, nomor WhatsApp, dan alamat wajib diisi'; end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'Keranjang kosong'; end if;
  if coalesce(p_delivery_fee,0)<0 then raise exception 'Biaya pengiriman tidak valid'; end if;
  if v_code <> '' then
    select reseller_name, discount_per_unit into v_reseller, v_unit_discount
    from public.promo_codes where upper(code)=v_code and is_active=true;
    if not found then raise exception 'Kode promo tidak valid atau sudah tidak aktif'; end if;
  end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'quantity')::integer;
    if v_qty<1 then raise exception 'Jumlah produk tidak valid'; end if;
    v_variant_id := nullif(v_item->>'variant_id','')::uuid;
    if v_variant_id is not null then
      select * into v_variant from public.product_variants where id=v_variant_id and product_id=(v_item->>'product_id')::uuid and is_active=true for update;
      if not found then raise exception 'Varian produk tidak ditemukan'; end if;
      if v_variant.stock<v_qty then raise exception 'Stok varian tidak cukup: % - %',v_variant.name,v_variant.size; end if;
      v_price:=v_variant.price;
    else
      select * into v_product from public.products where id=(v_item->>'product_id')::uuid and is_active=true for update;
      if not found then raise exception 'Produk tidak ditemukan atau tidak aktif'; end if;
      if v_product.stock<v_qty then raise exception 'Stok tidak cukup untuk produk: %',v_product.name; end if;
      v_price:=v_product.price;
    end if;
    v_subtotal:=v_subtotal+(v_price*v_qty);
    if v_code<>'' then v_discount:=v_discount+(least(v_price,v_unit_discount)*v_qty); end if;
  end loop;

  v_total:=greatest(0,v_subtotal-v_discount)+coalesce(p_delivery_fee,0);
  v_number:='HYR-'||to_char(now() at time zone 'utc','YYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
  insert into public.orders(order_number,customer_id,customer_name,customer_phone,delivery_address,delivery_method,payment_method,payment_status,status,subtotal,delivery_fee,total,promo_code,promo_reseller,discount_amount)
  values(v_number,v_uid,trim(p_customer_name),trim(p_customer_phone),trim(p_delivery_address),coalesce(nullif(p_delivery_method,''),'regular'),'manual','unpaid','pending',v_subtotal,coalesce(p_delivery_fee,0),v_total,nullif(v_code,''),v_reseller,v_discount)
  returning * into v_order;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_qty:=(v_item->>'quantity')::integer;
    v_variant_id:=nullif(v_item->>'variant_id','')::uuid;
    select * into v_product from public.products where id=(v_item->>'product_id')::uuid;
    if v_variant_id is not null then
      select * into v_variant from public.product_variants where id=v_variant_id for update;
      v_price:=greatest(0,v_variant.price-case when v_code<>'' then v_unit_discount else 0 end);
      insert into public.order_items(order_id,product_id,product_name,variant_name,variant_value,quantity,unit_price,line_total)
      values(v_order.id,v_product.id,v_product.name,v_variant.name,v_variant.size,v_qty,v_price,v_price*v_qty);
      update public.product_variants set stock=stock-v_qty where id=v_variant.id;
    else
      v_price:=greatest(0,v_product.price-case when v_code<>'' then v_unit_discount else 0 end);
      insert into public.order_items(order_id,product_id,product_name,variant_name,variant_value,quantity,unit_price,line_total)
      values(v_order.id,v_product.id,v_product.name,coalesce(v_item->>'variant',''),coalesce(v_item->>'size',''),v_qty,v_price,v_price*v_qty);
      update public.products set stock=stock-v_qty,updated_at=now() where id=v_product.id;
    end if;
  end loop;
  insert into public.order_status_history(order_id,status,note,changed_by) values(v_order.id,'pending','Pesanan dibuat oleh pelanggan'||case when v_code<>'' then ' dengan kode promo '||v_code else '' end,v_uid);
  return v_order;
end;
$$;
revoke all on function public.hyra_create_order(text,text,text,text,numeric,jsonb,text) from public, anon;
grant execute on function public.hyra_create_order(text,text,text,text,numeric,jsonb,text) to authenticated;

-- Contoh kode awal (boleh dihapus/diubah dari halaman Admin > Pengaturan).
insert into public.promo_codes(code,reseller_name,discount_per_unit,is_active)
values ('DEWIHYRA','Dewi',5000,true)
on conflict (code) do nothing;
