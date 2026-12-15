const express = require("express");
const { Pool } = require("pg");
const jwt = require("jsonwebtoken");
const path = require("path");

const app = express();

// Allow the Arjun Cafe customer apps to call this API from their own domains.
// Browsers send an OPTIONS preflight because the order request uses JSON and X-Public-App-ID.
const allowedOrigins = new Set([
  "https://aged-meadow-33af.arjunsingh7390002597.workers.dev",
  "https://still-brook-6abc.arjunsingh7390002597.workers.dev",
  "https://shiny-credit-c250.arjunsingh7390002597.workers.dev",
  "https://arjun-cafe-production.up.railway.app"
]);
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && allowedOrigins.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Public-App-ID");
    res.setHeader("Access-Control-Max-Age", "86400");
  }
  if (req.method === "OPTIONS") return res.sendStatus(origin && allowedOrigins.has(origin) ? 204 : 403);
  next();
});

app.use(express.json({ limit: "5mb" }));

const PORT = process.env.PORT || 3000;
const PIN = process.env.SERVER_ADMIN_PIN;
const SECRET = process.env.JWT_SECRET;
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL
    ? { rejectUnauthorized: false }
    : false
});

async function setup() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS orders (
      id SERIAL PRIMARY KEY,
      customer_name TEXT,
      phone TEXT,
      address TEXT,
      items TEXT,
      total NUMERIC DEFAULT 0,
      status TEXT DEFAULT 'new',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS menu (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      price NUMERIC NOT NULL,
      category TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY,
      data JSONB NOT NULL
    );

    INSERT INTO settings (id, data)
    VALUES (1, '{"cafeName":"ARJUN CAFE","acceptingOrders":true,"deliveryRadius":3,"deliveryFee":50,"freeDeliveryAbove":250}')
    ON CONFLICT (id) DO NOTHING;
  `);
}

function auth(req, res, next) {
  try {
    const token = (req.headers.authorization || "").replace("Bearer ", "");
    jwt.verify(token, SECRET);
    next();
  } catch {
    res.status(401).json({ error: "Login required" });
  }
}

app.post("/api/login", (req, res) => {
  if (!PIN || !SECRET) {
    return res.status(500).json({ error: "Server PIN/secret not configured" });
  }
  if (String(req.body.pin) !== PIN) {
    return res.status(401).json({ error: "गलत PIN" });
  }
  res.json({ token: jwt.sign({ admin: true }, SECRET, { expiresIn: "7d" }) });
});

app.get("/health", (req, res) => res.json({ status: "ok" }));

app.get("/api/settings", auth, async (req, res) => {
  const r = await pool.query("SELECT data FROM settings WHERE id=1");
  res.json(r.rows[0].data);
});

app.put("/api/settings", auth, async (req, res) => {
  const r = await pool.query(
    "UPDATE settings SET data=data || $1::jsonb WHERE id=1 RETURNING data",
    [JSON.stringify(req.body)]
  );
  res.json(r.rows[0].data);
});

app.get("/api/menu", auth, async (req, res) => {
  const r = await pool.query("SELECT * FROM menu ORDER BY id DESC");
  res.json({ items: r.rows });
});

app.post("/api/menu", auth, async (req, res) => {
  const { name, price, category } = req.body;
  if (!name || !Number.isFinite(Number(price))) {
    return res.status(400).json({ error: "नाम और कीमत जरूरी हैं" });
  }
  const r = await pool.query(
    "INSERT INTO menu(name,price,category) VALUES($1,$2,$3) RETURNING *",
    [name, price, category || ""]
  );
  res.json(r.rows[0]);
});

app.delete("/api/menu/:id", auth, async (req, res) => {
  await pool.query("DELETE FROM menu WHERE id=$1", [req.params.id]);
  res.json({ success: true });
});

app.get("/api/orders", auth, async (req, res) => {
  const r = await pool.query("SELECT * FROM orders ORDER BY id DESC LIMIT 500");
  res.json({ orders: r.rows });
});

app.patch("/api/orders/:id", auth, async (req, res) => {
  const r = await pool.query(
    "UPDATE orders SET status=$1 WHERE id=$2 RETURNING *",
    [req.body.status, req.params.id]
  );
  if (!r.rowCount) return res.status(404).json({ error: "Order not found" });
  res.json(r.rows[0]);
});

app.post("/api/orders", async (req, res) => {
  if (req.get("X-Public-App-ID") !== "ARJUN-CAFE-PARTNER") {
    return res.status(403).json({ error: "Invalid app ID" });
  }
  const { customer_name, phone, address, items, total } = req.body;
  if (!phone || !items) {
    return res.status(400).json({ error: "Phone and items required" });
  }
  const settingsResult = await pool.query("SELECT data FROM settings WHERE id=1");
  if (settingsResult.rows[0]?.data?.acceptingOrders === false) {
    return res.status(409).json({ error: "अभी कैफे में ऑनलाइन ऑर्डर बंद हैं।" });
  }
  const itemsText = Array.isArray(items)
    ? items.map(item => {
        const name = item.name || "Item";
        const qty = Number(item.qty) || 1;
        const lineTotal = Number(item.line_total) || (Number(item.price) || 0) * qty;
        return `${name} x${qty} = ₹${lineTotal}`;
      }).join(", ")
    : (typeof items === "string" ? items : JSON.stringify(items));
  const r = await pool.query(
    `INSERT INTO orders(customer_name,phone,address,items,total)
     VALUES($1,$2,$3,$4,$5) RETURNING *`,
    [customer_name || "Customer", phone, address || "", itemsText, Number(total) || 0]
  );
  res.status(201).json({ success: true, order: r.rows[0] });
});

app.post("/api/backup/restore", auth, async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (req.body.settings) {
      await client.query(
        "UPDATE settings SET data=$1::jsonb WHERE id=1",
        [JSON.stringify(req.body.settings)]
      );
    }
    if (Array.isArray(req.body.menu)) {
      await client.query("DELETE FROM menu");
      for (const item of req.body.menu) {
        await client.query(
          "INSERT INTO menu(name,price,category) VALUES($1,$2,$3)",
          [item.name, item.price, item.category || ""]
        );
      }
    }
    await client.query("COMMIT");
    res.json({ success: true });
  } catch (e) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: e.message });
  } finally {
    client.release();
  }
});

app.use(express.static(path.join(__dirname, "../public")));
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "../public/index.html"));
});

setup()
  .then(() => app.listen(PORT, () => console.log("Arjun Cafe server running")))
  .catch(e => {
    console.error(e);
    process.exit(1);
  });
