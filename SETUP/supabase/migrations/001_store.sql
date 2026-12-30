-- DEMO Beauty v1. Initial installation / safe re-run.
-- Execute in Supabase SQL Editor as the project owner. Never put service-role secrets in the frontend.
-- No DROP TABLE / TRUNCATE, no live sample product seeding, no UPDATE of existing settings.
begin;
create table if not exists public.store_admins(
 user_id uuid primary key references auth.users(id) on delete cascade,
 created_at timestamptz not null default now()
);
create or replace function public.is_admin() returns boolean
 language sql stable security definer set search_path = ''
 as $$ select exists(select 1 from public.store_admins a where a.user_id=auth.uid()); $$;

create table if not exists public.products (
 id uuid primary key default gen_random_uuid(),
 name text not null check(char_length(btrim(name)) between 1 and 100),
 slug text not null unique check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug)<=100),
 category text not null check(category in ('Makeup','Skincare','Essentials')),
 description text not null check(char_length(btrim(description)) between 1 and 2500),
 price integer not null check(price between 1 and 1000000),
 compare_price integer check(compare_price>price and compare_price<=1000000),
 stock integer not null default 0 check(stock>=0),
 image text not null default '' check(char_length(image)<=500),
 active boolean not null default false,
 featured boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.store_settings (
 id integer primary key check(id=1),
 shipping_fee integer not null default 250 check(shipping_fee between 0 and 10000),
 free_shipping_at integer not null default 5000 check(free_shipping_at between 0 and 1000000),
 bank_enabled boolean not null default false,
 bank_name text not null default '' check(char_length(bank_name)<=100),
 bank_title text not null default '' check(char_length(bank_title)<=100),
 bank_account text not null default '' check(char_length(bank_account)<=100),
 contact_email text not null default '' check(char_length(contact_email)<=160),
 announcement text not null default 'Beauty delivered across Pakistan · Cash on delivery available' check(char_length(announcement)<=150),
 delivery_policy text not null default 'Ordering is not open yet. Delivery and return terms will be published before launch.' check(char_length(delivery_policy) between 1 and 5000),
 privacy_policy text not null default 'Ordering is not open yet. The store privacy notice and terms will be published before launch.' check(char_length(privacy_policy) between 1 and 5000),
 customer_accounts_enabled boolean not null default false,
 orders_enabled boolean not null default false,
 constraint bank_details_required check(not bank_enabled or (btrim(bank_name)<>'' and btrim(bank_title)<>'' and btrim(bank_account)<>''))
);
insert into public.store_settings(id) values (1) on conflict(id) do nothing;
create table if not exists public.coupons(
 code text primary key check(code ~ '^[A-Z0-9_-]{1,32}$'),
 kind text not null check(kind in ('percent','fixed')),
 amount integer not null check(amount between 1 and 1000000),
 min_total integer not null default 0 check(min_total between 0 and 1000000),
 active boolean not null default true,
 constraint percent_limit check(kind<>'percent' or amount<=100)
);
create table if not exists public.orders(
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null unique,
 tracking_code uuid not null unique default gen_random_uuid(),
 customer_id uuid references auth.users(id) on delete set null,
 customer jsonb not null,
 payment_method text not null check(payment_method in ('cod','bank')),
 payment_reference text not null default '' check(char_length(payment_reference)<=120),
 payment_status text not null default 'unpaid' check(payment_status in ('unpaid','paid','refunded')),
 status text not null default 'pending' check(status in ('pending','confirmed','processing','shipped','delivered','cancelled')),
 lines jsonb not null,
 coupon text,
 subtotal bigint not null check(subtotal>=0),
 discount bigint not null check(discount>=0 and discount<=subtotal),
 shipping integer not null check(shipping>=0),
 total bigint not null check(total=subtotal-discount+shipping),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists orders_customer_idx on public.orders(customer_id,created_at desc);
create index if not exists orders_phone_time_idx on public.orders((customer->>'phone'),created_at desc);
create index if not exists products_active_idx on public.products(active,featured);
create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path='' as $$ begin new.updated_at=clock_timestamp();return new;end; $$;
drop trigger if exists products_touch on public.products;
create trigger products_touch before update on public.products for each row execute function public.touch_updated_at();
drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders for each row execute function public.touch_updated_at();

alter table public.store_admins enable row level security;
alter table public.products enable row level security;
alter table public.store_settings enable row level security;
alter table public.coupons enable row level security;
alter table public.orders enable row level security;
revoke all on public.store_admins, public.products, public.store_settings, public.coupons, public.orders from anon, authenticated;
grant select on public.products,public.store_settings to anon,authenticated;
grant insert,update on public.products to authenticated;
grant update on public.store_settings to authenticated;
grant select,insert,update on public.coupons to authenticated;
grant select on public.orders to authenticated;
-- No direct order inserts, updates, deletes or direct guest order reads.
drop policy if exists products_visible on public.products;
create policy products_visible on public.products for select to anon,authenticated using(active or public.is_admin());
drop policy if exists products_admin_insert on public.products;
create policy products_admin_insert on public.products for insert to authenticated with check(public.is_admin());
drop policy if exists products_admin_update on public.products;
create policy products_admin_update on public.products for update to authenticated using(public.is_admin()) with check(public.is_admin());
drop policy if exists settings_visible on public.store_settings;
create policy settings_visible on public.store_settings for select to anon,authenticated using(true);
drop policy if exists settings_admin_update on public.store_settings;
create policy settings_admin_update on public.store_settings for update to authenticated using(public.is_admin()) with check(public.is_admin());
drop policy if exists coupons_admin on public.coupons;
create policy coupons_admin on public.coupons for all to authenticated using(public.is_admin()) with check(public.is_admin());
drop policy if exists orders_read_owner_or_admin on public.orders;
create policy orders_read_owner_or_admin on public.orders for select to authenticated using(customer_id=auth.uid() or public.is_admin());

-- Private business logic: all prices, stock, coupons, and shipping are read from the DB.
create or replace function public.calculate_order(p_items jsonb,p_coupon text default '') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 item jsonb; p public.products%rowtype; s public.store_settings%rowtype; c public.coupons%rowtype;
 product_id uuid; qty integer; seen uuid[]:='{}'; lines jsonb:='[]'; subtotal bigint:=0; discount bigint:=0; shipping integer; coupon_code text:=upper(btrim(coalesce(p_coupon,'')));
begin
 if p_items is null or jsonb_typeof(p_items)<>'array' then raise exception 'Invalid cart.'; end if;
 if jsonb_array_length(p_items) not between 1 and 30 then raise exception 'Cart must contain 1 to 30 product types.'; end if;
 if length(coupon_code)>32 then raise exception 'Invalid coupon.'; end if;
 select * into strict s from public.store_settings where id=1;
 for item in select value from jsonb_array_elements(p_items) loop
   begin
     if jsonb_typeof(item)<>'object' or not (item ? 'id') or not (item ? 'qty') or jsonb_typeof(item->'qty')<>'number' or (item->>'qty') !~ '^[0-9]{1,2}$' then raise exception 'Invalid quantity.'; end if;
     product_id:=(item->>'id')::uuid; qty:=(item->>'qty')::integer;
   exception when others then raise exception 'Invalid product or quantity.'; end;
   if product_id is null or qty is null or qty not between 1 and 20 or product_id=any(seen) then raise exception 'Invalid quantity or duplicate product.';end if;
   seen:=array_append(seen,product_id);
   select * into p from public.products where id=product_id and active;
   if not found or p.stock<qty then raise exception 'A product is unavailable in that quantity. Refresh your bag.';end if;
   subtotal:=subtotal+(p.price::bigint*qty);
   lines:=lines||jsonb_build_array(jsonb_build_object('product_id',p.id,'name',p.name,'qty',qty,'unit_price',p.price,'image',p.image,'line_total',p.price::bigint*qty));
 end loop;
 if coupon_code<>'' then
   select * into c from public.coupons where public.coupons.code=coupon_code and active and subtotal>=min_total;
   if not found then raise exception 'This coupon is not valid for your order.';end if;
   discount:=least(subtotal, case when c.kind='percent' then subtotal*c.amount/100 else c.amount::bigint end);
 end if;
 shipping:=case when s.free_shipping_at>0 and subtotal-discount>=s.free_shipping_at then 0 else s.shipping_fee end;
 return jsonb_build_object('lines',lines,'subtotal',subtotal,'discount',discount,'shipping',shipping,'total',subtotal-discount+shipping,'coupon',nullif(coupon_code,''));
end;$$;

create or replace function public.quote_order(p_items jsonb,p_coupon text default '') returns jsonb
language sql security definer set search_path='' as $$ select public.calculate_order(p_items,p_coupon); $$;

create or replace function public.order_receipt(o public.orders) returns jsonb
 language sql stable set search_path='' as $$
 select jsonb_build_object('id',o.id,'tracking_code',o.tracking_code,'created_at',o.created_at,'status',o.status,'payment_method',o.payment_method,'payment_status',o.payment_status,'lines',o.lines,'coupon',o.coupon,'subtotal',o.subtotal,'discount',o.discount,'shipping',o.shipping,'total',o.total);
 $$;

create or replace function public.place_order(p_items jsonb,p_coupon text,p_customer jsonb,p_payment text,p_reference text,p_expected bigint,p_request uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare q jsonb; s public.store_settings%rowtype; o public.orders%rowtype; l jsonb; clean jsonb; normalized_phone text; cust_name text; city text; address text; email text;
begin
 if p_request is null then raise exception 'Missing checkout request.';end if;
 -- A client-generated random UUID is an idempotency secret. Retrying the same request will not double-deduct inventory.
 perform pg_advisory_xact_lock(hashtextextended(p_request::text, 0));
 select * into o from public.orders where request_id=p_request;
 if found then
   if o.customer_id is distinct from auth.uid() then raise exception 'Checkout request is not available.';end if;
   return public.order_receipt(o);
 end if;
 if p_customer is null or jsonb_typeof(p_customer)<>'object' then raise exception 'Invalid customer details.';end if;
 cust_name:=btrim(coalesce(p_customer->>'name',''));city:=btrim(coalesce(p_customer->>'city',''));address:=btrim(coalesce(p_customer->>'address',''));email:=btrim(coalesce(p_customer->>'email',''));normalized_phone:=btrim(coalesce(p_customer->>'phone',''));
 if length(cust_name) not between 2 and 100 or length(city) not between 2 and 80 or length(address) not between 8 and 500 or length(email)>160 or normalized_phone !~ '^[+0-9 -]{10,16}$' then raise exception 'Complete your delivery details.';end if;
 if email<>'' and email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Invalid email.';end if;
 normalized_phone:=regexp_replace(normalized_phone,'[^0-9]','','g');
 if length(normalized_phone) not between 10 and 13 then raise exception 'Invalid phone number.';end if;
 if normalized_phone like '0092%' then normalized_phone:='0'||substr(normalized_phone,5);elsif normalized_phone like '92%' and length(normalized_phone)=12 then normalized_phone:='0'||substr(normalized_phone,3);end if;
 clean:=jsonb_build_object('name',cust_name,'phone',normalized_phone,'email',email,'city',city,'address',address);
 -- serialize order creation via settings row; prevents concurrent order races and coupon/shipping changes
 select * into strict s from public.store_settings where id=1 for update;
 if not s.orders_enabled then raise exception 'Ordering is not open.';end if;
 if p_payment is null or p_payment not in ('cod','bank') or (p_payment='bank' and not s.bank_enabled) then raise exception 'Choose an available payment method.';end if;
 if length(coalesce(p_reference,''))>120 then raise exception 'Reference too long.';end if;
 -- Basic abuse guard; add a server-side CAPTCHA/rate limiter before public paid campaigns.
 if (select count(*) from public.orders where customer->>'phone'=normalized_phone and created_at>now()-interval '1 hour')>=5 then raise exception 'Too many recent orders for this phone. Contact the store.';end if;
 -- Validate before locking; then lock selected product rows in stable order and re-read actual data.
 q:=public.calculate_order(p_items,p_coupon);
 perform 1 from public.products where id in (select (value->>'product_id')::uuid from jsonb_array_elements(q->'lines')) order by id for update;
 if coalesce(q->>'coupon','')<>'' then perform 1 from public.coupons where code=q->>'coupon' for share;end if;
 q:=public.calculate_order(p_items,p_coupon);
 if p_expected is null or (q->>'total')::bigint<>p_expected then raise exception 'Prices or shipping changed. Reopen checkout and review the new total.';end if;
 for l in select value from jsonb_array_elements(q->'lines') loop
   update public.products set stock=stock-(l->>'qty')::integer where id=(l->>'product_id')::uuid and stock>=(l->>'qty')::integer;
   if not found then raise exception 'Stock changed. Refresh your bag.';end if;
 end loop;
 insert into public.orders(request_id,customer_id,customer,payment_method,payment_reference,lines,coupon,subtotal,discount,shipping,total)
 values(p_request,auth.uid(),clean,p_payment,coalesce(p_reference,''),q->'lines',q->>'coupon',(q->>'subtotal')::bigint,(q->>'discount')::bigint,(q->>'shipping')::integer,(q->>'total')::bigint) returning * into o;
 return public.order_receipt(o);
end;$$;

create or replace function public.track_order(p_code text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.orders%rowtype; code uuid;
begin
 begin code:=btrim(p_code)::uuid; exception when others then raise exception 'Order not found. Check your private code.';end;
 select * into o from public.orders where tracking_code=code;
 if not found then raise exception 'Order not found. Check your private code.';end if;
 -- Public lookup reveals no address, phone, email or customer account identifiers.
 return public.order_receipt(o);
end;$$;

create or replace function public.admin_update_order(p_id uuid,p_status text,p_payment text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.orders%rowtype;l jsonb;
begin
 if not public.is_admin() then raise exception 'Admin access required.';end if;
 if p_status is null or p_status not in ('pending','confirmed','processing','shipped','delivered','cancelled') or p_payment is null or p_payment not in ('unpaid','paid','refunded') then raise exception 'Invalid status.';end if;
 select * into o from public.orders where id=p_id for update;
 if not found then raise exception 'Order not found.';end if;
 if o.status in ('cancelled','delivered') and p_status<>o.status then raise exception 'Final orders cannot be reopened.';end if;
 if p_status='cancelled' and o.status<>'cancelled' then
   perform 1 from public.products where id in (select (value->>'product_id')::uuid from jsonb_array_elements(o.lines)) order by id for update;
   for l in select value from jsonb_array_elements(o.lines) loop
     update public.products set stock=stock+(l->>'qty')::integer where id=(l->>'product_id')::uuid;
   end loop;
 end if;
 update public.orders set status=p_status,payment_status=p_payment where id=p_id returning * into o;
 return public.order_receipt(o);
end;$$;

-- Explicit privileges; do not leave SECURITY DEFINER functions callable by default.
revoke all on function public.is_admin() from public,anon,authenticated;
revoke all on function public.calculate_order(jsonb,text) from public,anon,authenticated;
revoke all on function public.order_receipt(public.orders) from public,anon,authenticated;
revoke all on function public.touch_updated_at() from public,anon,authenticated;
revoke all on function public.quote_order(jsonb,text) from public,anon,authenticated;
revoke all on function public.place_order(jsonb,text,jsonb,text,text,bigint,uuid) from public,anon,authenticated;
revoke all on function public.track_order(text) from public,anon,authenticated;
revoke all on function public.admin_update_order(uuid,text,text) from public,anon,authenticated;
grant execute on function public.is_admin(),public.quote_order(jsonb,text),public.place_order(jsonb,text,jsonb,text,text,bigint,uuid),public.track_order(text) to anon,authenticated;
grant execute on function public.admin_update_order(uuid,text,text) to authenticated;

-- Supabase public product photos: everyone may read, only authorized admins may write.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('product-images','product-images',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;
drop policy if exists demo_product_images_insert on storage.objects;
create policy demo_product_images_insert on storage.objects for insert to authenticated with check(bucket_id='product-images' and public.is_admin());
drop policy if exists demo_product_images_admin_select on storage.objects;
create policy demo_product_images_admin_select on storage.objects for select to authenticated using(bucket_id='product-images' and public.is_admin());
commit;
