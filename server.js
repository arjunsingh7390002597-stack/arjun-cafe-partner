
const express = require("express");
const { Pool } = require("pg");
const path = require("path");
const app = express();
app.use(express.json({limit:"2mb"}));
// Allow the installed HTML-to-App build (and the Cloudflare-hosted dashboard) to use this Railway API.
app.use((req,res,next)=>{
 res.setHeader("Access-Control-Allow-Origin","*");
 res.setHeader("Access-Control-Allow-Methods","GET,POST,PUT,PATCH,DELETE,OPTIONS");
 res.setHeader("Access-Control-Allow-Headers","Content-Type,X-Public-App-ID");
 if(req.method==="OPTIONS") return res.sendStatus(204);
 next();
});
app.use(express.static(path.join(__dirname,"public")));
const pool = process.env.DATABASE_URL ? new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL.includes("railway") ? { rejectUnauthorized:false } : undefined
}) : null;
let mem = {
  settings:{appName:"ARJUN CAFE PARTNER",logo:"",online:false},
  menu:[
    {id:"m1",name:"Chai",price:7,available:true},
    {id:"m2",name:"Special Chai",price:10,available:true},
    {id:"m3",name:"Tandoori Chai",price:15,available:true},
    {id:"m4",name:"Veg Momos (6 pcs)",price:20,available:true},
    {id:"m5",name:"Kurkure Momos (6 pcs)",price:30,available:true},
    {id:"m6",name:"Chowmein Half",price:30,available:true},
    {id:"m7",name:"Chowmein Full",price:50,available:true},
    {id:"m8",name:"Maggi Half",price:30,available:true},
    {id:"m9",name:"Pasta Half",price:30,available:true},
    {id:"m10",name:"Fried Rice Half",price:30,available:true}
  ],orders:[]
};
async function init(){
 if(!pool) return;
 await pool.query(`CREATE TABLE IF NOT EXISTS cafe_settings (id INT PRIMARY KEY DEFAULT 1, data JSONB NOT NULL)`);
 await pool.query(`CREATE TABLE IF NOT EXISTS cafe_menu (id TEXT PRIMARY KEY, data JSONB NOT NULL)`);
 await pool.query(`CREATE TABLE IF NOT EXISTS cafe_orders (id TEXT PRIMARY KEY, data JSONB NOT NULL, created_at TIMESTAMPTZ DEFAULT NOW())`);
 const s=await pool.query("SELECT data FROM cafe_settings WHERE id=1");
 if(!s.rowCount) await pool.query("INSERT INTO cafe_settings(id,data) VALUES(1,$1)",[mem.settings]);
 const m=await pool.query("SELECT count(*)::int n FROM cafe_menu");
 if(!m.rows[0].n) for(const x of mem.menu) await pool.query("INSERT INTO cafe_menu(id,data) VALUES($1,$2)",[x.id,x]);
}
async function settings(){if(!pool)return mem.settings;const r=await pool.query("SELECT data FROM cafe_settings WHERE id=1");return r.rows[0]?.data||mem.settings}
async function saveSettings(v){mem.settings=v;if(pool)await pool.query("INSERT INTO cafe_settings(id,data) VALUES(1,$1) ON CONFLICT(id) DO UPDATE SET data=$1",[v]);return v}
async function menu(){if(!pool)return mem.menu;const r=await pool.query("SELECT data FROM cafe_menu ORDER BY id");return r.rows.map(x=>x.data)}
async function orders(){if(!pool)return mem.orders;const r=await pool.query("SELECT data FROM cafe_orders ORDER BY created_at DESC LIMIT 500");return r.rows.map(x=>x.data)}
async function saveMenuItem(x){if(!pool){const i=mem.menu.findIndex(y=>y.id===x.id);if(i<0)mem.menu.push(x);else mem.menu[i]=x;return x;}await pool.query("INSERT INTO cafe_menu(id,data) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET data=$2",[x.id,x]);return x}
async function deleteMenuItem(id){if(!pool)mem.menu=mem.menu.filter(x=>x.id!==id);else await pool.query("DELETE FROM cafe_menu WHERE id=$1",[id])}
async function saveOrder(x){if(!pool)mem.orders.unshift(x);else await pool.query("INSERT INTO cafe_orders(id,data) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET data=$2",[x.id,x]);return x}
app.get("/api/health",(q,s)=>s.json({ok:true,storage:pool?"postgres":"temporary-memory"}));
app.get("/api/settings",async(q,s)=>s.json(await settings()));
app.put("/api/settings",async(q,s)=>s.json(await saveSettings({...await settings(),...q.body})));
// Compatibility endpoint used by the already-installed Cloudflare Partner App ON/OFF button.
app.post("/api/store/status",async(q,s)=>{
 const body=q.body||{};
 const online=body.online===true||body.is_open===true;
 const current=await settings();
 const updated=await saveSettings({...current,online});
 s.json({ok:true,online:updated.online});
});
app.get("/api/menu",async(q,s)=>s.json(await menu()));
app.post("/api/menu",async(q,s)=>{const x={id:q.body.id||("m"+Date.now()),name:String(q.body.name||"").trim(),price:Number(q.body.price),available:q.body.available!==false};if(!x.name||!Number.isFinite(x.price)||x.price<0)return s.status(400).json({error:"नाम और सही रेट लिखें"});await saveMenuItem(x);s.json(x)});
app.delete("/api/menu/:id",async(q,s)=>{await deleteMenuItem(q.params.id);s.json({ok:true})});
// Compatibility routes for the already-installed legacy Partner App menu editor.
app.put("/api/menu/:id",async(q,s)=>{const x={...q.body,id:q.params.id,name:String(q.body.name||"").trim(),price:Number(q.body.price),available:q.body.available!==false};if(!x.name||!Number.isFinite(x.price)||x.price<0)return s.status(400).json({error:"नाम और सही रेट लिखें"});await saveMenuItem(x);s.json(x)});
app.patch("/api/menu/:id",async(q,s)=>{const current=(await menu()).find(x=>x.id===q.params.id);if(!current)return s.status(404).json({error:"Menu item not found"});const body=q.body||{};const x={...current,...body,id:q.params.id};if(body.price!==undefined)x.price=Number(body.price);if(body.name!==undefined)x.name=String(body.name).trim();if(!x.name||!Number.isFinite(Number(x.price))||Number(x.price)<0)return s.status(400).json({error:"नाम और सही रेट लिखें"});await saveMenuItem(x);s.json(x)});
app.get("/api/orders",async(q,s)=>s.json(await orders()));
// Customer App public order intake. The app ID identifies the sender; no private key is exposed in the browser.
const publicOrderHits = new Map();
app.options("/api/orders",(q,s)=>s.set({"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type, X-Public-App-ID"}).sendStatus(204));
app.post("/api/orders",async(q,s)=>{
 s.set("Access-Control-Allow-Origin","*");
 if(q.get("X-Public-App-ID")!=="ARJUN-CAFE-PARTNER")return s.status(401).json({error:"Invalid customer app ID"});
 const now=Date.now(), ip=q.ip||q.socket.remoteAddress||"unknown", recent=(publicOrderHits.get(ip)||[]).filter(t=>now-t<60000);
 if(recent.length>=10)return s.status(429).json({error:"कृपया थोड़ी देर बाद दोबारा कोशिश करें"});
 recent.push(now);publicOrderHits.set(ip,recent);
 const cafe=await settings();if(!cafe.online)return s.status(409).json({error:"Cafe is offline"});
 const b=q.body||{}, customerName=String(b.customerName||b.customer_name||b.name||"").trim();
 const items=Array.isArray(b.items)?b.items:[];
 const total=Number(b.total);
 if(!customerName||!items.length||!Number.isFinite(total)||total<0)return s.status(400).json({error:"Customer name, items and valid total required"});
 const id=String(b.orderId||b.order_id||("AC"+Date.now()));
 const o={id,customerName,phone:String(b.phone||b.mobile||""),address:String(b.address||""),items:items.map(i=>({name:String(i.name||i.item||i.title||"Item"),qty:Number(i.qty||i.quantity||1),price:Number(i.price||0)})),total,paymentMethod:String(b.paymentMethod||b.payment_method||"Not specified"),status:"New",createdAt:b.createdAt||new Date().toISOString()};
 await saveOrder(o);return s.status(201).json({ok:true,orderId:o.id});
});
app.post("/api/orders/:id/status",updateOrderStatus);
// Legacy Partner App uses PATCH /api/orders/:id for Accept/Reject/Preparing/Ready/Completed.
async function updateOrderStatus(req,res){const all=await orders();const o=all.find(x=>String(x.id)===String(req.params.id));if(!o)return res.status(404).json({error:"Order not found"});const body=req.body||{};let next=body.status||body.order_status;if(!next)return res.status(400).json({error:"Order status required"});next=String(next).trim();const aliases={accept:"Accepted",accepted:"Accepted",reject:"Rejected",rejected:"Rejected",preparing:"Preparing",prepare:"Preparing",ready:"Ready",complete:"Completed",completed:"Completed",new:"New"};next=aliases[next.toLowerCase()]||next;if(!["New","Accepted","Rejected","Preparing","Ready","Completed"].includes(next))return res.status(400).json({error:"Invalid order status: "+next});o.status=next;await saveOrder(o);res.json({ok:true,order:o})}
app.patch("/api/orders/:id",updateOrderStatus);
app.patch("/api/orders/:id/status",updateOrderStatus);
app.put("/api/orders/:id",updateOrderStatus);
 app.post("/api/orders/:id",updateOrderStatus);
 app.put("/api/orders/:id/status",updateOrderStatus);
app.get("/api/report",async(q,s)=>{const all=await orders();const today=new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"});const todays=all.filter(o=>new Date(o.createdAt).toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"})===today);s.json({count:todays.length,sales:todays.filter(o=>o.status!=="Rejected").reduce((a,o)=>a+Number(o.total||0),0)})});
// Future customer-app integration endpoint. Keep private server-side configuration; do not expose secret keys in the customer app.
app.post("/api/incoming-order",async(q,s)=>{const key=process.env.ORDER_INTAKE_KEY;if(!key)return s.status(503).json({error:"Order intake is not configured"});if(q.get("x-order-key")!==key)return s.status(401).json({error:"Unauthorized"});const cafe=await settings();if(!cafe.online)return s.status(409).json({error:"Cafe is offline"});const b=q.body||{};const total=Number(b.total);if(!b.customerName||!Array.isArray(b.items)||!b.items.length||!Number.isFinite(total)||total<0)return s.status(400).json({error:"Customer, items and valid total required"});const o={id:"AC"+Date.now(),customerName:b.customerName,phone:b.phone||"",address:b.address||"",items:b.items,total,paymentMethod:b.paymentMethod||"Not specified",status:"New",createdAt:new Date().toISOString()};await saveOrder(o);s.status(201).json({ok:true,orderId:o.id})});
app.get("*",(q,s)=>s.sendFile(path.join(__dirname,"public","index.html")));
const port=process.env.PORT||3000;
init().then(()=>app.listen(port,"0.0.0.0",()=>console.log("Arjun Cafe Partner running on "+port))).catch(e=>{console.error(e);process.exit(1)});