
const API = "";
let token = "", ordersCache = [], menuCache = [], settingsCache = {};

const $ = id => document.getElementById(id);

async function api(path, opts = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(opts.headers || {})
  };

  if (token) headers.Authorization = "Bearer " + token;

  const r = await fetch(API + path, { ...opts, headers });
  let d = {};

  try { d = await r.json(); } catch {}

  if (!r.ok) {
    if (r.status === 401 && path !== "/api/login") {
      token = "";
      localStorage.removeItem("acp_token");
      $("app").classList.add("hidden");
      $("login").classList.remove("hidden");
      $("loginMsg").textContent = "Session समाप्त। दोबारा Login करें।";
    }
    throw Error(d.error || "Request failed (" + r.status + ")");
  }

  return d;
}

function showApp() {
  $("login").classList.add("hidden");
  $("app").classList.remove("hidden");
  loadAll();
}

$("loginBtn").onclick = async () => {
  const pin = $("pin").value.trim();

  if (!pin) {
    $("loginMsg").textContent = "कृपया Admin PIN डालें।";
    return;
  }

  $("loginBtn").disabled = true;
  $("loginMsg").textContent = "Connecting…";

  try {
    const d = await api("/api/login", {
      method: "POST",
      body: JSON.stringify({ pin })
    });

    if (!d.token) throw Error("Server ने Login token नहीं भेजा।");

    token = d.token;
    localStorage.setItem("acp_token", token);
    $("loginMsg").textContent = "";
    showApp();

  } catch (e) {
    $("loginMsg").textContent = e.message;
  } finally {
    $("loginBtn").disabled = false;
  }
};

$("pin").addEventListener("keydown", e => {
  if (e.key === "Enter") $("loginBtn").click();
});

$("logout").onclick = () => {
  token = "";
  localStorage.removeItem("acp_token");
  $("app").classList.add("hidden");
  $("login").classList.remove("hidden");
  $("pin").value = "";
  $("loginMsg").textContent = "";
};

async function loadAll() {
  try {
    const [s, o, m] = await Promise.all([
      api("/api/settings"),
      api("/api/orders"),
      api("/api/menu")
    ]);

    settingsCache = s;
    ordersCache = o.orders || [];
    menuCache = m.items || [];
    render();

  } catch (e) {
    $("orders").textContent = e.message;
  }
}

function render() {
  const s = settingsCache;

  $("cafeTitle").textContent = s.cafeName || "ARJUN CAFE";
  $("onlineState").textContent = s.acceptingOrders
    ? "ONLINE — ऑर्डर चालू"
    : "OFFLINE — ऑर्डर बंद";

  $("todayCount").textContent = ordersCache.length;

  $("settingCafe").value = s.cafeName || "";
  $("settingPhone").value = s.phone || "";
  $("settingWhatsapp").value = s.whatsapp || "";
  $("settingAddress").value = s.address || "";
  $("settingRadius").value = s.deliveryRadius ?? 3;
  $("settingFee").value = s.deliveryFee ?? 50;
  $("settingFree").value = s.freeDeliveryAbove ?? 250;

  $("orders").innerHTML = ordersCache.length
    ? ordersCache.map(o => `
      <div class="item">
        <div class="topline">
          <strong>#${esc(o.id)} · ${esc(o.customer_name || "Customer")}</strong>
          <span class="pill">${esc(o.status || "new")}</span>
        </div>
        <div>${esc(o.phone || "")} · ₹${Number(o.total || 0).toFixed(2)}</div>
        <div class="muted">${esc(o.address || "")}</div>
        <div class="muted">${esc(o.items || "")}</div>
        <div class="row">
          <button data-status="${esc(o.id)}|accepted">Accept</button>
          <button class="secondary" data-status="${esc(o.id)}|preparing">Preparing</button>
          <button class="secondary" data-status="${esc(o.id)}|ready">Ready</button>
          <button class="secondary" data-status="${esc(o.id)}|delivered">Delivered</button>
          <button class="secondary" data-status="${esc(o.id)}|cancelled">Cancel</button>
        </div>
      </div>
    `).join("")
    : "अभी कोई ऑर्डर नहीं है";

  document.querySelectorAll("[data-status]").forEach(b => {
    b.onclick = async () => {
      const [id, status] = b.dataset.status.split("|");
      try {
        await api("/api/orders/" + id, {
          method: "PATCH",
          body: JSON.stringify({ status })
        });
        await loadAll();
      } catch (e) {
        alert(e.message);
      }
    };
  });

  $("menuList").innerHTML = menuCache.map(x => `
    <div class="item">
      <div class="topline">
        <strong>${esc(x.name)}</strong>
        <span>₹${esc(x.price)}</span>
      </div>
      <div class="muted">${esc(x.category || "")}</div>
      <button class="secondary" data-del="${esc(x.id)}">Remove</button>
    </div>
  `).join("");

  document.querySelectorAll("[data-del]").forEach(b => {
    b.onclick = async () => {
      if (!confirm("क्या यह Menu Item हटाना चाहते हैं?")) return;
      try {
        await api("/api/menu/" + b.dataset.del, { method: "DELETE" });
        await loadAll();
      } catch (e) {
        alert(e.message);
      }
    };
  });
}

function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[c]);
}

$("refresh").onclick = loadAll;

$("toggleOnline").onclick = async () => {
  try {
    settingsCache = await api("/api/settings", {
      method: "PUT",
      body: JSON.stringify({
        acceptingOrders: !settingsCache.acceptingOrders
      })
    });
    render();
  } catch (e) {
    alert(e.message);
  }
};

$("addMenu").onclick = async () => {
  try {
    await api("/api/menu", {
      method: "POST",
      body: JSON.stringify({
        name: $("menuName").value,
        price: Number($("menuPrice").value),
        category: $("menuCategory").value
      })
    });

    $("menuName").value = "";
    $("menuPrice").value = "";
    $("menuCategory").value = "";
    await loadAll();
  } catch (e) {
    alert(e.message);
  }
};

$("saveSettings").onclick = async () => {
  try {
    settingsCache = await api("/api/settings", {
      method: "PUT",
      body: JSON.stringify({
        cafeName: $("settingCafe").value,
        phone: $("settingPhone").value,
        whatsapp: $("settingWhatsapp").value,
        address: $("settingAddress").value,
        deliveryRadius: Number($("settingRadius").value),
        deliveryFee: Number($("settingFee").value),
        freeDeliveryAbove: Number($("settingFree").value)
      })
    });

    render();
    alert("Settings saved");
  } catch (e) {
    alert(e.message);
  }
};

$("testServer").onclick = async () => {
  try {
    const r = await fetch("/health");
    const d = await r.json();
    $("connectionMsg").textContent = "Server OK: " + d.status;
  } catch (e) {
    $("connectionMsg").textContent = e.message;
  }
};

$("copySnippet").onclick = async () => {
  const t = `fetch("https://arjun-cafe-partner-production.up.railway.app/api/orders", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-Public-App-ID": "ARJUN-CAFE-PARTNER"
  },
  body: JSON.stringify({
    customer_name: "Customer",
    phone: "0000000000",
    address: "Delivery address",
    items: "Order items",
    total: 100
  })
})`;

  try {
    await navigator.clipboard.writeText(t);
    $("connectionMsg").textContent = "Integration example copied";
  } catch (e) {
    $("connectionMsg").textContent = "Copy नहीं हुआ: " + e.message;
  }
};

$("exportCsv").onclick = () => {
  const rows = [
    ["id", "customer_name", "phone", "address", "items", "total", "status"],
    ...ordersCache.map(o => [
      o.id, o.customer_name, o.phone, o.address,
      o.items, o.total, o.status
    ])
  ];

  const csv = rows.map(r =>
    r.map(v => '"' + String(v ?? "").replace(/"/g, '""') + '"').join(",")
  ).join("\n");

  download("orders.csv", csv, "text/csv");
};

$("backup").onclick = () => {
  download(
    "arjun-cafe-backup.json",
    JSON.stringify({ settings: settingsCache, menu: menuCache }, null, 2),
    "application/json"
  );
};

$("restore").onclick = async () => {
  try {
    const f = $("restoreFile").files[0];
    if (!f) throw Error("Select backup file");

    const d = JSON.parse(await f.text());

    await api("/api/backup/restore", {
      method: "POST",
      body: JSON.stringify(d)
    });

    await loadAll();
    alert("Backup restored");
  } catch (e) {
    alert(e.message);
  }
};

function download(n, c, t) {
  const a = document.createElement("a");
  const u = URL.createObjectURL(new Blob([c], { type: t }));
  a.href = u;
  a.download = n;
  a.click();
  URL.revokeObjectURL(u);
}

token = localStorage.getItem("acp_token") || "";

if (token) showApp();

setInterval(() => {
  if (token) loadAll();
}, 12000);

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}
