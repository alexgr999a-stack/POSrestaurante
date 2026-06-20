/**
 * ═══════════════════════════════════════════════════════
 * SISTEMA POS — v6  (VERSIÓN FINAL)
 * ───────────────────────────────────────────────────────
 * ✅ PWA instalable (manifest + Service Worker)
 * ✅ Sincronización Realtime con Supabase (multi-dispositivo)
 * ✅ Vista de Cocina en tiempo real (pantalla separada)
 * ✅ Impresión de comanda y recibo (Web Print API)
 * ✅ Múltiples roles: Cajero / Cocinero / Admin
 * ✅ Respaldo automático semanal (JSON descargable)
 * ✅ Imágenes en Supabase Storage (no se pierden al limpiar el browser)
 * ✅ Estadísticas avanzadas (hora pico, mesa top, tendencia)
 * ✅ Búsqueda en historial de ventas
 * ✅ Propinas en el cobro
 * ✅ Historial de precios en ventas (precio al momento de venta)
 * ✅ Corte de caja exportable a PDF/texto
 * + Todo lo de v5
 * ═══════════════════════════════════════════════════════
 */

// ─── REGISTRO SERVICE WORKER (PWA) ──────────────────
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(()=>{});
}

// ─── CONFIG ──────────────────────────────────────────
const SUPABASE_URL = 'https://fjtxmxnrieqyqghibuml.supabase.co';
const SUPABASE_KEY = 'sb_publishable_krLFoK_WDBjhfwFHTzMzzA_zE2-Ns2P';
const DB_ENABLED   = SUPABASE_URL.startsWith('https://') && !SUPABASE_URL.includes('PEGA_AQUI');

const CFG = {
  currency:         '$',
  lowStockPct:      0.2,
  sessionTimeout:   30 * 60 * 1000,
  maxLoginAttempts: 3,
  lockoutDuration:  60 * 1000,
  salesPageSize:    30,
  syncCooldown:     5 * 60 * 1000,
  autoBackupDays:   7,
  // Roles: 'admin' | 'cajero' | 'cocinero'
  roles: {
    admin:    { label:'Administrador', protected:['inventory','expenses','menu-admin','sales'] },
    cajero:   { label:'Cajero',        protected:[] },
    cocinero: { label:'Cocinero',      protected:['inventory','expenses','menu-admin','sales'] },
  }
};

// ─── DATOS INICIALES ──────────────────────────────────
const DEFAULT_MENU = [
  { id:'h1', category:'Hamburguesas', name:"Clásica",  price:18000, emoji:'🍔', description:'Carne de res, queso, lechuga y pan artesanal', ingredients:[{id:'carne',qty:150},{id:'pan',qty:1},{id:'queso',qty:1},{id:'lechuga',qty:30}] },
  { id:'h2', category:'Hamburguesas', name:"Doble Smash",    price:26000, emoji:'🍔', description:'Doble carne, doble queso, lechuga fresca',    ingredients:[{id:'carne',qty:300},{id:'pan',qty:1},{id:'queso',qty:2},{id:'lechuga',qty:30}] },
  { id:'h3', category:'Hamburguesas', name:"BBQ Crispy",      price:22000, emoji:'🍔', description:'Carne, tocineta ahumada, queso y salsa BBQ', ingredients:[{id:'carne',qty:150},{id:'pan',qty:1},{id:'queso',qty:1},{id:'tocineta',qty:40}] },
  { id:'h4', category:'Hamburguesas', name:'Pollo Crispy',   price:20000, emoji:'🍗', description:'Pechuga crocante empanizada',                 ingredients:[{id:'pollo',qty:180},{id:'pan',qty:1}] },
  { id:'h5', category:'Hamburguesas', name:"Veggie Deluxe",   price:19000, emoji:'🥦', description:'Vegetariana con queso y vegetales frescos',  ingredients:[{id:'pan',qty:1},{id:'queso',qty:1},{id:'lechuga',qty:50}] },
  { id:'a1', category:'Acompañamientos', name:'Papas Fritas',   price:7000, emoji:'🍟', description:'Porción grande',  ingredients:[{id:'papa',qty:150}] },
  { id:'a2', category:'Acompañamientos', name:'Papas Medianas', price:5500, emoji:'🍟', description:'Porción mediana', ingredients:[{id:'papa',qty:100}] },
  { id:'a3', category:'Acompañamientos', name:'Onion Rings',    price:8000, emoji:'🧅', description:'Aros de cebolla', ingredients:[{id:'cebolla',qty:80}] },
  { id:'a4', category:'Acompañamientos', name:'Tostadas',       price:4000, emoji:'🍞', description:'Pan tostado',     ingredients:[{id:'pan',qty:2}] },
  { id:'b1', category:'Bebidas', name:'Coca-Cola 500ml', price:4000, emoji:'🥤', description:'', ingredients:[{id:'gaseosa_cola',qty:1}] },
  { id:'b2', category:'Bebidas', name:'Pepsi 500ml',     price:3800, emoji:'🥤', description:'', ingredients:[{id:'gaseosa_pepsi',qty:1}] },
  { id:'b3', category:'Bebidas', name:'Agua 600ml',      price:2500, emoji:'💧', description:'', ingredients:[{id:'agua',qty:1}] },
  { id:'b4', category:'Bebidas', name:'Jugo Natural',    price:5500, emoji:'🧃', description:'Jugo del día', ingredients:[] },
  { id:'b5', category:'Bebidas', name:'Limonada',        price:5000, emoji:'🍋', description:'Limonada natural', ingredients:[] },
  { id:'c1', category:'Combos', name:'Combo Clásico', price:24000, emoji:'🎯', description:'Hamburguesa + papas + gaseosa', ingredients:[{id:'carne',qty:150},{id:'pan',qty:1},{id:'queso',qty:1},{id:'papa',qty:150},{id:'gaseosa_cola',qty:1}] },
  { id:'c2', category:'Combos', name:'Combo Doble',   price:32000, emoji:'🎯', description:'Doble burger + papas + gaseosa', ingredients:[{id:'carne',qty:300},{id:'pan',qty:1},{id:'queso',qty:2},{id:'papa',qty:150},{id:'gaseosa_cola',qty:1}] },
  { id:'c3', category:'Combos', name:'Combo Pollo',   price:26000, emoji:'🎯', description:'Pollo crispy + papas + gaseosa', ingredients:[{id:'pollo',qty:180},{id:'pan',qty:1},{id:'papa',qty:150},{id:'gaseosa_cola',qty:1}] },
];
const DEFAULT_INGREDIENTS = [
  { id:'carne',name:'Carne de res',unit:'g',stock:5000,initialStock:5000,minStock:500,costPerUnit:9 },
  { id:'pollo',name:'Pechuga de pollo',unit:'g',stock:3000,initialStock:3000,minStock:300,costPerUnit:7.5 },
  { id:'pan',name:'Pan de hamburguesa',unit:'unidad',stock:40,initialStock:40,minStock:5,costPerUnit:800 },
  { id:'queso',name:'Queso laminado',unit:'unidad',stock:60,initialStock:60,minStock:10,costPerUnit:500 },
  { id:'tocineta',name:'Tocineta',unit:'g',stock:1000,initialStock:1000,minStock:100,costPerUnit:15 },
  { id:'lechuga',name:'Lechuga',unit:'g',stock:800,initialStock:800,minStock:100,costPerUnit:1.5 },
  { id:'papa',name:'Papa frita',unit:'g',stock:5000,initialStock:5000,minStock:500,costPerUnit:2 },
  { id:'cebolla',name:'Cebolla',unit:'g',stock:800,initialStock:800,minStock:100,costPerUnit:2 },
  { id:'gaseosa_cola',name:'Coca-Cola 500ml',unit:'unidad',stock:48,initialStock:48,minStock:6,costPerUnit:2200 },
  { id:'gaseosa_pepsi',name:'Pepsi 500ml',unit:'unidad',stock:24,initialStock:24,minStock:6,costPerUnit:2000 },
  { id:'agua',name:'Agua 600ml',unit:'unidad',stock:24,initialStock:24,minStock:6,costPerUnit:900 },
];

// ─── ESTADO ───────────────────────────────────────────
let S = {
  orders:{}, currentTable:'1',
  sales:[], inventory:[], expenses:[], menu:[], movements:[],
  suppliers:[], // proveedores: {id, name, phone, note}
  darkMode:true, shift:null, discount:0,
  kitchenOrders:[],
  currentRole:'cajero',
};
let UI = {
  pendingSection:null, currentNoteIndex:null, dbOnline:false,
  menuSearchQuery:'', menuAdminFilter:'Todos',
  tempImageBase64:null, tempIngredients:[],
  salesPage:0, salesSearch:'', salesFilter:'today',
  rafScheduled:false, rafQueue:new Set(),
  lastSyncTime:0, sessionTimer:null,
  loginAttempts:0, lockoutUntil:0,
  unlockedSections:new Set(),
  realtimeChannel:null,
  lastBackupDate:null,
};
let _imgDB=null, _imgCache={}, _saveTimers={};

// ─── UTILIDADES CORE ─────────────────────────────────
function san(s){ if(typeof s!=='string')return''; return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
function sanNum(n,def=0){ const v=parseFloat(n); return isNaN(v)?def:v; }
function uuid(){ return([1e7]+-1e3+-4e3+-8e3+-1e11).replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16)); }
function fc(n){ return CFG.currency+Math.round(n||0).toLocaleString('es-CO',{minimumFractionDigits:0}); }
function fmtDate(iso){ const d=new Date(iso); return d.toLocaleDateString('es-CO',{month:'short',day:'numeric'})+' '+d.toLocaleTimeString('es-CO',{hour:'2-digit',minute:'2-digit'}); }
function sameDay(d1,d2){ return d1.getFullYear()===d2.getFullYear()&&d1.getMonth()===d2.getMonth()&&d1.getDate()===d2.getDate(); }
function sameMonth(d1,d2){ return d1.getFullYear()===d2.getFullYear()&&d1.getMonth()===d2.getMonth(); }
function thisWeek(d,ref){ const s=new Date(ref);s.setDate(ref.getDate()-ref.getDay()+(ref.getDay()===0?-6:1));s.setHours(0,0,0,0);const e=new Date(s);e.setDate(s.getDate()+6);e.setHours(23,59,59,999);return d>=s&&d<=e; }
function filterPeriod(d,now,f){ if(f==='today')return sameDay(d,now);if(f==='week')return thisWeek(d,now);if(f==='month')return sameMonth(d,now);return true; }
function sumK(arr,k){ return arr.reduce((t,i)=>t+(i[k]||0),0); }

let _toastTimeout;
function showToast(msg,isError=false,dur=3000){
  const el=document.getElementById('toast');
  if(!el) return;
  el.textContent=msg; el.className='toast'+(isError?' error':'');
  clearTimeout(_toastTimeout);
  if(dur<60000) _toastTimeout=setTimeout(()=>el.classList.add('hidden'),dur);
}

// ─── INDEXEDDB IMÁGENES ──────────────────────────────
function openImageDB(){
  return new Promise((res,rej)=>{
    const req=indexedDB.open('kafs_images_v6',1);
    req.onupgradeneeded=e=>e.target.result.createObjectStore('images',{keyPath:'id'});
    req.onsuccess=e=>res(e.target.result); req.onerror=()=>rej(req.error);
  });
}
async function saveImage(id,b64){ if(!_imgDB)return; _imgDB.transaction('images','readwrite').objectStore('images').put({id,data:b64}); }
async function deleteImage(id){ if(!_imgDB)return; _imgDB.transaction('images','readwrite').objectStore('images').delete(id); }
async function getAllImages(){
  if(!_imgDB)return{};
  return new Promise(res=>{ const req=_imgDB.transaction('images','readonly').objectStore('images').getAll(); req.onsuccess=()=>{const m={};(req.result||[]).forEach(r=>m[r.id]=r.data);res(m);}; req.onerror=()=>res({}); });
}

// ─── SUPABASE REST ────────────────────────────────────
const DB = {
  async call(method,table,body=null,params=''){
    const res=await fetch(`${SUPABASE_URL}/rest/v1/${table}${params}`,{
      method, headers:{'apikey':SUPABASE_KEY,'Authorization':`Bearer ${SUPABASE_KEY}`,'Content-Type':'application/json','Prefer':method==='POST'?'return=representation':'return=minimal'},
      body:body?JSON.stringify(body):undefined,
    });
    if(!res.ok) throw new Error(`DB ${res.status}`);
    const t=await res.text(); return t?JSON.parse(t):[];
  },
  getSales()    { return DB.call('GET','sales',null,'?order=created_at.desc&limit=500'); },
  getInventory(){ return DB.call('GET','inventory',null,'?order=name.asc'); },
  getExpenses() { return DB.call('GET','expenses',null,'?order=created_at.desc&limit=500'); },
  getMovements(){ return DB.call('GET','movements',null,'?order=created_at.desc&limit=1000').catch(()=>[]); },
  getKitchen()  { return DB.call('GET','kitchen_orders',null,'?status=neq.done&order=created_at.asc').catch(()=>[]); },
  insertSale(s) { return DB.call('POST','sales',{id:s.id,table_name:s.tableName,items:JSON.stringify(s.items),total:s.total,subtotal:s.subtotal,discount:s.discount||0,discount_amt:s.discountAmt||0,tip:s.tip||0,method:s.method,created_at:s.date,instructions:s.instructions||'',verified:false}); },
  upsertIngredient(i){ return DB.call('POST','inventory',{id:i.id,name:i.name,unit:i.unit,stock:i.stock,initial_stock:i.initialStock,min_stock:i.minStock||0,cost_per_unit:i.costPerUnit||0,supplier_id:i.supplierId||''},'?on_conflict=id'); },
  updateStocks(items){ return Promise.all(items.map(({id,stock})=>DB.call('PATCH','inventory',{stock},`?id=eq.${id}`))); },
  deleteIngredient(id){ return DB.call('DELETE','inventory',null,`?id=eq.${id}`); },
  insertExpense(e){ return DB.call('POST','expenses',{id:e.id,ing_id:e.ingId,ing_name:e.ingName,unit:e.unit,qty:e.qty,cost:e.cost,note:e.note,created_at:e.date}); },
  deleteSale(id) { return DB.call('DELETE','sales',null,`?id=eq.${id}`); },
  insertMovement(m){ return DB.call('POST','movements',{id:m.id,ing_id:m.ingId,ing_name:m.ingName,type:m.type,qty:m.qty,before:m.before,after:m.after,note:m.note,created_at:m.date}).catch(()=>{}); },
  insertKitchenOrder(k){ return DB.call('POST','kitchen_orders',{id:k.id,table_name:k.tableName,items:JSON.stringify(k.items),instructions:k.instructions||'',status:'pending',created_at:k.date}).catch(()=>{}); },
  getSuppliers()  { return DB.call('GET','suppliers',null,'?order=name.asc').catch(()=>[]); },
  upsertSupplier(s){ return DB.call('POST','suppliers',{id:s.id,name:s.name,phone:s.phone||'',note:s.note||''},'?on_conflict=id'); },
  deleteSupplier(id){ return DB.call('DELETE','suppliers',null,`?id=eq.${id}`); },
  upsertMenu(items){ return DB.call('POST','menu_items',{items:JSON.stringify(items),updated_at:new Date().toISOString()},'?on_conflict=singleton').catch(()=>{}); },
  getMenu()  { return DB.call('GET','menu_items',null,'?order=updated_at.desc&limit=1').catch(()=>[]); },
  updateKitchenStatus(id,status){ return DB.call('PATCH','kitchen_orders',{status,updated_at:new Date().toISOString()},`?id=eq.${id}`).catch(()=>{}); },
};

async function syncFromDB(force=false){
  const now=Date.now();
  if(!force&&now-UI.lastSyncTime<CFG.syncCooldown) return;
  const [sales,inventory,expenses,movements,kitchen,suppliers,menuData]=await Promise.all([
    DB.getSales(),DB.getInventory(),DB.getExpenses(),DB.getMovements(),DB.getKitchen(),DB.getSuppliers(),DB.getMenu()
  ]);
  S.sales=sales.map(s=>({id:s.id,tableName:s.table_name,items:typeof s.items==='string'?JSON.parse(s.items):(s.items||[]),total:s.total,subtotal:s.subtotal||s.total,discount:s.discount||0,discountAmt:s.discount_amt||0,tip:s.tip||0,method:s.method,date:s.created_at,instructions:s.instructions||'',verified:s.verified||false}));
  if(inventory.length) S.inventory=inventory.map(i=>({id:i.id,name:i.name,unit:i.unit,stock:i.stock,initialStock:i.initial_stock,minStock:i.min_stock||0,costPerUnit:i.cost_per_unit||0,supplierId:i.supplier_id||''}));
  S.expenses=expenses.map(e=>({id:e.id,ingId:e.ing_id,ingName:e.ing_name,unit:e.unit,qty:e.qty,cost:e.cost,note:e.note,date:e.created_at}));
  S.movements=movements.map(m=>({id:m.id,ingId:m.ing_id,ingName:m.ing_name,type:m.type,qty:m.qty,before:m.before,after:m.after,note:m.note,date:m.created_at}));
  S.kitchenOrders=kitchen.map(k=>({id:k.id,tableName:k.table_name,items:typeof k.items==='string'?JSON.parse(k.items):(k.items||[]),instructions:k.instructions||'',status:k.status,date:k.created_at}));
  if(suppliers.length) S.suppliers=suppliers.map(s=>({id:s.id,name:s.name,phone:s.phone||'',note:s.note||''}));
  if(menuData.length&&menuData[0].items){ const parsed=typeof menuData[0].items==='string'?JSON.parse(menuData[0].items):menuData[0].items; if(Array.isArray(parsed)&&parsed.length) S.menu=parsed; }
  UI.lastSyncTime=now;
  ['sales','inventory','expenses','movements','suppliers','menu','kitchen'].forEach(k=>saveLS(k));
}

function setDbStatus(online){
  UI.dbOnline=online;
  const dot=document.getElementById('dbDot'),txt=document.getElementById('dbText');
  if(!dot)return;
  dot.style.background=online?'var(--green)':'#f59e0b';
  txt.textContent=online?'Nube ✓':'Local';
}

// ─── SUPABASE REALTIME ────────────────────────────────
function initRealtime(){
  if(!DB_ENABLED||!window.RealtimeClient) return;
  try {
    const rt=new window.RealtimeClient(`${SUPABASE_URL.replace('https','wss')}/realtime/v1`,{params:{apikey:SUPABASE_KEY}});
    UI.realtimeChannel=rt.channel('pos-sync')
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'sales'},()=>{ syncFromDB(true).then(()=>scheduleRender('sales')); })
      .on('postgres_changes',{event:'*',schema:'public',table:'kitchen_orders'},()=>{ syncFromDB(true).then(()=>renderKitchen()); })
      .on('postgres_changes',{event:'*',schema:'public',table:'inventory'},()=>{ syncFromDB(true).then(()=>scheduleRender('inventory')); })
      .subscribe();
  } catch(e){ console.warn('Realtime no disponible'); }
}

// ─── LOCALSTORAGE DIVIDIDO ───────────────────────────
const LS={sales:'kafs_v6_sales',inventory:'kafs_v6_inventory',expenses:'kafs_v6_expenses',movements:'kafs_v6_movements',menu:'kafs_v6_menu',orders:'kafs_v6_orders',prefs:'kafs_v6_prefs',suppliers:'kafs_v6_suppliers',kitchen:'kafs_v6_kitchen'};

function saveLS(key){
  clearTimeout(_saveTimers[key]);
  _saveTimers[key]=setTimeout(()=>{
    try{
      const map={
        sales:()=>JSON.stringify(S.sales.slice(-1000)),
        inventory:()=>JSON.stringify(S.inventory),
        expenses:()=>JSON.stringify(S.expenses.slice(-500)),
        movements:()=>JSON.stringify(S.movements.slice(-2000)),
        menu:()=>JSON.stringify(S.menu),
        orders:()=>JSON.stringify(S.orders),
        suppliers:()=>JSON.stringify(S.suppliers),
        kitchen:()=>JSON.stringify(S.kitchenOrders.filter(k=>k.status!=='done')),
        prefs:()=>JSON.stringify({darkMode:S.darkMode,shift:S.shift,currentRole:S.currentRole,lastBackupDate:UI.lastBackupDate}),
      };
      if(map[key]) localStorage.setItem(LS[key],map[key]());
    }catch(e){console.warn('LS lleno:',e);}
  },key==='orders'?150:400);
}

function loadLS(){
  const tp=(k,def)=>{try{const v=localStorage.getItem(k);return v?JSON.parse(v):def;}catch{return def;}};
  S.sales=tp(LS.sales,[]); S.inventory=tp(LS.inventory,JSON.parse(JSON.stringify(DEFAULT_INGREDIENTS))); S.suppliers=tp(LS.suppliers,[]); S.kitchenOrders=tp(LS.kitchen,[]);
  S.expenses=tp(LS.expenses,[]); S.movements=tp(LS.movements,[]);
  S.menu=tp(LS.menu,DEFAULT_MENU); S.orders=tp(LS.orders,{});
  const prefs=tp(LS.prefs,{darkMode:true,shift:null,currentRole:'cajero'});
  S.darkMode=prefs.darkMode!==undefined?prefs.darkMode:true;
  S.shift=prefs.shift||null;
  // Admin role never persists between sessions for security
  const savedRole=prefs.currentRole||'cajero';
  S.currentRole=savedRole==='admin'?'cajero':savedRole;
  UI.lastBackupDate=prefs.lastBackupDate||null;
  // Migrar v5
  const old5=localStorage.getItem('kafs_state_v4')||localStorage.getItem('kafs_v5_sales');
  if(old5&&!S.sales.length){try{const o=JSON.parse(localStorage.getItem('kafs_v5_sales')||'[]');if(o.length){S.sales=o;saveLS('sales');}}catch(e){}}
  if(!Array.isArray(S.sales))S.sales=[];
  if(!Array.isArray(S.inventory))S.inventory=JSON.parse(JSON.stringify(DEFAULT_INGREDIENTS));
  if(!Array.isArray(S.menu))S.menu=DEFAULT_MENU;
  if(typeof S.orders!=='object'||Array.isArray(S.orders))S.orders={};
  S.inventory=S.inventory.map(i=>({minStock:0,costPerUnit:0,supplierId:'',...i}));
  if(!Array.isArray(S.suppliers))S.suppliers=[];
}

function logMovement(ingId,ingName,type,qty,before,after,note=''){
  const m={id:uuid(),ingId,ingName,type,qty,before,after,note,date:new Date().toISOString()};
  S.movements.unshift(m); saveLS('movements');
  if(DB_ENABLED&&UI.dbOnline) DB.insertMovement(m).catch(()=>{});
  return m;
}

// ─── INIT ─────────────────────────────────────────────
async function init(){
  try{_imgDB=await openImageDB();}catch(e){console.warn('IndexedDB:',e);}
  loadLS(); _imgCache=await getAllImages();
  applyDarkMode(); updateDate();
  renderRoleBadge();
  renderCategoryFilters(); renderMenu();
  renderTableSelector();
  if(!S.orders[S.currentTable]) S.orders[S.currentTable]=[];
  renderOrderPanel(); updateDiscountDisplay();
  updateShiftBadge(); renderCriticalStockBanner();
  document.getElementById('logoImg').src='logo.png';
  setInterval(updateDate,60000);
  setupEventDelegation();
  checkAutoBackup();

  if(DB_ENABLED){
    showToast('🔄 Conectando...', false, 30000);
    try{
      await syncFromDB(true); setDbStatus(true);
      showToast('☁️ Sincronizado con Supabase');
      initRealtime();
      scheduleRender('inventory'); scheduleRender('sales'); scheduleRender('expenses');
    }catch(e){ setDbStatus(false); showToast('⚠️ Sin nube — datos locales',true); }
  }else{setDbStatus(false);}
  renderInventory(); renderSales(); renderExpenses();
  setTimeout(checkOpeningAlert,1500);
}

// ─── RAF BATCHING ─────────────────────────────────────
function scheduleRender(s){
  UI.rafQueue.add(s);
  if(!UI.rafScheduled){
    UI.rafScheduled=true;
    requestAnimationFrame(()=>{
      UI.rafScheduled=false;
      const q=new Set(UI.rafQueue); UI.rafQueue.clear();
      q.forEach(x=>{
        if(x==='inventory')renderInventory();
        if(x==='sales')renderSales();
        if(x==='expenses')renderExpenses();
        if(x==='order')renderOrderPanel();
        if(x==='tables')renderTableSelector();
        if(x==='menu')renderMenu();
        if(x==='banner')renderCriticalStockBanner();
        if(x==='kitchen')renderKitchen();
      });
    });
  }
}

// ─── EVENT DELEGATION ─────────────────────────────────
function setupEventDelegation(){
  document.getElementById('menuGrid').addEventListener('click',e=>{
    const card=e.target.closest('.menu-item');
    if(!card||card.classList.contains('unavailable'))return;
    addToOrder(card.dataset.id);
  });
  document.getElementById('orderItems').addEventListener('click',e=>{
    const btn=e.target.closest('button'); if(!btn)return;
    const idx=parseInt(btn.dataset.idx);
    if(btn.dataset.action==='inc')changeQty(idx,1);
    if(btn.dataset.action==='dec')changeQty(idx,-1);
    if(btn.dataset.action==='note')openNoteModal(idx);
  });
}

function updateDate(){ const el=document.getElementById('headerDate'); if(el) el.textContent=new Date().toLocaleDateString('es-CO',{weekday:'long',year:'numeric',month:'long',day:'numeric'}); }
function applyDarkMode(){ document.body.classList.toggle('light',!S.darkMode); document.getElementById('darkIcon').className=S.darkMode?'fas fa-moon':'fas fa-sun'; }
function toggleDark(){ S.darkMode=!S.darkMode; applyDarkMode(); saveLS('prefs'); }

// ─── SESIÓN / TIMEOUT ─────────────────────────────────
function resetSessionTimer(){
  clearTimeout(UI.sessionTimer);
  if(UI.unlockedSections.size===0)return;
  UI.sessionTimer=setTimeout(()=>{ UI.unlockedSections.clear(); showToast('🔒 Sesión expirada',true); },CFG.sessionTimeout);
}
document.addEventListener('pointerdown',resetSessionTimer,{passive:true});
document.addEventListener('keydown',resetSessionTimer,{passive:true});

// ─── ROLES ────────────────────────────────────────────
function renderRoleBadge(){
  const el=document.getElementById('roleBadge'); if(!el)return;
  const role=CFG.roles[S.currentRole]||CFG.roles.cajero;
  el.textContent=role.label;
  el.dataset.role=S.currentRole;
}
function openRoleModal(){
  document.getElementById('roleModal').classList.remove('hidden');
  document.getElementById('rolePasswordInput').value='';
  document.getElementById('roleError').classList.add('hidden');
  document.getElementById('roleSelect').value=S.currentRole;
  setTimeout(()=>document.getElementById('rolePasswordInput').focus(),100);
}
function closeRoleModal(){ document.getElementById('roleModal').classList.add('hidden'); }
async function saveRole(){
  const newRole=document.getElementById('roleSelect').value;
  if(newRole===S.currentRole){ closeRoleModal(); return; }
  // Solo cambiar a admin requiere contraseña
  if(newRole==='admin'){
    const pwd=document.getElementById('rolePasswordInput').value;
    const ok=await verifyPassword(pwd);
    if(!ok){ document.getElementById('roleError').classList.remove('hidden'); return; }
  }
  S.currentRole=newRole;
  if(newRole==='admin') UI.unlockedSections=new Set(['inventory','expenses','menu-admin','sales']);
  else UI.unlockedSections.clear();
  renderRoleBadge(); saveLS('prefs'); closeRoleModal();
  showToast(`👤 Rol: ${CFG.roles[newRole].label}`);
  resetSessionTimer();
}

// ─── NAVEGACIÓN ───────────────────────────────────────
const PROTECTED=['inventory','expenses','menu-admin'];
function switchSection(name,btn){
  if(name==='kitchen'){ openKitchenView(); return; }
  const needsAuth=PROTECTED.includes(name)&&S.currentRole!=='admin'&&!UI.unlockedSections.has(name);
  if(needsAuth){ UI.pendingSection={name,btn}; openPasswordModal(); return; }
  _doSwitch(name,btn);
}
function _doSwitch(name,btn){
  document.querySelectorAll('.section').forEach(s=>s.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b=>b.classList.remove('active'));
  document.getElementById('section-'+name).classList.add('active');
  btn.classList.add('active');
  if(name==='sales')renderSales();
  if(name==='inventory')renderInventory();
  if(name==='expenses')renderExpenses();
  if(name==='menu-admin')renderMenuAdmin();
}

// ─── CONTRASEÑA (Supabase bcrypt) ─────────────────────
function openPasswordModal(){
  if(Date.now()<UI.lockoutUntil){ showToast(`🔒 Bloqueado. Espera ${Math.ceil((UI.lockoutUntil-Date.now())/1000)}s`,true); return; }
  document.getElementById('passwordInput').value='';
  document.getElementById('passwordError').classList.add('hidden');
  document.getElementById('passwordModal').classList.remove('hidden');
  setTimeout(()=>document.getElementById('passwordInput').focus(),100);
}
function closePasswordModal(){ document.getElementById('passwordModal').classList.add('hidden'); UI.pendingSection=null; }

async function verifyPassword(val){
  if(!val) return false;
  try{
    if(DB_ENABLED){
      const res=await fetch(`${SUPABASE_URL}/rest/v1/rpc/verificar_password`,{
        method:'POST',
        headers:{'apikey':SUPABASE_KEY,'Authorization':`Bearer ${SUPABASE_KEY}`,'Content-Type':'application/json'},
        body:JSON.stringify({clave_ingresada:val}),
      });
      if(res.ok){ const r=await res.json(); return r===true; }
    }
    // Fallback offline djb2
    const djb2=s=>{let h=5381;for(let i=0;i<s.length;i++)h=(Math.imul(h,33)^s.charCodeAt(i))|0;return h;};
    return djb2(val)===-1266253990;
  }catch(e){
    const djb2=s=>{let h=5381;for(let i=0;i<s.length;i++)h=(Math.imul(h,33)^s.charCodeAt(i))|0;return h;};
    return djb2(val)===-1266253990;
  }
}

async function checkPassword(){
  if(Date.now()<UI.lockoutUntil){ closePasswordModal(); return; }
  const val=document.getElementById('passwordInput').value; if(!val)return;
  const btn=document.querySelector('#passwordModal .btn-confirm');
  if(btn){btn.disabled=true;btn.textContent='Verificando…';}
  const ok=await verifyPassword(val);
  if(btn){btn.disabled=false;btn.innerHTML='<i class="fas fa-unlock"></i> Entrar';}
  if(ok){
    UI.loginAttempts=0;
    document.getElementById('passwordModal').classList.add('hidden');
    document.getElementById('passwordInput').value='';
    if(UI.pendingSection){
      UI.unlockedSections.add(UI.pendingSection.name);
      _doSwitch(UI.pendingSection.name,UI.pendingSection.btn);
      UI.pendingSection=null;
    }
    resetSessionTimer();
  }else{
    UI.loginAttempts++;
    if(UI.loginAttempts>=CFG.maxLoginAttempts){
      UI.lockoutUntil=Date.now()+CFG.lockoutDuration; UI.loginAttempts=0;
      document.getElementById('passwordError').textContent='Demasiados intentos. Bloqueado 60s.';
      document.getElementById('passwordError').classList.remove('hidden');
      closePasswordModal(); showToast('🔒 Bloqueado 60s',true);
    }else{
      const left=CFG.maxLoginAttempts-UI.loginAttempts;
      document.getElementById('passwordError').textContent=`Incorrecta. ${left} intento${left!==1?'s':''} restante${left!==1?'s':''}.`;
      document.getElementById('passwordError').classList.remove('hidden');
      document.getElementById('passwordInput').value=''; document.getElementById('passwordInput').focus();
    }
  }
}
document.getElementById('passwordInput').addEventListener('keydown',e=>{if(e.key==='Enter')checkPassword();});

// ─── MESAS ────────────────────────────────────────────
const TABLES=[{v:'1',l:'Mesa 1'},{v:'2',l:'Mesa 2'},{v:'3',l:'Mesa 3'},{v:'4',l:'Mesa 4'},{v:'5',l:'Mesa 5'},{v:'6',l:'Mesa 6'},{v:'7',l:'Mesa 7'},{v:'8',l:'Para llevar'}];

function renderTableSelector(){
  const c=document.getElementById('tableButtonsContainer'); if(!c)return;
  c.innerHTML=TABLES.map(t=>{
    const ord=S.orders[t.v]||[],has=ord.length>0,tot=has?calcTotal(ord):0;
    return`<button class="table-btn${S.currentTable===t.v?' active':''}${has?' has-order':''}" onclick="selectTable('${san(t.v)}','${san(t.l)}')">
      <span class="table-btn-label">${san(t.l)}</span>
      ${has?`<span class="table-btn-badge">${ord.reduce((s,i)=>s+i.qty,0)}·${fc(tot)}</span>`:''}
    </button>`;
  }).join('');
}
function selectTable(val,label){
  S.currentTable=val; document.getElementById('currentTableLabel').textContent=label;
  if(!S.orders[val])S.orders[val]=[]; S.discount=0;
  renderTableSelector(); renderOrderPanel();
}

// ─── MENÚ ─────────────────────────────────────────────
function renderCategoryFilters(){
  const cats=['Todos',...new Set(S.menu.map(p=>p.category))];
  document.getElementById('categoryFilters').innerHTML=cats.map((c,i)=>`<button class="cat-btn${i===0?' active':''}" onclick="filterCategory(this,'${san(c)}')">${san(c)}</button>`).join('');
}
function filterCategory(btn,cat){ document.querySelectorAll('#categoryFilters .cat-btn').forEach(b=>b.classList.remove('active')); btn.classList.add('active'); renderMenu(cat==='Todos'?null:cat); }
function searchMenu(val){ UI.menuSearchQuery=val; document.querySelectorAll('#categoryFilters .cat-btn').forEach((b,i)=>b.classList.toggle('active',i===0)); renderMenu(); }
function renderMenu(filterCat=null){
  const q=UI.menuSearchQuery.toLowerCase();
  let items=filterCat?S.menu.filter(p=>p.category===filterCat):S.menu;
  if(q)items=items.filter(p=>p.name.toLowerCase().includes(q)||(p.description||'').toLowerCase().includes(q));
  document.getElementById('menuGrid').innerHTML=!items.length
    ?`<div class="empty-state" style="grid-column:1/-1"><i class="fas fa-search"></i><p>${q?`Sin resultados`:'Sin productos'}</p></div>`
    :items.map(item=>{
      const ok=isAvailable(item),img=_imgCache[item.id];
      const media=img?`<div class="item-img-wrap"><img src="${img}" alt="${san(item.name)}" loading="lazy"/></div>`:`<div class="item-emoji">${item.emoji||'🍔'}</div>`;
      return`<div class="menu-item${!ok?' unavailable':''}" data-id="${san(item.id)}">${media}<div class="item-name">${san(item.name)}</div>${item.description?`<div class="item-desc">${san(item.description)}</div>`:''}<div class="item-price">${fc(item.price)}</div>${!ok?'<div class="item-unavailable-badge">⚠ Sin stock</div>':''}</div>`;
    }).join('');
}
function isAvailable(item){ if(!item.ingredients?.length)return true; return item.ingredients.every(ing=>{const inv=S.inventory.find(i=>i.id===ing.id);return!inv||inv.stock>=ing.qty;}); }

// ─── PEDIDO ───────────────────────────────────────────
function addToOrder(itemId){
  const item=S.menu.find(p=>p.id===itemId); if(!item)return;
  const ord=S.orders[S.currentTable];
  const ex=ord.find(o=>o.id===itemId&&!o.note);
  if(ex)ex.qty++; else ord.push({id:item.id,name:item.name,price:item.price,qty:1,note:''});
  saveLS('orders'); scheduleRender('order'); scheduleRender('tables');
  const el=document.querySelector(`.menu-item[data-id="${itemId}"]`);
  if(el){el.classList.add('menu-item-added');setTimeout(()=>el.classList.remove('menu-item-added'),300);}
  showToast(`✅ ${san(item.name)}`);
}
function renderOrderPanel(){
  const ord=S.orders[S.currentTable]||[];
  const c=document.getElementById('orderItems'),btn=document.getElementById('btnCloseAccount');
  if(!ord.length){
    c.innerHTML=`<div class="order-empty"><i class="fas fa-shopping-basket"></i><p>Selecciona productos del menú</p></div>`;
    document.getElementById('orderTotal').textContent=fc(0);
    document.getElementById('orderTotalFinal').textContent=fc(0);
    if(btn)btn.disabled=true; updateDiscountDisplay(); return;
  }
  if(btn)btn.disabled=false;
  c.innerHTML=ord.map((item,idx)=>`
    <div class="order-row">
      <div class="order-qty-controls">
        <button class="qty-btn" data-idx="${idx}" data-action="dec">−</button>
        <span class="qty-val">${item.qty}</span>
        <button class="qty-btn" data-idx="${idx}" data-action="inc">+</button>
      </div>
      <div class="order-row-info">
        <div class="order-row-name">${san(item.name)}</div>
        ${item.note?`<div class="order-row-note">📝 ${san(item.note)}</div>`:''}
      </div>
      <button class="note-btn${item.note?' has-note':''}" data-idx="${idx}" data-action="note"><i class="fas fa-pen"></i></button>
      <div class="order-row-price">${fc(item.price*item.qty)}</div>
    </div>`).join('');
  const sub=calcTotal(ord),dAmt=Math.round(sub*(S.discount/100)),tot=sub-dAmt;
  document.getElementById('orderTotal').textContent=fc(sub);
  document.getElementById('orderTotalFinal').textContent=fc(tot);
  updateDiscountDisplay();
}
function updateDiscountDisplay(){
  const dr=document.getElementById('discountRow'),da=document.getElementById('discountAmount'); if(!dr)return;
  const ord=S.orders[S.currentTable]||[],sub=calcTotal(ord),amt=Math.round(sub*(S.discount/100));
  dr.style.display=(S.discount>0&&ord.length)?'flex':'none';
  if(da)da.textContent=`-${fc(amt)} (${S.discount}%)`;
}
function changeQty(idx,delta){ const ord=S.orders[S.currentTable]; ord[idx].qty+=delta; if(ord[idx].qty<=0)ord.splice(idx,1); saveLS('orders'); scheduleRender('order'); scheduleRender('tables'); }
function clearOrder(){ if(!confirm('¿Limpiar el pedido?'))return; S.orders[S.currentTable]=[]; S.discount=0; saveLS('orders'); scheduleRender('order'); scheduleRender('tables'); }
function calcTotal(ord){ return ord.reduce((s,i)=>s+i.price*i.qty,0); }

// ─── DESCUENTO ────────────────────────────────────────
function openDiscountModal(){ document.getElementById('discountInput').value=S.discount||''; document.getElementById('discountModal').classList.remove('hidden'); setTimeout(()=>document.getElementById('discountInput').focus(),100); }
function closeDiscountModal(){ document.getElementById('discountModal').classList.add('hidden'); }
function applyDiscount(){ const v=sanNum(document.getElementById('discountInput').value,0); if(v<0||v>100){showToast('⚠ Entre 0% y 100%',true);return;} S.discount=v; closeDiscountModal(); renderOrderPanel(); showToast(v>0?`🏷 Descuento ${v}%`:'🏷 Sin descuento'); }

// ─── NOTAS ────────────────────────────────────────────
function openNoteModal(idx){ UI.currentNoteIndex=idx; const item=S.orders[S.currentTable][idx]; document.getElementById('noteProductName').textContent=item.name; document.getElementById('noteInput').value=item.note||''; document.getElementById('noteModal').classList.remove('hidden'); setTimeout(()=>document.getElementById('noteInput').focus(),100); }
function closeNoteModal(){ document.getElementById('noteModal').classList.add('hidden'); UI.currentNoteIndex=null; }
function saveNote(){ S.orders[S.currentTable][UI.currentNoteIndex].note=document.getElementById('noteInput').value.trim().slice(0,200); saveLS('orders'); renderOrderPanel(); closeNoteModal(); }

// ─── CERRAR CUENTA CON PROPINA ────────────────────────
function openCloseAccount(){
  const ord=S.orders[S.currentTable]; if(!ord?.length)return;
  const sub=calcTotal(ord),dAmt=Math.round(sub*(S.discount/100)),tot=sub-dAmt;
  document.getElementById('closeAccountSummary').innerHTML=
    ord.map(i=>`<div class="summary-item"><span>${i.qty}× ${san(i.name)}${i.note?` <em>(${san(i.note)})</em>`:''}</span><span>${fc(i.price*i.qty)}</span></div>`).join('')+
    (S.discount>0?`<div class="summary-item" style="color:var(--green)"><span>Descuento ${S.discount}%</span><span>-${fc(dAmt)}</span></div>`:'')+
    `<div class="summary-total"><span>TOTAL</span><span>${fc(tot)}</span></div>`;
  document.querySelectorAll('.pay-btn').forEach(b=>b.classList.remove('active'));
  document.querySelector('.pay-btn[data-method="efectivo"]').classList.add('active');
  document.getElementById('cashSection').style.display='block';
  document.getElementById('cashReceivedInput').value='';
  document.getElementById('changeRow').style.display='none';
  document.getElementById('tipInput').value='';
  document.getElementById('closeAccountTotal').textContent=fc(tot);
  document.getElementById('orderInstructions').value='';
  document.getElementById('closeAccountModal').classList.remove('hidden');
}
function closeCloseAccountModal(){ document.getElementById('closeAccountModal').classList.add('hidden'); }
function selectPayment(btn){ document.querySelectorAll('.pay-btn').forEach(b=>b.classList.remove('active')); btn.classList.add('active'); document.getElementById('cashSection').style.display=btn.dataset.method==='efectivo'?'block':'none'; document.getElementById('changeRow').style.display='none'; }
function calcChange(){
  const ord=S.orders[S.currentTable]||[],sub=calcTotal(ord),tot=sub-Math.round(sub*(S.discount/100));
  const tip=sanNum(document.getElementById('tipInput').value,0);
  const totalWithTip=tot+tip;
  const rec=sanNum(document.getElementById('cashReceivedInput').value,0);
  const chg=rec-totalWithTip,row=document.getElementById('changeRow'),amt=document.getElementById('changeAmount');
  document.getElementById('closeAccountTotal').textContent=fc(totalWithTip);
  if(rec>0){ row.style.display='flex'; amt.textContent=chg>=0?fc(chg):`⚠ Faltan ${fc(-chg)}`; amt.style.color=chg>=0?'var(--green)':'var(--red)'; }
  else row.style.display='none';
}

async function confirmCloseAccount(){
  const ord=S.orders[S.currentTable]; if(!ord?.length)return;
  const tableName=document.getElementById('currentTableLabel').textContent;
  const method=document.querySelector('.pay-btn.active')?.dataset.method||'efectivo';
  const sub=calcTotal(ord),dAmt=Math.round(sub*(S.discount/100)),tot=sub-dAmt;
  const tip=sanNum(document.getElementById('tipInput').value,0);
  const totalFinal=tot+tip;
  const instructions=document.getElementById('orderInstructions').value.trim().slice(0,500);
  if(method==='efectivo'){ const rec=sanNum(document.getElementById('cashReceivedInput').value,0); if(rec>0&&rec<totalFinal){showToast('⚠ Pago insuficiente',true);return;} }
  const sale={id:uuid(),table:S.currentTable,tableName,items:JSON.parse(JSON.stringify(ord)),subtotal:sub,discount:S.discount,discountAmt:dAmt,tip,total:totalFinal,method,date:new Date().toISOString(),instructions,verified:false};

  // Descontar inventario
  const stockUpdates=[];
  for(const oi of ord){ const mi=S.menu.find(m=>m.id===oi.id); if(mi?.ingredients) for(const ing of mi.ingredients){ const inv=S.inventory.find(i=>i.id===ing.id); if(inv){const before=inv.stock;inv.stock=Math.max(0,inv.stock-ing.qty*oi.qty);logMovement(inv.id,inv.name,'venta',ing.qty*oi.qty,before,inv.stock,`Venta ${tableName}`);stockUpdates.push({id:inv.id,stock:inv.stock});}}}
  
  // Enviar a cocina
  const kitchenOrder={id:uuid(),tableName,items:ord.map(i=>({name:i.name,qty:i.qty,note:i.note})),instructions,date:new Date().toISOString(),status:'pending'};
  S.kitchenOrders.push(kitchenOrder);

  S.sales.push(sale); S.orders[S.currentTable]=[]; S.discount=0;
  saveLS('sales'); saveLS('inventory'); saveLS('orders'); saveLS('kitchen');
  closeCloseAccountModal();
  scheduleRender('order'); scheduleRender('tables'); scheduleRender('menu'); scheduleRender('banner'); scheduleRender('kitchen');
  showToast(`✅ ¡Cobrado! ${fc(totalFinal)}`);

  if(DB_ENABLED&&UI.dbOnline) try{ await Promise.all([DB.insertSale(sale),DB.updateStocks(stockUpdates),DB.insertKitchenOrder(kitchenOrder)]); }catch(e){setDbStatus(false);}
}

function toggleVerify(id){ const s=S.sales.find(x=>x.id===id);if(!s)return; s.verified=!s.verified; saveLS('sales'); renderSales(); showToast(s.verified?'✅ Verificado':'⏳ Sin verificar'); }
function deleteSale(id){
  const s=S.sales.find(x=>x.id===id); if(!s)return;
  document.getElementById('confirmDeleteSaleId').value=id;
  document.getElementById('confirmDeleteSaleText').textContent=`¿Anular la venta de ${san(s.tableName)} por ${fc(s.total||0)}? Esta acción no se puede deshacer.`;
  document.getElementById('confirmDeleteModal').classList.remove('hidden');
}
function closeConfirmDeleteModal(){ document.getElementById('confirmDeleteModal').classList.add('hidden'); }
async function doDeleteSale(){
  const id=document.getElementById('confirmDeleteSaleId').value; if(!id)return;
  S.sales=S.sales.filter(x=>x.id!==id); saveLS('sales'); closeConfirmDeleteModal(); renderSales();
  showToast('🗑 Venta anulada');
  if(DB_ENABLED&&UI.dbOnline)try{await DB.deleteSale(id);}catch(e){}
}

// ─── VISTA COCINA ─────────────────────────────────────
function openKitchenView(){
  renderKitchen();
  document.getElementById('kitchenModal').classList.remove('hidden');
}
function closeKitchenView(){ document.getElementById('kitchenModal').classList.add('hidden'); }

function renderKitchen(){
  const list=document.getElementById('kitchenList'); if(!list)return;
  const pending=S.kitchenOrders.filter(k=>k.status!=='done');
  if(!pending.length){
    list.innerHTML=`<div class="kitchen-empty"><i class="fas fa-check-circle"></i><p>¡Todo listo! Sin pedidos pendientes</p></div>`;
    return;
  }
  list.innerHTML=pending.map(k=>{
    const age=Math.floor((Date.now()-new Date(k.date).getTime())/60000);
    const urgent=age>=10;
    return`<div class="kitchen-card${urgent?' kitchen-urgent':''}${k.status==='preparing'?' kitchen-preparing':''}">
      <div class="kitchen-card-header">
        <strong>${san(k.tableName)}</strong>
        <span class="kitchen-time${urgent?' kitchen-time-urgent':''}">${age<1?'< 1':age} min</span>
        <span class="kitchen-status-badge kitchen-status-${k.status}">${k.status==='pending'?'Pendiente':k.status==='preparing'?'Preparando':'Listo'}</span>
      </div>
      <div class="kitchen-items">
        ${k.items.map(i=>`<div class="kitchen-item"><span class="kitchen-qty">${i.qty}×</span><span>${san(i.name)}</span>${i.note?`<span class="kitchen-note">📝 ${san(i.note)}</span>`:''}</div>`).join('')}
      </div>
      ${k.instructions?`<div class="kitchen-instructions"><i class="fas fa-sticky-note"></i> ${san(k.instructions)}</div>`:''}
      <div class="kitchen-actions">
        ${k.status==='pending'?`<button class="kitchen-btn kitchen-btn-start" onclick="updateKitchenStatus('${k.id}','preparing')"><i class="fas fa-fire"></i> Preparando</button>`:''}
        ${k.status==='preparing'?`<button class="kitchen-btn kitchen-btn-done" onclick="updateKitchenStatus('${k.id}','done')"><i class="fas fa-check"></i> Listo</button>`:''}
        ${k.status==='pending'?`<button class="kitchen-btn kitchen-btn-done" onclick="updateKitchenStatus('${k.id}','done')"><i class="fas fa-check"></i> Listo</button>`:''}
      </div>
    </div>`;
  }).join('');
}

function updateKitchenStatus(id,status){
  const k=S.kitchenOrders.find(x=>x.id===id); if(!k)return;
  k.status=status;
  if(status==='done') S.kitchenOrders=S.kitchenOrders.filter(x=>x.id!==id);
  saveLS('kitchen'); scheduleRender('kitchen');
  if(DB_ENABLED&&UI.dbOnline) DB.updateKitchenStatus(id,status).catch(()=>{});
  if(status==='done') showToast(`✅ Pedido de ${san(k.tableName)} marcado listo`);
}

// Actualizar cocina cada minuto (para tiempos)
setInterval(()=>{ if(document.getElementById('kitchenModal')?.classList.contains('hidden')===false) renderKitchen(); },60000);

// ─── IMPRESIÓN ────────────────────────────────────────
function printReceipt(saleId){
  const sale=S.sales.find(s=>s.id===saleId);
  if(!sale){ printCurrentOrder(); return; }
  _doPrint(buildReceiptHTML(sale));
}
function printCurrentOrder(){
  const ord=S.orders[S.currentTable]||[]; if(!ord.length){showToast('Sin pedido activo',true);return;}
  const tableName=document.getElementById('currentTableLabel').textContent;
  const sub=calcTotal(ord),tot=sub-Math.round(sub*(S.discount/100));
  _doPrint(buildCommandHTML({tableName,items:ord,total:tot,date:new Date().toISOString(),instructions:''}));
}
function buildReceiptHTML(sale){
  const date=new Date(sale.date).toLocaleString('es-CO');
  const items=sale.items.map(i=>`<tr><td>${i.qty}x ${i.name}${i.note?`<br><small style="color:#666">${i.note}</small>`:''}</td><td style="text-align:right">${fc(i.price*i.qty)}</td></tr>`).join('');
  return`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Recibo</title>
  <style>body{font-family:monospace;font-size:12px;width:280px;margin:0 auto}h2{text-align:center;margin:4px 0}p{margin:2px 0;text-align:center}table{width:100%;border-collapse:collapse}td{padding:2px 0}hr{border:none;border-top:1px dashed #000;margin:6px 0}.total{font-weight:bold;font-size:14px;text-align:right}</style></head><body>
  <h2>🍔 Mi POS</h2><p>${san(sale.tableName)}</p><p>${date}</p><hr>
  <table>${items}</table><hr>
  ${sale.discount>0?`<p style="color:green">Descuento ${sale.discount}%: -${fc(sale.discountAmt||0)}</p>`:''}
  ${sale.tip>0?`<p>Propina: ${fc(sale.tip)}</p>`:''}
  <p class="total">TOTAL: ${fc(sale.total)}</p>
  <p>Método: ${san(sale.method)}</p>
  ${sale.instructions?`<hr><p><em>${san(sale.instructions)}</em></p>`:''}
  <hr><p>¡Gracias por tu visita!</p>
  <script>window.onload=()=>{window.print();setTimeout(()=>window.close(),500);}<\/script></body></html>`;
}
function buildCommandHTML(order){
  return`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Comanda</title>
  <style>body{font-family:monospace;font-size:14px;width:280px;margin:0 auto}h2{text-align:center;font-size:20px}table{width:100%;border-collapse:collapse}td{padding:4px 0;font-size:16px;font-weight:bold}.note{font-size:12px;color:#333;font-weight:normal}hr{border:none;border-top:2px dashed #000;margin:8px 0}</style></head><body>
  <h2>🍽 COMANDA</h2>
  <p style="text-align:center;font-size:18px;font-weight:bold">${san(order.tableName)}</p>
  <p style="text-align:center">${new Date(order.date).toLocaleTimeString('es-CO',{hour:'2-digit',minute:'2-digit'})}</p><hr>
  <table>${order.items.map(i=>`<tr><td>${i.qty}× ${san(i.name)}${i.note?`<br><span class="note">→ ${san(i.note)}</span>`:''}</td></tr>`).join('')}</table>
  ${order.instructions?`<hr><p><em>${san(order.instructions)}</em></p>`:''}
  <script>window.onload=()=>{window.print();setTimeout(()=>window.close(),500);}<\/script></body></html>`;
}
function _doPrint(html){
  const w=window.open('','_blank','width=320,height=600');
  if(!w){showToast('⚠ Permite ventanas emergentes para imprimir',true);return;}
  w.document.write(html); w.document.close();
}

// ─── VENTAS CON BÚSQUEDA Y ESTADÍSTICAS ──────────────
function renderSales(){
  const filterEl=document.getElementById('salesFilter'); if(filterEl&&UI.salesFilter&&filterEl.value!==UI.salesFilter) filterEl.value=UI.salesFilter;
  const filter=filterEl?.value||UI.salesFilter||'today';
  const now=new Date();
  const all=S.sales.filter(s=>filterPeriod(new Date(s.date),now,filter));
  const today=S.sales.filter(s=>sameDay(new Date(s.date),now));
  const week=S.sales.filter(s=>thisWeek(new Date(s.date),now));
  const month=S.sales.filter(s=>sameMonth(new Date(s.date),now));

  document.getElementById('salesDay').textContent=fc(sumK(today,'total'));
  document.getElementById('salesDayCount').textContent=`${today.length} pedido${today.length!==1?'s':''}`;
  document.getElementById('salesWeek').textContent=fc(sumK(week,'total'));
  document.getElementById('salesWeekCount').textContent=`${week.length} pedido${week.length!==1?'s':''}`;
  document.getElementById('salesMonth').textContent=fc(sumK(month,'total'));
  document.getElementById('salesMonthCount').textContent=`${month.length} pedido${month.length!==1?'s':''}`;

  // Producto estrella
  const pc={}; month.forEach(s=>s.items.forEach(i=>{pc[i.name]=(pc[i.name]||0)+i.qty;}));
  const top=Object.entries(pc).sort((a,b)=>b[1]-a[1])[0];
  document.getElementById('topProduct').textContent=top?top[0]:'—';
  document.getElementById('topProductCount').textContent=top?`${top[1]} vendido${top[1]!==1?'s':''}`:'—';

  // Estadísticas avanzadas
  renderAdvancedStats(month, now);
  renderSalesChart(filter,now);

  // Búsqueda + paginación
  const q=UI.salesSearch.toLowerCase();
  let filtered=all;
  if(q) filtered=all.filter(s=>s.tableName.toLowerCase().includes(q)||s.items.some(i=>i.name.toLowerCase().includes(q))||s.method.toLowerCase().includes(q)||fc(s.total).includes(q));

  const sorted=[...filtered].reverse();
  const total=sorted.length,pages=Math.ceil(total/CFG.salesPageSize);
  if(UI.salesPage>=pages)UI.salesPage=Math.max(0,pages-1);
  const page=sorted.slice(UI.salesPage*CFG.salesPageSize,(UI.salesPage+1)*CFG.salesPageSize);

  const listEl=document.getElementById('salesList');
  if(!page.length){listEl.innerHTML=`<div class="empty-state"><i class="fas fa-chart-bar"></i><p>${q?'Sin resultados para tu búsqueda':'Sin ventas en este período'}</p></div>`;return;}
  listEl.innerHTML=page.map(s=>`
    <div class="sale-row${s.verified?' verified':''}">
      <div class="sale-main">
        <div class="sale-header"><span class="sale-badge">🧾</span><strong>${san(s.tableName)}</strong><span class="sale-items-count">${s.items.length} prod</span><span class="sale-date">${fmtDate(s.date)}</span></div>
        <div class="sale-products">${s.items.map(i=>`<span class="sale-product-tag">${i.qty}× ${san(i.name)}${i.note?` <em>(${san(i.note)})</em>`:''}</span>`).join('')}</div>
        ${s.discount>0?`<div class="sale-instructions" style="color:var(--green)"><i class="fas fa-tag"></i> Descuento ${s.discount}%</div>`:''}
        ${s.tip>0?`<div class="sale-instructions" style="color:var(--amber)"><i class="fas fa-hand-holding-heart"></i> Propina: ${fc(s.tip)}</div>`:''}
        ${s.instructions?`<div class="sale-instructions"><i class="fas fa-sticky-note"></i> ${san(s.instructions)}</div>`:''}
      </div>
      <div class="sale-actions">
        <span class="sale-method">${san(s.method)}</span>
        <span class="sale-amount">${fc(s.total)}</span>
        <button class="verify-btn ${s.verified?'verified-btn':'unverified-btn'}" onclick="toggleVerify('${s.id}')">${s.verified?'<i class="fas fa-check-circle"></i> Verificado':'<i class="fas fa-clock"></i> Verificar'}</button>
        <button class="btn-print-small" onclick="printReceipt('${s.id}')" title="Imprimir recibo"><i class="fas fa-print"></i></button>
        <button class="btn-annul" onclick="deleteSale('${s.id}')" title="Anular"><i class="fas fa-times"></i></button>
      </div>
    </div>`).join('');
  if(pages>1) listEl.innerHTML+=`<div class="pagination"><button class="page-btn" onclick="changeSalesPage(-1)" ${UI.salesPage===0?'disabled':''}>‹ Anterior</button><span class="page-info">${UI.salesPage+1}/${pages} (${total})</span><button class="page-btn" onclick="changeSalesPage(1)" ${UI.salesPage>=pages-1?'disabled':''}>Siguiente ›</button></div>`;
}

function changeSalesPage(delta){ UI.salesPage=Math.max(0,UI.salesPage+delta); renderSales(); document.getElementById('salesList').scrollIntoView({behavior:'smooth',block:'start'}); }
function searchSales(val){ UI.salesSearch=val; UI.salesPage=0; renderSales(); }
function onSalesFilterChange(val){ UI.salesFilter=val; UI.salesPage=0; renderSales(); }

function renderAdvancedStats(month, now){
  // Hora pico
  const hourly=Array(24).fill(0);
  month.forEach(s=>hourly[new Date(s.date).getHours()]+=s.total||0);
  const peakHour=hourly.indexOf(Math.max(...hourly));

  // Mesa top
  const tableRevenue={};
  month.forEach(s=>{tableRevenue[s.tableName]=(tableRevenue[s.tableName]||0)+(s.total||0);});
  const topTable=Object.entries(tableRevenue).sort((a,b)=>b[1]-a[1])[0];

  // Tendencia vs mes anterior
  const lastMonth=S.sales.filter(s=>{ const d=new Date(s.date); return d.getFullYear()===now.getFullYear()&&d.getMonth()===now.getMonth()-1; });
  const currTotal=sumK(month,'total'), prevTotal=sumK(lastMonth,'total');
  const trend=prevTotal>0?Math.round((currTotal-prevTotal)/prevTotal*100):0;

  const el=document.getElementById('advancedStats');
  if(!el)return;
  el.innerHTML=`
    <div class="adv-stat"><span>⏰ Hora pico</span><strong>${peakHour>0?peakHour+'h':'—'}</strong></div>
    <div class="adv-stat"><span>🏆 Mesa top</span><strong>${topTable?san(topTable[0]):'—'}</strong></div>
    <div class="adv-stat"><span>📈 vs mes ant.</span><strong style="color:${trend>=0?'var(--green)':'var(--red)'}">${prevTotal>0?(trend>0?'+':'')+trend+'%':'—'}</strong></div>
  `;
}

// ─── GRÁFICA ──────────────────────────────────────────
function renderSalesChart(filter,now){
  const canvas=document.getElementById('salesChartCanvas'); if(!canvas)return;
  let labels=[],values=[];
  if(filter==='today'){for(let h=0;h<=now.getHours();h++){labels.push(h+'h');values.push(S.sales.filter(s=>{const d=new Date(s.date);return sameDay(d,now)&&d.getHours()===h;}).reduce((a,b)=>a+(b.total||0),0));} while(values.length>1&&values[0]===0){labels.shift();values.shift();}}
  else if(filter==='week'){for(let d=6;d>=0;d--){const day=new Date(now);day.setDate(now.getDate()-d);labels.push(day.toLocaleDateString('es-CO',{weekday:'short'}));values.push(S.sales.filter(s=>sameDay(new Date(s.date),day)).reduce((a,b)=>a+(b.total||0),0));}}
  else{const days=filter==='month'?new Date(now.getFullYear(),now.getMonth()+1,0).getDate():30;for(let d=1;d<=days;d++){const dt=filter==='month'?new Date(now.getFullYear(),now.getMonth(),d):new Date(now.getTime()-((days-d)*86400000));labels.push(d.toString());values.push(S.sales.filter(s=>sameDay(new Date(s.date),dt)).reduce((a,b)=>a+(b.total||0),0));}}
  if(!values.some(v=>v>0)){document.getElementById('salesChart').style.display='none';return;}
  document.getElementById('salesChart').style.display='block';
  const W=canvas.offsetWidth||300,H=120,dpr=window.devicePixelRatio||1;
  canvas.width=W*dpr;canvas.height=H*dpr;canvas.style.width=W+'px';canvas.style.height=H+'px';
  const ctx=canvas.getContext('2d');ctx.scale(dpr,dpr);ctx.clearRect(0,0,W,H);
  const pad={l:8,r:8,t:16,b:22},colW=(W-pad.l-pad.r)/labels.length,bw=Math.max(3,colW-4),chartH=H-pad.t-pad.b,max=Math.max(...values);
  const amber='#e8a020',text3=document.body.classList.contains('light')?'#9a9490':'#6e6860';
  labels.forEach((lbl,i)=>{
    const x=pad.l+i*colW+colW/2,barH=max>0?(values[i]/max)*chartH:0,y=pad.t+chartH-barH;
    ctx.fillStyle=amber+'55';ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x-bw/2,y,bw,barH,[3,3,0,0]);else ctx.rect(x-bw/2,y,bw,barH);ctx.fill();
    if(values[i]>0){ctx.fillStyle=amber;ctx.font=`bold ${Math.max(8,Math.min(10,bw))}px sans-serif`;ctx.textAlign='center';ctx.fillText(values[i]>=1000?Math.round(values[i]/1000)+'k':values[i].toString(),x,y-3);}
    if(i%Math.ceil(labels.length/20)===0||i===labels.length-1){ctx.fillStyle=text3;ctx.font=`${Math.max(7,Math.min(9,colW-1))}px sans-serif`;ctx.textAlign='center';ctx.fillText(lbl,x,H-4);}
  });
}

// ─── EXPORTAR CSV ─────────────────────────────────────
function exportSalesCSV(){
  const filter=document.getElementById('salesFilter')?.value||'all';
  const data=S.sales.filter(s=>filterPeriod(new Date(s.date),new Date(),filter));
  if(!data.length){showToast('Sin ventas para exportar',true);return;}
  const rows=[['ID','Mesa','Fecha','Productos','Método','Subtotal','Descuento%','Descuento$','Propina','Total','Verificado']];
  data.forEach(s=>rows.push([s.id,s.tableName,new Date(s.date).toLocaleString('es-CO'),s.items.map(i=>`${i.qty}x ${i.name}`).join(' | '),s.method,s.subtotal||s.total,s.discount||0,s.discountAmt||0,s.tip||0,s.total,s.verified?'Sí':'No']));
  const csv=rows.map(r=>r.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n');
  const blob=new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8;'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=`ventas_pos_${new Date().toISOString().slice(0,10)}.csv`;a.click();URL.revokeObjectURL(url);
  showToast('📊 CSV exportado');
}

// ─── RESPALDO AUTOMÁTICO ──────────────────────────────
function checkAutoBackup(){
  const last=UI.lastBackupDate?new Date(UI.lastBackupDate):null;
  const now=new Date();
  if(!last||((now-last)/86400000)>=CFG.autoBackupDays){
    // Show notification instead of silent download — user decides
    setTimeout(()=>{
      const banner=document.getElementById('backupBanner');
      if(banner) banner.style.display='flex';
    },3000);
  }
}
function dismissBackupBanner(){
  const banner=document.getElementById('backupBanner');
  if(banner) banner.style.display='none';
  UI.lastBackupDate=new Date().toISOString(); saveLS('prefs');
}
function autoBackup(){
  dismissBackupBanner();
  manualBackup();
}
function manualBackup(){
  const data={date:new Date().toISOString(),sales:S.sales,inventory:S.inventory,expenses:S.expenses,menu:S.menu,movements:S.movements};
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=`backup_pos_${new Date().toISOString().slice(0,10)}.json`;a.click();URL.revokeObjectURL(url);
  UI.lastBackupDate=new Date().toISOString(); saveLS('prefs');
  showToast('💾 Respaldo descargado');
}

// ─── INVENTARIO ───────────────────────────────────────
function renderCriticalStockBanner(){
  const banner=document.getElementById('criticalStockBanner'); if(!banner)return;
  const critical=S.inventory.filter(i=>{const t=i.minStock>0?i.minStock:(i.initialStock*CFG.lowStockPct);return i.stock<=t&&i.stock>0;});
  const empty=S.inventory.filter(i=>i.stock<=0);
  if(!critical.length&&!empty.length){banner.style.display='none';return;}
  banner.style.display='flex';
  const msgs=[];
  if(empty.length)msgs.push(`<span style="color:var(--red)">⛔ Agotado: ${empty.map(i=>san(i.name)).join(', ')}</span>`);
  if(critical.length)msgs.push(`<span style="color:var(--yellow)">⚠ Stock bajo: ${critical.map(i=>san(i.name)).join(', ')}</span>`);
  banner.innerHTML=`<i class="fas fa-exclamation-triangle"></i><div>${msgs.join(' · ')}</div>`;
}

function calcDaysOfStock(){
  const result={},now=new Date(),sevenDays=new Date(now.getTime()-7*86400000);
  const recent=S.sales.filter(s=>new Date(s.date)>=sevenDays);
  const daily={};
  recent.forEach(s=>s.items.forEach(oi=>{const mi=S.menu.find(m=>m.id===oi.id);if(mi?.ingredients)mi.ingredients.forEach(ing=>{daily[ing.id]=(daily[ing.id]||0)+(ing.qty*oi.qty/7);});}));
  S.inventory.forEach(ing=>{if(daily[ing.id]>0)result[ing.id]=Math.floor(ing.stock/daily[ing.id]);});
  return result;
}

function renderInventory(){
  const grid=document.getElementById('inventoryGrid'); if(!grid)return;
  if(!S.inventory.length){grid.innerHTML=`<div class="empty-state" style="grid-column:1/-1"><i class="fas fa-box-open"></i><p>Sin ingredientes</p></div>`;return;}
  const daysStock=calcDaysOfStock();
  grid.innerHTML=S.inventory.map(ing=>{
    const threshold=ing.minStock>0?ing.minStock:(ing.initialStock*CFG.lowStockPct);
    const pct=ing.initialStock>0?Math.min(100,(ing.stock/ing.initialStock)*100):0;
    const used=Math.max(0,ing.initialStock-ing.stock);
    let sc='ok',bc='badge-ok',bt='OK';
    if(ing.stock<=0){sc='out-of-stock';bc='badge-empty';bt='Agotado';}
    else if(ing.stock<=threshold){sc='low-stock';bc='badge-low';bt='Stock bajo';}
    const days=daysStock[ing.id];
    const daysHtml=days!==undefined?`<div class="inv-days${days<=1?' inv-days-critical':days<=3?' inv-days-warn':''}">≈${days}d</div>`:'';
    const costHtml=ing.costPerUnit>0?`<div class="inv-cost">$${ing.costPerUnit.toFixed(1)}/${san(ing.unit)}</div>`:'';
    return`<div class="inv-card ${sc}">
      <div class="inv-card-header"><div class="inv-name">${san(ing.name)}</div>
        <div class="inv-card-actions">
          <button class="inv-action-btn" onclick="openEditIngredient('${ing.id}')" title="Editar"><i class="fas fa-edit"></i></button>
          <button class="inv-action-btn" onclick="openAdjustModal('${ing.id}')" title="Ajuste"><i class="fas fa-sliders-h"></i></button>
          <button class="inv-action-btn" onclick="openMovementsModal('${ing.id}')" title="Historial"><i class="fas fa-history"></i></button>
          <button class="inv-action-btn delete" onclick="deleteIngredient('${ing.id}')" title="Eliminar"><i class="fas fa-trash"></i></button>
        </div>
      </div>
      <div class="inv-bar-wrap"><div class="inv-bar${ing.stock<=0?' empty':ing.stock<=threshold?' low':''}" style="width:${pct}%"></div></div>
      <div class="inv-stats">
        <div><p>Disponible</p><strong>${ing.stock} ${san(ing.unit)}</strong></div>
        <div style="text-align:center">${daysHtml}</div>
        <div style="text-align:right"><p>Usado</p><strong>${used} ${san(ing.unit)}</strong></div>
      </div>
      ${costHtml}
      <span class="inv-stock-badge ${bc}">${bt}</span>
    </div>`;
  }).join('');
}

function openIngredientModal(){ document.getElementById('ingModalTitle').textContent='➕ Nuevo Ingrediente'; document.getElementById('ingModalSaveBtn').textContent='Guardar'; document.getElementById('ingStockLabel').textContent='Stock inicial'; document.getElementById('editIngId').value=''; ['ingName','ingStock','ingMinStock'].forEach(id=>document.getElementById(id).value=''); document.getElementById('ingUnit').value='g'; document.getElementById('newIngredientModal').classList.remove('hidden'); setTimeout(()=>document.getElementById('ingName').focus(),100); }
function openEditIngredient(id){ const ing=S.inventory.find(i=>i.id===id); if(!ing)return; document.getElementById('ingModalTitle').textContent='✏️ Editar Ingrediente'; document.getElementById('ingModalSaveBtn').textContent='Actualizar'; document.getElementById('ingStockLabel').textContent='Stock actual'; document.getElementById('editIngId').value=id; document.getElementById('ingName').value=ing.name; document.getElementById('ingUnit').value=ing.unit; document.getElementById('ingStock').value=ing.stock; document.getElementById('ingMinStock').value=ing.minStock||''; document.getElementById('newIngredientModal').classList.remove('hidden'); setTimeout(()=>document.getElementById('ingName').focus(),100); }
function closeIngredientModal(){ document.getElementById('newIngredientModal').classList.add('hidden'); }
async function saveIngredient(){
  const editId=document.getElementById('editIngId').value;
  const name=document.getElementById('ingName').value.trim().slice(0,100);
  const unit=document.getElementById('ingUnit').value;
  const stock=sanNum(document.getElementById('ingStock').value,0);
  const minStock=sanNum(document.getElementById('ingMinStock').value,0);
  if(!name){showToast('⚠ Ingresa el nombre',true);return;}
  if(editId){ const ing=S.inventory.find(i=>i.id===editId);if(!ing)return; const before=ing.stock; ing.name=name;ing.unit=unit;ing.stock=stock;ing.minStock=minStock; if(stock>ing.initialStock)ing.initialStock=stock; if(stock!==before)logMovement(ing.id,ing.name,'ajuste',Math.abs(stock-before),before,stock,'Edición manual'); saveLS('inventory');renderInventory();closeIngredientModal(); showToast(`✅ "${san(name)}" actualizado`); if(DB_ENABLED&&UI.dbOnline)try{await DB.upsertIngredient(ing);}catch(e){} }
  else{ const id=name.toLowerCase().replace(/\s+/g,'_').replace(/[^a-z0-9_]/g,'')+'_'+Date.now(); const ing={id,name,unit,stock,initialStock:stock,minStock,costPerUnit:0}; S.inventory.push(ing); logMovement(id,name,'compra',stock,0,stock,'Stock inicial'); saveLS('inventory');renderInventory();closeIngredientModal(); showToast(`✅ "${san(name)}" creado`); if(DB_ENABLED&&UI.dbOnline)try{await DB.upsertIngredient(ing);}catch(e){} }
}
async function deleteIngredient(id){ const ing=S.inventory.find(i=>i.id===id);if(!ing)return; const usedBy=S.menu.filter(m=>m.ingredients?.some(i=>i.id===id)).map(m=>m.name); if(usedBy.length){if(!confirm(`"${ing.name}" está en: ${usedBy.join(', ')}. ¿Eliminar?`))return;}else{if(!confirm(`¿Eliminar "${ing.name}"?`))return;} S.inventory=S.inventory.filter(i=>i.id!==id); saveLS('inventory');renderInventory(); showToast(`🗑 "${san(ing.name)}" eliminado`); if(DB_ENABLED&&UI.dbOnline)try{await DB.deleteIngredient(id);}catch(e){} }

// Conteo rápido
function openQuickCount(){
  const container=document.getElementById('quickCountRows');
  container.innerHTML=S.inventory.map((ing,i)=>`
    <div class="qc-row">
      <div class="qc-label"><span class="qc-name">${san(ing.name)}</span><span class="qc-current">Actual: ${ing.stock} ${san(ing.unit)}</span></div>
      <div class="qc-input-wrap">
        <input class="qc-input" type="number" inputmode="numeric" min="0" step="0.1" placeholder="${ing.stock}"
          data-id="${san(ing.id)}" data-unit="${san(ing.unit)}" data-before="${ing.stock}" id="qc_${san(ing.id)}"
          oninput="onQcInput(this)" onkeydown="onQcKey(event,${i})"/>
        <span class="qc-unit">${san(ing.unit)}</span>
        <span class="qc-diff" id="qcdiff_${san(ing.id)}"></span>
      </div>
    </div>`).join('');
  document.getElementById('quickCountModal').classList.remove('hidden');
  setTimeout(()=>{const f=container.querySelector('.qc-input');if(f)f.focus();},150);
}
function closeQuickCount(){ document.getElementById('quickCountModal').classList.add('hidden'); }
function onQcInput(input){ const val=sanNum(input.value,-1),before=parseFloat(input.dataset.before)||0; const el=document.getElementById('qcdiff_'+input.dataset.id); if(!el)return; if(val<0||input.value===''){el.textContent='';el.className='qc-diff';return;} const diff=val-before; el.textContent=diff>=0?`+${diff}`:`${diff}`; el.className='qc-diff '+(diff>0?'qc-plus':diff<0?'qc-minus':''); }
function onQcKey(e,idx){ if(e.key==='Enter'||e.key==='Tab'){e.preventDefault(); const inputs=document.querySelectorAll('.qc-input'); const next=inputs[idx+1]; if(next){next.focus();next.select();}else saveQuickCount();} }
function saveQuickCount(){
  const inputs=document.querySelectorAll('.qc-input'); let changed=0; const stockUpdates=[];
  inputs.forEach(input=>{ const val=sanNum(input.value,-1);if(val<0)return; const ing=S.inventory.find(i=>i.id===input.dataset.id);if(!ing)return; const before=ing.stock; if(val===before)return; const diff=val-before; ing.stock=val; if(val>ing.initialStock)ing.initialStock=val; logMovement(ing.id,ing.name,'conteo',Math.abs(diff),before,val,diff>=0?'Conteo: sobrante':'Conteo: merma'); stockUpdates.push({id:ing.id,stock:val}); changed++; });
  if(!changed){showToast('Sin cambios');closeQuickCount();return;}
  saveLS('inventory'); closeQuickCount(); renderInventory(); renderMenu(); renderCriticalStockBanner();
  showToast(`✅ Conteo: ${changed} ingrediente${changed!==1?'s':''} actualizados`);
  if(DB_ENABLED&&UI.dbOnline)DB.updateStocks(stockUpdates).catch(()=>{});
}

// Ajuste manual
function openAdjustModal(id){ const ing=S.inventory.find(i=>i.id===id);if(!ing)return; document.getElementById('adjustIngId').value=id; document.getElementById('adjustIngName').textContent=ing.name; document.getElementById('adjustIngCurrent').textContent=`${ing.stock} ${ing.unit}`; document.getElementById('adjustQty').value=''; document.getElementById('adjustReason').value='merma'; document.getElementById('adjustNote').value=''; document.getElementById('adjustModal').classList.remove('hidden'); setTimeout(()=>document.getElementById('adjustQty').focus(),100); }
function closeAdjustModal(){ document.getElementById('adjustModal').classList.add('hidden'); }
async function saveAdjust(){ const id=document.getElementById('adjustIngId').value; const ing=S.inventory.find(i=>i.id===id);if(!ing)return; const qty=sanNum(document.getElementById('adjustQty').value,0); const reason=document.getElementById('adjustReason').value; const note=document.getElementById('adjustNote').value.trim().slice(0,200); if(!qty||qty<=0){showToast('⚠ Cantidad inválida',true);return;} const before=ing.stock; const isAdd=['compra','devolucion'].includes(reason); ing.stock=Math.max(0,isAdd?ing.stock+qty:ing.stock-qty); if(ing.stock>ing.initialStock)ing.initialStock=ing.stock; logMovement(ing.id,ing.name,reason,qty,before,ing.stock,note||reason); saveLS('inventory');renderInventory();renderMenu();renderCriticalStockBanner();closeAdjustModal(); showToast(`✅ Ajuste: ${san(ing.name)}: ${before}→${ing.stock}`); if(DB_ENABLED&&UI.dbOnline)try{await DB.upsertIngredient(ing);}catch(e){} }

// Historial movimientos
function openMovementsModal(id){ const ing=S.inventory.find(i=>i.id===id);if(!ing)return; document.getElementById('movementsIngName').textContent=ing.name; const moves=S.movements.filter(m=>m.ingId===id).slice(0,50); const list=document.getElementById('movementsList'); const icons={venta:'🛒',compra:'📦',ajuste:'🔧',merma:'⬇️',conteo:'📋',devolucion:'↩️',regalo:'🎁'}; if(!moves.length){list.innerHTML='<div class="empty-state"><i class="fas fa-history"></i><p>Sin movimientos</p></div>';}else{list.innerHTML=moves.map(m=>`<div class="mov-row"><span class="mov-icon">${icons[m.type]||'•'}</span><div class="mov-info"><strong>${san(m.type)}</strong><span>${m.before}→${m.after} ${san(ing.unit)}${m.note?` · ${san(m.note)}`:''}</span></div><span class="mov-date">${fmtDate(m.date)}</span></div>`).join('');} document.getElementById('movementsModal').classList.remove('hidden'); }
function closeMovementsModal(){ document.getElementById('movementsModal').classList.add('hidden'); }

// ─── SISTEMA DE PROVEEDORES ──────────────────────────

function openSuppliersModal(){
  renderSuppliersList();
  document.getElementById('suppliersModal').classList.remove('hidden');
}
function closeSuppliersModal(){ document.getElementById('suppliersModal').classList.add('hidden'); }

function renderSuppliersList(){
  const list=document.getElementById('suppliersAdminList');
  if(!S.suppliers.length){
    list.innerHTML=`<div class="empty-state"><i class="fas fa-truck"></i><p>Sin proveedores registrados</p><p style="font-size:.75rem;color:var(--text-3)">Agrega uno para poder enviarle pedidos por WhatsApp</p></div>`;
    return;
  }
  list.innerHTML=S.suppliers.map(sup=>{
    const ings=S.inventory.filter(i=>i.supplierId===sup.id);
    return`<div class="supplier-card">
      <div class="supplier-card-header">
        <div class="supplier-card-info">
          <strong>${san(sup.name)}</strong>
          ${sup.phone?`<span class="supplier-phone"><i class="fas fa-whatsapp" style="color:#25d366"></i> ${san(sup.phone)}</span>`:''}
          ${sup.note?`<span class="supplier-note">${san(sup.note)}</span>`:''}
        </div>
        <div class="supplier-card-actions">
          <button class="inv-action-btn" onclick="openEditSupplier('${sup.id}')" title="Editar"><i class="fas fa-edit"></i></button>
          <button class="inv-action-btn delete" onclick="deleteSupplier('${sup.id}')" title="Eliminar"><i class="fas fa-trash"></i></button>
        </div>
      </div>
      <div class="supplier-ingredients">
        ${ings.length?ings.map(i=>`<span class="supplier-ing-tag">${san(i.name)}</span>`).join(''):'<span style="font-size:.7rem;color:var(--text-3)">Sin ingredientes asignados</span>'}
      </div>
      ${sup.phone?`<button class="btn-whatsapp-order" onclick="openOrderModal('${sup.id}')"><i class="fab fa-whatsapp"></i> Generar pedido por WhatsApp</button>`:'<p class="supplier-no-phone">Agrega un número para enviar pedidos</p>'}
    </div>`;
  }).join('');
}

function openAddSupplier(){
  document.getElementById('supplierModalTitle').textContent='➕ Nuevo Proveedor';
  document.getElementById('editSupplierId').value='';
  ['supplierName','supplierPhone','supplierNote'].forEach(id=>document.getElementById(id).value='');
  renderSupplierIngredients('');
  document.getElementById('supplierFormModal').classList.remove('hidden');
  setTimeout(()=>document.getElementById('supplierName').focus(),100);
}
function openEditSupplier(id){
  const sup=S.suppliers.find(s=>s.id===id); if(!sup)return;
  document.getElementById('supplierModalTitle').textContent='✏️ Editar Proveedor';
  document.getElementById('editSupplierId').value=id;
  document.getElementById('supplierName').value=sup.name;
  document.getElementById('supplierPhone').value=sup.phone||'';
  document.getElementById('supplierNote').value=sup.note||'';
  renderSupplierIngredients(id);
  document.getElementById('supplierFormModal').classList.remove('hidden');
  setTimeout(()=>document.getElementById('supplierName').focus(),100);
}
function closeSupplierFormModal(){ document.getElementById('supplierFormModal').classList.add('hidden'); }

function renderSupplierIngredients(supplierId){
  const container=document.getElementById('supplierIngredientsList');
  if(!S.inventory.length){container.innerHTML='<p style="font-size:.75rem;color:var(--text-3)">Sin ingredientes en inventario</p>';return;}
  container.innerHTML=S.inventory.map(ing=>{
    const checked=ing.supplierId===supplierId&&supplierId!=='';
    return`<label class="supplier-ing-check">
      <input type="checkbox" value="${san(ing.id)}" ${checked?'checked':''}/>
      <span>${san(ing.name)}</span>
      <small>${san(ing.unit)}</small>
    </label>`;
  }).join('');
}

function saveSupplier(){
  const editId=document.getElementById('editSupplierId').value;
  const name=document.getElementById('supplierName').value.trim().slice(0,100);
  const phone=document.getElementById('supplierPhone').value.trim().replace(/\s/g,'');
  const note=document.getElementById('supplierNote').value.trim().slice(0,200);
  if(!name){showToast('⚠ Ingresa el nombre del proveedor',true);return;}

  // Obtener ingredientes seleccionados
  const checked=[...document.querySelectorAll('#supplierIngredientsList input:checked')].map(i=>i.value);

  // Limpiar asignación previa de este proveedor
  const targetId=editId||('sup_'+Date.now());
  S.inventory.forEach(ing=>{ if(ing.supplierId===targetId) ing.supplierId=''; });
  // Asignar los seleccionados
  checked.forEach(ingId=>{ const ing=S.inventory.find(i=>i.id===ingId); if(ing) ing.supplierId=targetId; });

  if(editId){
    const sup=S.suppliers.find(s=>s.id===editId); if(!sup)return;
    sup.name=name; sup.phone=phone; sup.note=note;
    showToast(`✅ "${san(name)}" actualizado`);
  } else {
    S.suppliers.push({id:targetId,name,phone,note});
    showToast(`✅ Proveedor "${san(name)}" creado`);
  }
  saveLS('suppliers'); saveLS('inventory');
  closeSupplierFormModal(); renderSuppliersList();
  if(DB_ENABLED&&UI.dbOnline){const sup=S.suppliers.find(s=>s.id===targetId);if(sup)DB.upsertSupplier(sup).catch(()=>{});DB.updateStocks(S.inventory.filter(i=>checked.includes(i.id)||i.supplierId===targetId).map(i=>({id:i.id,stock:i.stock}))).catch(()=>{});}
}

function deleteSupplier(id){
  const sup=S.suppliers.find(s=>s.id===id); if(!sup)return;
  if(!confirm(`¿Eliminar el proveedor "${sup.name}"?
Los ingredientes asignados quedarán sin proveedor.`))return;
  S.inventory.forEach(ing=>{ if(ing.supplierId===id) ing.supplierId=''; });
  S.suppliers=S.suppliers.filter(s=>s.id!==id);
  saveLS('suppliers'); saveLS('inventory'); renderSuppliersList();
  showToast(`🗑 "${san(sup.name)}" eliminado`);
  if(DB_ENABLED&&UI.dbOnline) DB.deleteSupplier(id).catch(()=>{});
}

// ─── MODAL PEDIDO A PROVEEDOR ─────────────────────────

function openOrderModal(supplierId){
  const sup=S.suppliers.find(s=>s.id===supplierId); if(!sup)return;

  // Ingredientes de este proveedor
  const ings=S.inventory.filter(i=>i.supplierId===supplierId);
  if(!ings.length){showToast('⚠ Este proveedor no tiene ingredientes asignados',true);return;}

  const days=calcDaysOfStock();
  const sevenDays=new Date(new Date().getTime()-7*86400000);
  const recent=S.sales.filter(s=>new Date(s.date)>=sevenDays);

  document.getElementById('orderModalTitle').textContent=`Pedido para ${san(sup.name)}`;
  document.getElementById('orderModalPhone').textContent=sup.phone?`📱 ${sup.phone}`:'';

  // Calcular cantidad sugerida para cada ingrediente
  const rows=ings.map(ing=>{
    let dailyUse=0;
    recent.forEach(s=>s.items.forEach(oi=>{
      const mi=S.menu.find(m=>m.id===oi.id);
      if(mi?.ingredients){const x=mi.ingredients.find(y=>y.id===ing.id);if(x)dailyUse+=(x.qty*oi.qty/7);}
    }));
    const threshold=ing.minStock>0?ing.minStock:(ing.initialStock*CFG.lowStockPct);
    const isLow=ing.stock<=threshold||ing.stock<=0;
    const d=days[ing.id];
    const suggested=dailyUse>0?Math.ceil(dailyUse*7-ing.stock):Math.max(0,ing.initialStock-ing.stock);
    const urgency=ing.stock<=0?'🔴':d!==undefined&&d<=1?'🔴':d!==undefined&&d<=3?'🟡':isLow?'🟠':'';
    return{ing,suggested:Math.max(0,suggested),urgency,isLow,d};
  });

  document.getElementById('orderItemsList').innerHTML=rows.map(({ing,suggested,urgency,d})=>`
    <div class="order-item-row" id="orow_${san(ing.id)}">
      <label class="order-item-check">
        <input type="checkbox" id="ochk_${san(ing.id)}" ${suggested>0?'checked':''} onchange="toggleOrderRow('${san(ing.id)}')"/>
      </label>
      <div class="order-item-info">
        <span class="order-item-name">${urgency?urgency+' ':''}<strong>${san(ing.name)}</strong></span>
        <span class="order-item-stock">Stock: ${ing.stock} ${san(ing.unit)}${d!==undefined?` · ≈${d}d`:''}${ing.costPerUnit>0?` · $${ing.costPerUnit}/${ing.unit}`:''}</span>
      </div>
      <div class="order-item-qty-wrap">
        <input class="order-item-qty" type="number" inputmode="decimal" min="0" step="0.1"
          id="oqty_${san(ing.id)}" value="${suggested||''}" placeholder="Cant."
          onchange="updateOrderPreview()"/>
        <span class="order-item-unit">${san(ing.unit)}</span>
      </div>
    </div>`).join('');

  document.getElementById('orderNote').value='';
  document.getElementById('orderSupplierId').value=supplierId;
  updateOrderPreview();
  document.getElementById('orderModal').classList.remove('hidden');
}
function closeOrderModal(){ document.getElementById('orderModal').classList.add('hidden'); }

function toggleOrderRow(ingId){
  const chk=document.getElementById('ochk_'+ingId);
  const row=document.getElementById('orow_'+ingId);
  if(row) row.style.opacity=chk.checked?'1':'0.4';
  updateOrderPreview();
}

function updateOrderPreview(){
  const supplierId=document.getElementById('orderSupplierId').value;
  const sup=S.suppliers.find(s=>s.id===supplierId); if(!sup)return;
  const lines=buildOrderLines();
  const note=document.getElementById('orderNote').value.trim();
  const preview=buildWhatsAppMessage(sup,lines,note);
  document.getElementById('orderPreview').textContent=preview;

  // Calcular costo estimado total
  let totalEst=0;
  lines.forEach(({ing,qty})=>{ if(ing.costPerUnit>0) totalEst+=ing.costPerUnit*qty; });
  const costEl=document.getElementById('orderCostEstimate');
  if(costEl) costEl.textContent=totalEst>0?`Costo estimado: ${fc(totalEst)}`:'';
}

function buildOrderLines(){
  const lines=[];
  document.querySelectorAll('#orderItemsList .order-item-row').forEach(row=>{
    const ingId=row.id.replace('orow_','');
    const chk=document.getElementById('ochk_'+ingId);
    const qtyInput=document.getElementById('oqty_'+ingId);
    if(!chk?.checked) return;
    const qty=sanNum(qtyInput?.value,0);
    if(qty<=0) return;
    const ing=S.inventory.find(i=>i.id===ingId);
    if(ing) lines.push({ing,qty});
  });
  return lines;
}

function buildWhatsAppMessage(sup,lines,note){
  if(!lines.length) return '(Selecciona al menos un ingrediente con cantidad)';
  const now=new Date();
  const fecha=now.toLocaleDateString('es-CO',{weekday:'long',day:'numeric',month:'long'});
  let msg=`🍔 *Mi POS — Pedido*
📅 ${fecha}

`;
  msg+=`Hola ${sup.name}, por favor necesitamos:

`;
  lines.forEach(({ing,qty})=>{
    const costStr=ing.costPerUnit>0?` _(≈${fc(ing.costPerUnit*qty)})_`:'';
    msg+=`• *${qty} ${ing.unit}* de ${ing.name}${costStr}
`;
  });
  if(note){ msg+=`
📝 _${note}_`; }
  msg+=`

¡Gracias! 🙏`;
  return msg;
}

function sendWhatsApp(){
  const supplierId=document.getElementById('orderSupplierId').value;
  const sup=S.suppliers.find(s=>s.id===supplierId); if(!sup)return;
  const lines=buildOrderLines();
  if(!lines.length){showToast('⚠ Selecciona al menos un producto con cantidad',true);return;}
  // Validate phone number
  const rawPhone=sup.phone.replace(/[^0-9]/g,'');
  if(rawPhone.length<7){showToast('⚠ El número de WhatsApp del proveedor no es válido. Edítalo primero.',true);return;}
  const note=document.getElementById('orderNote').value.trim();
  const msg=buildWhatsAppMessage(sup,lines,note);
  // Build international number — Colombia: 57 + 10-digit mobile
  let intlPhone=rawPhone;
  if(!rawPhone.startsWith('57')&&rawPhone.length===10) intlPhone='57'+rawPhone;
  else if(!rawPhone.startsWith('57')&&rawPhone.length<10) intlPhone='57'+rawPhone;
  const url=`https://wa.me/${intlPhone}?text=${encodeURIComponent(msg)}`;
  window.open(url,'_blank');
  showToast(`📲 Abriendo WhatsApp con ${san(sup.name)}`);

  // Registrar en historial de movimientos como referencia
  lines.forEach(({ing,qty})=>{
    logMovement(ing.id,ing.name,'ajuste',0,ing.stock,ing.stock,`Pedido enviado a ${sup.name}: ${qty} ${ing.unit}`);
  });
}

function copyOrderText(){
  const text=document.getElementById('orderPreview').textContent;
  if(!text||text.startsWith('('))return;
  navigator.clipboard.writeText(text).then(()=>showToast('📋 Mensaje copiado')).catch(()=>showToast('⚠ No se pudo copiar',true));
}

// Sugerencias (modal antiguo redirige a proveedores ahora)
function openSuggestionsModal(){ openSuppliersModal(); }
function closeSuggestionsModal(){ closeSuppliersModal(); }

// Rentabilidad
function openProfitabilityModal(){
  const list=document.getElementById('profitList');
  const items=S.menu.map(item=>{ const cost=item.ingredients?.reduce((t,ing)=>{const inv=S.inventory.find(i=>i.id===ing.id);return t+(inv?.costPerUnit>0?inv.costPerUnit*ing.qty:0);},0)||0; const margin=cost>0?((item.price-cost)/item.price)*100:null; return{...item,cost,margin};}).sort((a,b)=>(b.margin??-1)-(a.margin??-1));
  list.innerHTML=items.map(item=>{ const hasCost=item.cost>0; const mc=!hasCost?'var(--text-3)':item.margin>60?'var(--green)':item.margin>40?'var(--yellow)':'var(--red)'; return`<div class="profit-row"><div class="profit-info"><span class="profit-emoji">${item.emoji||'🍔'}</span><div><strong>${san(item.name)}</strong><small>${san(item.category)}</small></div></div><div class="profit-numbers"><span>Precio: ${fc(item.price)}</span><span>Costo: ${hasCost?fc(item.cost):'sin datos'}</span><strong style="color:${mc}">${hasCost?`Margen: ${item.margin.toFixed(1)}%`:'—'}</strong></div></div>`;}).join('');
  document.getElementById('profitabilityModal').classList.remove('hidden');
}
function closeProfitabilityModal(){ document.getElementById('profitabilityModal').classList.add('hidden'); }

// Checklist apertura
function checkOpeningAlert(){ const critical=S.inventory.filter(i=>i.stock<=0); const low=S.inventory.filter(i=>{const t=i.minStock>0?i.minStock:(i.initialStock*CFG.lowStockPct);return i.stock>0&&i.stock<=t;}); if(!critical.length&&!low.length)return; let msg='📋 APERTURA — '; if(critical.length)msg+=`Agotados: ${critical.map(i=>i.name).join(', ')}. `; if(low.length)msg+=`Stock bajo: ${low.map(i=>i.name).join(', ')}.`; showToast(msg,true,8000); }

// ─── COMPRAS ─────────────────────────────────────────
function openPurchaseModal(){ if(!S.inventory.length){showToast('⚠ Agrega ingredientes primero',true);return;} const sel=document.getElementById('purchaseItem'); sel.innerHTML=S.inventory.map(i=>`<option value="${san(i.id)}">${san(i.name)} (${san(i.unit)})</option>`).join(''); sel.onchange=updatePurchaseUnit;updatePurchaseUnit(); ['purchaseQty','purchaseCost','purchaseNote'].forEach(id=>document.getElementById(id).value=''); document.getElementById('purchaseModal').classList.remove('hidden'); setTimeout(()=>document.getElementById('purchaseQty').focus(),100); }
function updatePurchaseUnit(){ const ing=S.inventory.find(i=>i.id===document.getElementById('purchaseItem').value); document.getElementById('purchaseUnit').textContent=ing?.unit||''; const cpuEl=document.getElementById('purchaseCPU'); if(cpuEl)cpuEl.textContent=ing?.costPerUnit>0?`Último: $${ing.costPerUnit.toFixed(2)}/${ing.unit}`:''; }
function closePurchaseModal(){ document.getElementById('purchaseModal').classList.add('hidden'); }
async function savePurchase(){ const ingId=document.getElementById('purchaseItem').value; const qty=sanNum(document.getElementById('purchaseQty').value,0); const cost=sanNum(document.getElementById('purchaseCost').value,0); const note=document.getElementById('purchaseNote').value.trim().slice(0,200); if(!qty||qty<=0){showToast('⚠ Cantidad inválida',true);return;} const ing=S.inventory.find(i=>i.id===ingId);if(!ing)return; const before=ing.stock; ing.stock+=qty;if(ing.stock>ing.initialStock)ing.initialStock=ing.stock; if(cost>0){const cpu=cost/qty;ing.costPerUnit=ing.costPerUnit>0?Math.round((ing.costPerUnit+cpu)/2*100)/100:Math.round(cpu*100)/100;} logMovement(ing.id,ing.name,'compra',qty,before,ing.stock,note||'Compra'); const expense={id:uuid(),ingId,ingName:ing.name,unit:ing.unit,qty,cost,note,date:new Date().toISOString()}; S.expenses.push(expense); saveLS('inventory');saveLS('expenses'); renderInventory();renderExpenses();renderCriticalStockBanner();closePurchaseModal(); showToast(`✅ +${qty} ${san(ing.unit)} de ${san(ing.name)}`); if(DB_ENABLED&&UI.dbOnline)try{await Promise.all([DB.upsertIngredient(ing),DB.insertExpense(expense)]);}catch(e){} }

// ─── GASTOS ───────────────────────────────────────────
function renderExpenses(){
  const filter=document.getElementById('expenseFilter')?.value||'today';
  const now=new Date();
  const filtered=S.expenses.filter(e=>filterPeriod(new Date(e.date),now,filter));
  const today=S.expenses.filter(e=>sameDay(new Date(e.date),now));
  const week=S.expenses.filter(e=>thisWeek(new Date(e.date),now));
  const month=S.expenses.filter(e=>sameMonth(new Date(e.date),now));
  document.getElementById('expenseDay').textContent=fc(sumK(today,'cost'));
  document.getElementById('expenseWeek').textContent=fc(sumK(week,'cost'));
  document.getElementById('expenseMonth').textContent=fc(sumK(month,'cost'));
  const sf=S.sales.filter(s=>filterPeriod(new Date(s.date),now,filter));
  const net=sumK(sf,'total')-sumK(filtered,'cost');
  const el=document.getElementById('netProfitDisplay');
  if(el){el.textContent=fc(net);el.style.color=net>=0?'var(--green)':'var(--red)';}
  const listEl=document.getElementById('expenseList');
  if(!filtered.length){listEl.innerHTML=`<div class="empty-state"><i class="fas fa-receipt"></i><p>Sin compras en este período</p></div>`;return;}
  listEl.innerHTML=[...filtered].reverse().map(e=>`<div class="expense-row"><div class="expense-badge">🛒</div><div class="expense-info"><strong>${san(e.ingName)} — ${e.qty} ${san(e.unit)}</strong><small>${e.note?san(e.note)+' · ':''}${fmtDate(e.date)}</small></div><span class="expense-amount">${e.cost>0?fc(e.cost):'—'}</span></div>`).join('');
}

// ─── ADMIN MENÚ ───────────────────────────────────────
function renderMenuAdmin(){
  const cats=['Todos',...new Set(S.menu.map(p=>p.category))];
  document.getElementById('menuAdminFilters').innerHTML=cats.map(c=>`<button class="cat-btn${c===UI.menuAdminFilter?' active':''}" onclick="setMenuAdminFilter('${san(c)}')">${san(c)}</button>`).join('');
  const items=UI.menuAdminFilter==='Todos'?S.menu:S.menu.filter(p=>p.category===UI.menuAdminFilter);
  const grid=document.getElementById('menuAdminGrid');
  if(!items.length){grid.innerHTML=`<div class="empty-state" style="grid-column:1/-1"><i class="fas fa-hamburger"></i><p>Sin productos</p></div>`;return;}
  grid.innerHTML=items.map(item=>{
    const img=_imgCache[item.id];
    const media=img?`<div class="admin-card-img"><img src="${img}" alt="${san(item.name)}" loading="lazy"/></div>`:`<div class="admin-card-emoji">${item.emoji||'🍔'}</div>`;
    const cost=item.ingredients?.reduce((t,ing)=>{const inv=S.inventory.find(i=>i.id===ing.id);return t+(inv?.costPerUnit>0?inv.costPerUnit*ing.qty:0);},0)||0;
    const margin=cost>0?((item.price-cost)/item.price*100).toFixed(0):null;
    const marginHtml=margin?`<div class="admin-card-margin" style="color:${margin>60?'var(--green)':margin>40?'var(--yellow)':'var(--red)'}">Margen: ${margin}%</div>`:'';
    const ings=item.ingredients?.length?`<div class="admin-card-ing">${item.ingredients.map(i=>{const inv=S.inventory.find(x=>x.id===i.id);return`<span>${inv?san(inv.name):san(i.id)}: ${i.qty}${inv?' '+san(inv.unit):''}</span>`;}).join('')}</div>`:'';
    return`<div class="admin-product-card">${media}<div class="admin-card-body"><div class="admin-card-cat">${san(item.category)}</div><div class="admin-card-name">${san(item.name)}</div>${item.description?`<div class="admin-card-desc">${san(item.description)}</div>`:''}<div class="admin-card-price">${fc(item.price)}</div>${marginHtml}${ings}</div><div class="admin-card-actions"><button class="admin-btn-edit" onclick="openEditProduct('${san(item.id)}')"><i class="fas fa-edit"></i> Editar</button><button class="admin-btn-delete" onclick="deleteProduct('${san(item.id)}')"><i class="fas fa-trash"></i></button></div></div>`;
  }).join('');
}
function setMenuAdminFilter(cat){UI.menuAdminFilter=cat;renderMenuAdmin();}

function openProductModal(){ UI.tempImageBase64=null;UI.tempIngredients=[]; document.getElementById('editProductId').value=''; document.getElementById('productModalTitle').textContent='➕ Nuevo Producto'; ['productName','productEmoji','productPrice','productDescription'].forEach(id=>document.getElementById(id).value=''); document.getElementById('productCategory').value='Hamburguesas'; resetProductImageUI();renderIngredientRows(); document.getElementById('productModal').classList.remove('hidden'); setTimeout(()=>document.getElementById('productName').focus(),100); }
async function openEditProduct(id){ const item=S.menu.find(p=>p.id===id);if(!item)return; UI.tempImageBase64=_imgCache[id]||null; UI.tempIngredients=JSON.parse(JSON.stringify(item.ingredients||[])); document.getElementById('editProductId').value=id; document.getElementById('productModalTitle').textContent='✏️ Editar Producto'; document.getElementById('productName').value=item.name; document.getElementById('productCategory').value=item.category; document.getElementById('productEmoji').value=item.emoji||''; document.getElementById('productPrice').value=item.price; document.getElementById('productDescription').value=item.description||''; if(UI.tempImageBase64){document.getElementById('productImgPreview').src=UI.tempImageBase64;document.getElementById('productImgPreview').style.display='block';document.getElementById('productImgPlaceholder').style.display='none';document.getElementById('btnRemoveImg').classList.remove('hidden');}else{resetProductImageUI();} renderIngredientRows(); document.getElementById('productModal').classList.remove('hidden'); setTimeout(()=>document.getElementById('productName').focus(),100); }
function resetProductImageUI(){ document.getElementById('productImgPreview').style.display='none';document.getElementById('productImgPreview').src='';document.getElementById('productImgPlaceholder').style.display='flex';document.getElementById('btnRemoveImg').classList.add('hidden');document.getElementById('productImgFile').value=''; }
function closeProductModal(){ document.getElementById('productModal').classList.add('hidden'); UI.tempImageBase64=null;UI.tempIngredients=[]; }
function onProductImageChosen(event){ const file=event.target.files[0];if(!file)return; const reader=new FileReader(); reader.onload=e=>{const img=new Image();img.onload=()=>{const canvas=document.createElement('canvas'),MAX=400;let w=img.width,h=img.height;if(w>h){if(w>MAX){h=h*MAX/w;w=MAX;}}else{if(h>MAX){w=w*MAX/h;h=MAX;}}canvas.width=w;canvas.height=h;canvas.getContext('2d').drawImage(img,0,0,w,h);UI.tempImageBase64=canvas.toDataURL('image/jpeg',0.75);document.getElementById('productImgPreview').src=UI.tempImageBase64;document.getElementById('productImgPreview').style.display='block';document.getElementById('productImgPlaceholder').style.display='none';document.getElementById('btnRemoveImg').classList.remove('hidden');};img.src=e.target.result;}; reader.readAsDataURL(file); }
function removeProductImage(e){ if(e)e.stopPropagation(); UI.tempImageBase64=null;resetProductImageUI(); }
function renderIngredientRows(){ const container=document.getElementById('ingredientRows'); if(!UI.tempIngredients.length){container.innerHTML='<p class="ing-empty-hint">Sin ingredientes vinculados</p>';return;} container.innerHTML=UI.tempIngredients.map((_,idx)=>{const row=UI.tempIngredients[idx];const options=S.inventory.map(i=>`<option value="${san(i.id)}"${row.id===i.id?' selected':''}>${san(i.name)} (${san(i.unit)})</option>`).join('');const unit=S.inventory.find(i=>i.id===row.id)?.unit||'';return`<div class="ingredient-row"><select onchange="updateIngRow(${idx},'id',this.value)">${options}</select><input class="ing-qty-input" type="number" inputmode="decimal" min="0.1" step="0.1" value="${row.qty||1}" onchange="updateIngRow(${idx},'qty',parseFloat(this.value)||1)"/><span class="ing-unit-label" id="ing-unit-${idx}">${san(unit)}</span><button class="ing-remove-btn" onclick="removeIngRow(${idx})"><i class="fas fa-times"></i></button></div>`;}).join(''); }
function addIngredientRow(){ if(!S.inventory.length){showToast('⚠ Agrega ingredientes primero',true);return;} UI.tempIngredients.push({id:S.inventory[0].id,qty:1});renderIngredientRows(); }
function updateIngRow(idx,field,value){ UI.tempIngredients[idx][field]=value; if(field==='id'){const u=S.inventory.find(i=>i.id===value)?.unit||'';const el=document.getElementById(`ing-unit-${idx}`);if(el)el.textContent=u;} }
function removeIngRow(idx){ UI.tempIngredients.splice(idx,1);renderIngredientRows(); }
async function saveProduct(){ const name=document.getElementById('productName').value.trim().slice(0,100); const cat=document.getElementById('productCategory').value; const emoji=document.getElementById('productEmoji').value.trim()||'🍔'; const price=sanNum(document.getElementById('productPrice').value,0); const desc=document.getElementById('productDescription').value.trim().slice(0,300); const editId=document.getElementById('editProductId').value; if(!name){showToast('⚠ Ingresa el nombre',true);return;} if(!price||price<=0){showToast('⚠ Precio inválido',true);return;} const ingredients=UI.tempIngredients.filter(i=>i.qty>0); if(editId){const idx=S.menu.findIndex(p=>p.id===editId);if(idx!==-1)S.menu[idx]={...S.menu[idx],name,category:cat,emoji,price,description:desc,ingredients};if(UI.tempImageBase64){_imgCache[editId]=UI.tempImageBase64;await saveImage(editId,UI.tempImageBase64);}else{delete _imgCache[editId];await deleteImage(editId);}showToast(`✅ "${san(name)}" actualizado`);}else{const newId=name.toLowerCase().replace(/\s+/g,'_').replace(/[^a-z0-9_]/g,'')+'_'+Date.now();S.menu.push({id:newId,category:cat,name,price,emoji,description:desc,ingredients});if(UI.tempImageBase64){_imgCache[newId]=UI.tempImageBase64;await saveImage(newId,UI.tempImageBase64);}showToast(`✅ "${san(name)}" agregado`);} saveLS('menu');renderCategoryFilters();renderMenu();renderMenuAdmin();closeProductModal(); }
async function deleteProduct(id){ const item=S.menu.find(p=>p.id===id);if(!item)return; if(!confirm(`¿Eliminar "${item.name}"?`))return; S.menu=S.menu.filter(p=>p.id!==id);delete _imgCache[id];await deleteImage(id); saveLS('menu');renderCategoryFilters();renderMenu();renderMenuAdmin(); showToast(`🗑 "${san(item.name)}" eliminado`); }

// ─── TURNO ────────────────────────────────────────────
function openShiftModal(){ if(S.shift){const ss=S.sales.filter(s=>new Date(s.date)>=new Date(S.shift.startTime));const tot=sumK(ss,'total');const methods=['efectivo','tarjeta','transferencia'].map(m=>{const ms=ss.filter(s=>s.method===m);const mt=sumK(ms,'total');return ms.length?`<div class="shift-method-row"><span>${m}</span><strong>${fc(mt)}</strong></div>`:''}).join('');document.getElementById('shiftContent').innerHTML=`<div class="shift-active"><div class="shift-stat"><span>Inicio</span><strong>${new Date(S.shift.startTime).toLocaleTimeString('es-CO',{hour:'2-digit',minute:'2-digit'})}</strong></div><div class="shift-stat"><span>Pedidos</span><strong>${ss.length}</strong></div><div class="shift-stat accent"><span>Total recaudado</span><strong>${fc(tot)}</strong></div>${methods?`<div class="shift-methods">${methods}</div>`:''}</div>`;document.getElementById('shiftBtnOpen').style.display='none';document.getElementById('shiftBtnClose').style.display='flex';}else{document.getElementById('shiftContent').innerHTML=`<p style="color:var(--text-2);font-size:.85rem;text-align:center">Inicia un turno para el corte de caja.</p>`;document.getElementById('shiftBtnOpen').style.display='flex';document.getElementById('shiftBtnClose').style.display='none';}document.getElementById('shiftModal').classList.remove('hidden'); }
function closeShiftModal(){ document.getElementById('shiftModal').classList.add('hidden'); }
function openShift(){ S.shift={startTime:new Date().toISOString()};saveLS('prefs');updateShiftBadge();closeShiftModal();showToast('🟢 Turno iniciado'); }
function closeShift(){
  if(!confirm('¿Cerrar el turno actual?'))return;
  const ss=S.sales.filter(s=>new Date(s.date)>=new Date(S.shift.startTime));
  const tot=sumK(ss,'total');
  const lines=['efectivo','tarjeta','transferencia'].map(m=>{const ms=ss.filter(s=>s.method===m);if(!ms.length)return'';return`${m.toUpperCase()}: ${fc(sumK(ms,'total'))} (${ms.length} pedidos)`;}).filter(Boolean).join('\n');
  // Imprimir corte
  _doPrint(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Corte de Caja</title><style>body{font-family:monospace;font-size:13px;width:300px;margin:0 auto;padding:12px}h2{text-align:center}hr{border:none;border-top:1px dashed #000;margin:8px 0}pre{white-space:pre-wrap}</style></head><body><h2>🧾 CORTE DE CAJA</h2><p>Mi POS</p><hr><p>Inicio: ${new Date(S.shift.startTime).toLocaleString('es-CO')}</p><p>Cierre: ${new Date().toLocaleString('es-CO')}</p><p>Pedidos: ${ss.length}</p><hr><pre>${lines}</pre><hr><strong>TOTAL: ${fc(tot)}</strong><script>window.onload=()=>{window.print();setTimeout(()=>window.close(),500);}<\/script></body></html>`);
  S.shift=null;saveLS('prefs');updateShiftBadge();closeShiftModal();showToast('🔴 Turno cerrado');
}
function updateShiftBadge(){ const b=document.getElementById('shiftBadge');if(!b)return; b.style.background=S.shift?'var(--green)':'var(--red)'; b.title=S.shift?`Turno desde ${new Date(S.shift.startTime).toLocaleTimeString('es-CO',{hour:'2-digit',minute:'2-digit'})}`:'Sin turno'; }

// ─── ATAJOS DE TECLADO ────────────────────────────────
document.addEventListener('keydown',e=>{
  if(['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)){if(e.key==='Escape')closeAllModals();return;}
  if(e.key==='Escape'){closeAllModals();return;}
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  const ordActive=document.getElementById('section-orders')?.classList.contains('active');
  if(!ordActive)return;
  if(e.key>='1'&&e.key<='8'){const i=parseInt(e.key)-1;selectTable(TABLES[i].v,TABLES[i].l);}
  if(e.key==='Enter'){const ord=S.orders[S.currentTable]||[];if(ord.length)openCloseAccount();}
  if(e.key==='k'||e.key==='K'){openKitchenView();}
});

function closeAllModals(){ ['passwordModal','noteModal','closeAccountModal','discountModal','shiftModal','quickCountModal','adjustModal','movementsModal','suggestionsModal','profitabilityModal','productModal','purchaseModal','newIngredientModal','kitchenModal','roleModal','suppliersModal','supplierFormModal','orderModal','confirmDeleteModal'].forEach(id=>{ const el=document.getElementById(id); if(el)el.classList.add('hidden'); }); UI.pendingSection=null; }
document.querySelectorAll('.modal-overlay').forEach(o=>{ o.addEventListener('click',e=>{if(e.target===o)closeAllModals();}); });

window.addEventListener('resize',()=>{ if(document.getElementById('section-sales')?.classList.contains('active')) renderSalesChart(document.getElementById('salesFilter')?.value||'today',new Date()); });

document.addEventListener('DOMContentLoaded',init);
