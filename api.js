"use strict";
(() => {
const config=window.STORE_CONFIG||{}, demo=config.mode!=="live", fileMode=location.protocol==="file:";
const base=String(config.supabaseUrl||"").replace(/\/$/,""), key=String(config.supabasePublishableKey||"");
const validConfig=!fileMode && /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(base) && !!key && !key.startsWith("sb_secret_") && !(()=>{try{return JSON.parse(atob(key.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))).role==="service_role"}catch{return false}})();
const clone=x=>JSON.parse(JSON.stringify(x));
let demoStorageUsable=true; const memory=new Map();
if(demo){try{localStorage.setItem("demo-beauty:storage-check","1");if(typeof localStorage.removeItem==="function")localStorage.removeItem("demo-beauty:storage-check");}catch{demoStorageUsable=false;}}
const read=(k,fallback)=>{try{let v=demo&&!demoStorageUsable?memory.get(k):localStorage.getItem("demo-beauty:"+k);return v?JSON.parse(v):clone(fallback)}catch{return clone(fallback)}};
const write=(k,v)=>{const value=JSON.stringify(v);if(demo&&!demoStorageUsable){memory.set(k,value);return}localStorage.setItem("demo-beauty:"+k,value)};
const sample=()=>read("sample",window.DEMO_DATA);
const saveSample=x=>write("sample",x);
const money=n=>"Rs. "+Number(n||0).toLocaleString("en-PK");
const uid=()=>{if(typeof crypto.randomUUID==="function")return crypto.randomUUID();const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=bytes[6]&15|64;bytes[8]=bytes[8]&63|128;const hex=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");return hex.slice(0,8)+"-"+hex.slice(8,12)+"-"+hex.slice(12,16)+"-"+hex.slice(16,20)+"-"+hex.slice(20)};
let session=read("session",null);
function authStore(v){session=v;write("session",v)}
function requireConfig(){if(fileMode&&!demo)throw Error("Live mode requires HTTPS hosting. Set mode to demo to preview locally.");if(!validConfig)throw Error("Live configuration is incomplete. Set the project URL and public/anon key in config.js. Never use a secret or service-role key.")}
async function request(path,opts={},auth=true){
 requireConfig();if(auth)await refresh();
 const headers={apikey:key,...(auth&&session?.access_token?{Authorization:"Bearer "+session.access_token}:{}),...(opts.body&&!(opts.body instanceof Blob)?{"Content-Type":"application/json"}:{}),...opts.headers};
 const response=await fetch(base+path,{...opts,headers});
 const body=await response.text();let data;try{data=body?JSON.parse(body):null}catch{data=body}
 if(!response.ok)throw Error(data?.message||data?.msg||data?.error_description||data?.error||"Request failed ("+response.status+"). Please try again.");
 return data;
}
async function refresh(){if(!session?.refresh_token)return;if(session.expires_at>Date.now()/1000+60)return;try{let next=await request("/auth/v1/token?grant_type=refresh_token",{method:"POST",body:JSON.stringify({refresh_token:session.refresh_token})},false);authStore({...next,expires_at:Math.floor(Date.now()/1000)+Number(next.expires_in||3600)})}catch(e){authStore(null)}}
function captureAuth(){if(demo)return;const q=new URLSearchParams(location.hash.slice(1));if(q.has("access_token")&&q.has("refresh_token")){authStore({access_token:q.get("access_token"),refresh_token:q.get("refresh_token"),expires_at:Math.floor(Date.now()/1000)+Number(q.get("expires_in")||3600)});history.replaceState(null,"",location.pathname+location.search);}}
captureAuth();
const rest=(table,query="",opts={})=>request("/rest/v1/"+table+query,opts);
async function allRows(table,query){const rows=[];const batch=500;for(let offset=0;;offset+=batch){const page=await rest(table,query+"&limit="+batch+"&offset="+offset);rows.push(...page);if(page.length<batch)return rows;}}
const rpc=(name,data={})=>request("/rest/v1/rpc/"+name,{method:"POST",body:JSON.stringify(data)});
const json=(method,body,prefer="return=representation")=>({method,body:JSON.stringify(body),headers:{Prefer:prefer}});
function sampleQuote(state,items,coupon){
 if(!Array.isArray(items)||!items.length||items.length>30)throw Error("Add between 1 and 30 product types.");
 const seen=new Set();let subtotal=0;
 const lines=items.map(({id,qty})=>{const p=state.products.find(x=>x.id===id&&x.active);if(!p||!Number.isInteger(qty)||qty<1||qty>20||qty>p.stock||seen.has(id))throw Error("Product stock or quantity changed. Update your bag.");seen.add(id);subtotal+=p.price*qty;return {product_id:id,name:p.name,qty,unit_price:p.price,image:p.image,line_total:p.price*qty}});
 const c=String(coupon||"").trim().toUpperCase(), co=state.coupons.find(x=>x.code===c&&x.active&&subtotal>=x.min_total);if(c&&!co)throw Error("This coupon is not valid for your order.");
 const discount=co?Math.min(subtotal,co.kind==="percent"?Math.floor(subtotal*co.amount/100):co.amount):0;
 const shipping=state.settings.free_shipping_at>0&&subtotal-discount>=state.settings.free_shipping_at?0:state.settings.shipping_fee;
 return {lines,subtotal,discount,shipping,total:subtotal-discount+shipping,coupon:c||null};
}
const api={
 demo,validConfig,fileMode,demoStorageUsable,money,uid,read,write,
 async products(all=false){if(demo)return sample().products.filter(x=>all||x.active);return allRows("products","?select=*&order=featured.desc,created_at.desc,id.asc"+(all?"":"&active=eq.true"))},
 async settings(){if(demo)return sample().settings;let rows=await rest("store_settings","?id=eq.1&select=*");if(!rows.length)throw Error("Store settings not found. Run the database migration.");return rows[0]},
 async quote(items,coupon){return demo?sampleQuote(sample(),items,coupon):rpc("quote_order",{p_items:items,p_coupon:coupon||""})},
 async order(input){if(!demo)return rpc("place_order",{p_items:input.items,p_coupon:input.coupon||"",p_customer:input.customer,p_payment:input.payment,p_reference:input.reference||"",p_expected:input.expected,p_request:input.request});
   const s=sample();const existing=s.orders.find(o=>o.request_id===input.request);if(existing)return receipt(existing);
   const q=sampleQuote(s,input.items,input.coupon);if(q.total!==input.expected)throw Error("Your total changed. Review the cart and try again.");
   if(input.payment==="bank"&&!s.settings.bank_enabled)throw Error("Bank transfer is disabled.");
   const order={id:uid(),request_id:input.request,tracking_code:uid(),created_at:new Date().toISOString(),customer_id:session?.user?.id||null,customer:input.customer,payment_method:input.payment,payment_reference:input.reference||"",payment_status:"unpaid",status:"pending",...q};
   for(const line of q.lines)s.products.find(p=>p.id===line.product_id).stock-=line.qty;s.orders.unshift(order);saveSample(s);return receipt(order);
 },
 async track(code){if(demo){let o=sample().orders.find(o=>o.tracking_code.toLowerCase()===String(code).trim().toLowerCase());if(!o)throw Error("Order not found. Check your private code.");return receipt(o)}return rpc("track_order",{p_code:String(code).trim()})},
 async signIn(email,password){if(demo){authStore({user:{id:"demo-customer",email},demo:true});return session.user;}const data=await request("/auth/v1/token?grant_type=password",{method:"POST",body:JSON.stringify({email,password})},false);authStore({...data,expires_at:Math.floor(Date.now()/1000)+Number(data.expires_in||3600)});return data.user;},
 async signUp(email,password){if(demo)return {user:await api.signIn(email,password),confirm:false};const redirect=location.origin+location.pathname;const data=await request("/auth/v1/signup?redirect_to="+encodeURIComponent(redirect),{method:"POST",body:JSON.stringify({email,password})},false);if(data.access_token)authStore({...data,expires_at:Math.floor(Date.now()/1000)+Number(data.expires_in||3600)});return {user:data.user||data,confirm:!data.access_token}},
 async signOut(){if(!demo&&session?.access_token)try{await request("/auth/v1/logout",{method:"POST"})}catch{}authStore(null)},
 async recover(email){if(demo)throw Error("Password recovery requires the live service.");return request("/auth/v1/recover?redirect_to="+encodeURIComponent(location.origin+location.pathname+"?reset=1"),{method:"POST",body:JSON.stringify({email})},false)},
 async setPassword(password){if(demo)throw Error("Password recovery requires the live service.");return request("/auth/v1/user",{method:"PUT",body:JSON.stringify({password})})},
 async user(){if(demo)return session?.demo?session.user:null;await refresh();if(!session?.access_token)return null;return request("/auth/v1/user").catch(()=>null)},
 async isAdmin(){if(demo)return true;let user=await api.user();return user?!!(await rpc("is_admin")):false},
 async orders(all=false){if(demo){const user=await api.user();return sample().orders.filter(o=>all||user&&o.customer_id===user.id)}return allRows("orders","?select=*&order=created_at.desc,id.asc"+(all?"":"&customer_id=eq."+encodeURIComponent((await api.user())?.id||"00000000-0000-0000-0000-000000000000")))},
 async saveProduct(product){if(demo){const s=sample();let i=s.products.findIndex(p=>p.id===product.id);if(i>=0)s.products[i]={...s.products[i],...product};else s.products.unshift({...product,id:uid()});saveSample(s);return}const {id,updated_at,...data}=product;if(id){const rows=await rest("products","?id=eq."+encodeURIComponent(id)+(updated_at?"&updated_at=eq."+encodeURIComponent(updated_at):""),json("PATCH",data));if(!rows.length)throw Error("Product changed since opening this form. Close it, refresh data and retry.");return rows;}return rest("products","",json("POST",data))},
 async saveSettings(data){if(demo){const s=sample();s.settings={...s.settings,...data};saveSample(s);return}return rest("store_settings","?id=eq.1",json("PATCH",data))},
 async coupons(){return demo?sample().coupons:allRows("coupons","?select=*&order=code")},
 async saveCoupon(data){if(demo){const s=sample();let i=s.coupons.findIndex(c=>c.code===data.code);if(i<0)s.coupons.push(data);else s.coupons[i]=data;saveSample(s);return}return rest("coupons","?on_conflict=code",json("POST",data,"resolution=merge-duplicates,return=representation"))},
 async updateOrder(id,status,payment){if(demo){const s=sample();let o=s.orders.find(x=>x.id===id);if(!o)throw Error("Order not found.");if(["cancelled","delivered"].includes(o.status)&&status!==o.status)throw Error("Final orders cannot be reopened.");if(status==="cancelled"&&o.status!=="cancelled"){if(o.status==="delivered")throw Error("Delivered orders cannot be cancelled.");for(const l of o.lines){let p=s.products.find(x=>x.id===l.product_id);if(p)p.stock+=l.qty}}o.status=status;o.payment_status=payment;saveSample(s);return}return rpc("admin_update_order",{p_id:id,p_status:status,p_payment:payment})},
 async uploadImage(file){if(demo)throw Error("Image upload requires live storage. You can use a sample image or an HTTPS image URL in preview.");if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024)throw Error("Choose JPG, PNG or WebP, maximum 5 MB.");const ext={"image/jpeg":"jpg","image/png":"png","image/webp":"webp"}[file.type];const filename=uid()+"."+ext;await request("/storage/v1/object/product-images/"+filename,{method:"POST",body:file,headers:{"Content-Type":file.type,"x-upsert":"false"}});return base+"/storage/v1/object/public/product-images/"+filename},
};
function receipt(o){return {id:o.id,tracking_code:o.tracking_code,created_at:o.created_at,status:o.status,payment_method:o.payment_method,payment_status:o.payment_status,subtotal:o.subtotal,discount:o.discount,shipping:o.shipping,total:o.total,lines:o.lines,coupon:o.coupon}}
window.StoreAPI=api;
window.UI={
 escape:s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c])),
 image:(src,alt="Product image")=>{const safe=window.UI.escape;if(/^atlas:[0-5]$/.test(src||""))return '<div class="atlas atlas-'+src.slice(-1)+'" role="img" aria-label="'+safe(alt)+'"></div>';if(/^https:\/\/[^\s"'<>]+$/i.test(src||"")||/^assets\/[\w.-]+$/.test(src||""))return '<img loading="lazy" src="'+safe(src)+'" alt="'+safe(alt)+'">';return '<div class="image-placeholder">No image</div>'},
 date:s=>new Date(s).toLocaleString("en-PK",{dateStyle:"medium",timeStyle:"short"}),
 status:s=>String(s||"").replaceAll("_"," ").replace(/^./,x=>x.toUpperCase()),
};
})();
