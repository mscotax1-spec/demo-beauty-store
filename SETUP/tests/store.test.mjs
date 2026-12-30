import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { webcrypto } from "node:crypto";
const readFile=f=>fs.readFileSync(new URL("../../"+f,import.meta.url),"utf8");
function harness(config=null,fetchImpl=()=>{throw Error("Unexpected network call")}){
 const memory=new Map(),window={};
 const context=vm.createContext({window,crypto:webcrypto,localStorage:{getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v)},location:{hash:"",origin:"http://localhost:4173",pathname:"/index.html",search:""},history:{replaceState(){}},URLSearchParams,fetch:fetchImpl,Blob,atob,console});
 vm.runInContext(readFile("config.js"),context);
 if(config)window.STORE_CONFIG=config;
 vm.runInContext(readFile("data.js"),context);vm.runInContext(readFile("api.js"),context);
 return {api:window.StoreAPI,ui:window.UI,memory};
}
const customer={name:"Test Customer",phone:"03000000000",city:"Islamabad",address:"Example address only",email:"test@example.invalid"};
test("catalogue, pricing, coupon, bank and COD preview",async()=>{
 const {api}=harness(),products=await api.products();
 assert.equal(products.length,6);
 const items=[{id:products[0].id,qty:2}];
 const quote=await api.quote(items,"WELCOME10");
 assert.equal(quote.subtotal,2900);assert.equal(quote.discount,290);assert.equal(quote.shipping,250);assert.equal(quote.total,2860);
 await assert.rejects(api.quote(items,"FAKECOUPON"),/not valid/);
 await assert.rejects(api.quote([{id:products[0].id,qty:99}],""),/stock or quantity/);
 await assert.rejects(api.quote([items[0],items[0]],""),/stock or quantity/);
 await assert.rejects(api.order({items,coupon:"WELCOME10",customer,payment:"cod",expected:1,request:api.uid()}),/total changed/);
 const request=api.uid();
 const o=await api.order({items,coupon:"WELCOME10",customer,payment:"bank",expected:quote.total,request});
 assert.equal(o.status,"pending");assert.equal(o.payment_status,"unpaid");assert.equal(o.total,2860);
 assert.equal((await api.products())[0].stock,16);
 assert.equal((await api.order({items,coupon:"WELCOME10",customer,payment:"bank",expected:quote.total,request})).id,o.id);
 assert.equal((await api.products())[0].stock,16);
 assert.equal((await api.track(o.tracking_code)).id,o.id);
 assert.equal((await api.track(o.tracking_code)).customer,undefined);
 await assert.rejects(api.track("bad-code"),/not found/);
 await api.updateOrder(o.id,"cancelled","unpaid");assert.equal((await api.products())[0].stock,18);
 await api.updateOrder(o.id,"cancelled","unpaid");assert.equal((await api.products())[0].stock,18);
 await assert.rejects(api.updateOrder(o.id,"confirmed","unpaid"),/cannot be reopened/);
});
test("shipping threshold, product update, account history and settings persist",async()=>{
 const {api}=harness();let p=(await api.products())[0];
 await api.saveProduct({...p,name:"Updated Product",price:1500});
 assert.equal((await api.products())[0].name,"Updated Product");
 let items=[{id:p.id,qty:4}],q=await api.quote(items,"");
 assert.equal(q.shipping,0);assert.equal(q.total,6000);
 await api.signUp("fictional@example.invalid","password-test");assert.equal((await api.user()).email,"fictional@example.invalid");
 const o=await api.order({items,coupon:"",customer,payment:"cod",expected:q.total,request:api.uid()});
 assert.equal((await api.orders()).length,1);await api.signOut();assert.equal((await api.orders()).length,0);assert.equal((await api.orders(true)).length,1);
 await api.saveSettings({bank_enabled:false});assert.equal((await api.settings()).bank_enabled,false);
 let small=[{id:p.id,qty:1}];q=await api.quote(small,"");
 await assert.rejects(api.order({items:small,coupon:"",customer,payment:"bank",expected:q.total,request:api.uid()}),/disabled/);
 await api.saveCoupon({code:"FIXED",kind:"fixed",amount:250,min_total:1000,active:true});
 q=await api.quote(small,"FIXED");assert.equal(q.discount,250);assert.equal(q.total,1500);
});
test("unconfigured live mode fails closed; no fake ordering",async()=>{
 const {api}=harness({mode:"live",supabaseUrl:"",supabasePublishableKey:""});
 assert.equal(api.demo,false);assert.equal(api.validConfig,false);
 await assert.rejects(api.products(),/configuration is incomplete/);
});
test("live REST client uses public key, honors pagination and RPC server totals",async()=>{
 const calls=[];
 const {api}=harness({mode:"live",supabaseUrl:"https://example.supabase.co",supabasePublishableKey:"sb_publishable_example"},async(url,opts)=>{
  calls.push({url,opts});
  if(url.endsWith("/rpc/quote_order"))return {ok:true,text:async()=>JSON.stringify({total:1234})};
  return {ok:true,text:async()=>JSON.stringify([])};
 });
 assert.equal(api.validConfig,true);assert.equal((await api.products()).length,0);
 assert.match(calls[0].url,/limit=500&offset=0/);
 assert.equal(calls[0].opts.headers.apikey,"sb_publishable_example");
 assert.equal(calls[0].opts.headers.Authorization,undefined);
 assert.equal((await api.quote([{id:"sample",qty:1}],"")).total,1234);
 assert.equal(JSON.parse(calls[1].opts.body).p_items[0].qty,1);
});
test("HTML escaping and image validation",()=>{
 const {ui}=harness();
 assert.equal(ui.escape('<img "test" &>'),'&lt;img &quot;test&quot; &amp;&gt;');
 assert.match(ui.image('atlas:0','A&B'),/A&amp;B/);
 assert.match(ui.image('javascript:alert(1)'),/No image/);
});
test("direct-file preview continues to work without server",async()=>{
 const window={},memory=new Map();
 const context=vm.createContext({window,crypto:{getRandomValues:a=>webcrypto.getRandomValues(a)},localStorage:{getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},location:{protocol:"file:",hash:"",origin:"null",pathname:"/demo/index.html",search:""},history:{replaceState(){}},URLSearchParams,fetch:()=>{throw Error("File preview must not make requests")},Blob,atob,console});
 for(const f of ["config.js","data.js","api.js"])vm.runInContext(readFile(f),context);
 const api=window.StoreAPI;assert.equal(api.demo,true);assert.equal(api.fileMode,true);assert.equal(api.demoStorageUsable,true);
 let products=await api.products(),items=[{id:products[0].id,qty:1}],quote=await api.quote(items,"");
 const order=await api.order({items,coupon:"",customer,payment:"cod",expected:quote.total,request:api.uid()});
 assert.match(order.id,/^[a-f0-9-]{36}$/);
 assert.equal((await api.orders(true)).length,1);
 assert.equal((await api.products())[0].stock,17);
 // New page instance with the same file storage (admin route).
 vm.runInContext(readFile("api.js"),context);
 assert.equal((await window.StoreAPI.orders(true))[0].id,order.id);
});
test("same-file admin routing switches interface and reloads only at admin boundary",()=>{
 function route(hash){
  const events={},window={addEventListener:(name,fn)=>events[name]=fn},location={hash,reload(){this.reloads=(this.reloads||0)+1}},body={classList:{add(c){body.className=c;}},replaceChildren(v){body.content=v;}},document={body,title:"store",getElementById:id=>({content:{cloneNode:()=> "admin content"}})};
  vm.runInContext(readFile("routes.js"),vm.createContext({window,location,document}));return {window,location,document,events};
 }
 const store=route("#shop");
 assert.equal(store.window.DEMO_ADMIN_ROUTE,false);
 store.location.hash="#track";store.events.hashchange();assert.equal(store.location.reloads,undefined);
 store.location.hash="#admin";store.events.hashchange();assert.equal(store.location.reloads,1);
 const admin=route("#admin");assert.equal(admin.window.DEMO_ADMIN_ROUTE,true);assert.equal(admin.document.body.content,"admin content");assert.equal(admin.document.body.className,"admin");
 admin.location.hash="#home";admin.events.hashchange();assert.equal(admin.location.reloads,1);
});
