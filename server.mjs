#!/usr/bin/env node
/**
 * PiMissingPiece — Global Missing Spare Parts Marketplace on Pi Network
 * Pi Network Compliance:
 *  - Exact CSP frame-ancestors for *.pinet.com & *.minepi.com (no X-Frame-Options)
 *  - Supports GET & HEAD on all read endpoints
 *  - Serves /validation-key.txt dynamically from data/validation-key.txt or env
 *  - Serves /privacy, /terms, /logo.png, /api/qr.svg
 *  - Real Pi SDK v2.0 backend (/api/pi/me, /api/pi/payments/approve, /complete)
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import QRCode from "qrcode";
import { findSmartMatches } from "./lib/matcher.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8080);
const DATA_DIR = process.env.PIMISSING_DATA_DIR || path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "marketplace.json");
const PI_API_BASE = "https://api.minepi.com/v2";

fs.mkdirSync(DATA_DIR, { recursive: true });

function seedData() {
  return {
    items: [
      {
        id: "mp-remote-1",
        type: "wanted",
        title: "LG Magic Remote MR21GA Battery Cover",
        category: "Remote & TV",
        partCode: "LG-MR21GA-BACK",
        description: "Lost the matte black rear battery clip cover. Remote still works great!",
        location: "Jakarta, Indonesia",
        pricePi: 1.5,
        postedBy: "@wildan",
        status: "open",
        createdAt: "2026-12-27T03:00:00.000Z",
      },
      {
        id: "mp-remote-2",
        type: "spare",
        title: "Original LG MR21GA Back Battery Cover (Intact Clips)",
        category: "Remote & TV",
        partCode: "LG-MR21GA-BACK",
        description: "Remote PCB broke, shell and battery cover are mint condition.",
        location: "Bandung, Indonesia",
        pricePi: 1.2,
        postedBy: "@sinta_pi",
        status: "open",
        createdAt: "2026-12-27T03:05:00.000Z",
      },
      {
        id: "mp-lego-1",
        type: "wanted",
        title: "LEGO Technic 42115 Wheel Arch Orange Left",
        category: "LEGO & Toys",
        partCode: "LEGO-6289812",
        description: "Missing 1 piece to complete my 3,696-piece Lamborghini set.",
        location: "Singapore",
        pricePi: 3.0,
        postedBy: "@brickmaster",
        status: "open",
        createdAt: "2026-12-27T03:10:00.000Z",
      },
      {
        id: "mp-lego-2",
        type: "spare",
        title: "LEGO 6289812 Spare Technic Fender Panel",
        category: "LEGO & Toys",
        partCode: "LEGO-6289812",
        description: "Extra clean brick from bulk Technic spares box.",
        location: "Kuala Lumpur, Malaysia",
        pricePi: 2.5,
        postedBy: "@arif_bricks",
        status: "open",
        createdAt: "2026-12-27T03:12:00.000Z",
      },
      {
        id: "mp-chess-1",
        type: "wanted",
        title: "Staunton Rosewood Black Knight (76mm King Set)",
        category: "Chess & Games",
        partCode: "STAUNTON-KNIGHT-76",
        description: "Weighted felted knight lost during move. Looking for 1 single piece.",
        location: "Surabaya, Indonesia",
        pricePi: 2.0,
        postedBy: "@grandmaster_id",
        status: "open",
        createdAt: "2026-12-27T03:15:00.000Z",
      },
      {
        id: "mp-tech-1",
        type: "spare",
        title: "AirPods Pro 2nd Gen — Left Earbud Only (A2699)",
        category: "Earbuds & Tech",
        partCode: "APPLE-A2699-L",
        description: "Lost my right bud & case; left earbud tested 100% working.",
        location: "Manila, Philippines",
        pricePi: 18.0,
        postedBy: "@mateo_tech",
        status: "open",
        createdAt: "2026-12-27T03:20:00.000Z",
      },
      {
        id: "mp-hw-1",
        type: "wanted",
        title: "M2.5 x 4mm Flathead Laptop Hinge Screw (x2)",
        category: "Hardware & Parts",
        partCode: "SCREW-M25-4MM",
        description: "Need two specific flathead hinge screws for ThinkPad chassis.",
        location: "Yogyakarta, Indonesia",
        pricePi: 0.8,
        postedBy: "@dev_yogya",
        status: "open",
        createdAt: "2026-12-27T03:25:00.000Z",
      },
    ],
    orders: [
      {
        id: "ord-seed-1",
        itemId: "mp-seed-closed",
        title: "Sony Bravia Remote Back Cover",
        buyer: "@rizky",
        seller: "@dewi",
        amountPi: 1.5,
        txid: "pi-mainnet-demo-001",
        completedAt: "2026-12-26T15:00:00.000Z",
      },
    ],
    payments: {},
  };
}

function loadStore() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    }
  } catch {
    // fallback
  }
  const seeded = seedData();
  saveStore(seeded);
  return seeded;
}

function saveStore(store) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2));
}

function getValidationKey() {
  if (process.env.PI_VALIDATION_KEY) return process.env.PI_VALIDATION_KEY.trim();
  const f1 = path.join(DATA_DIR, "validation-key.txt");
  if (fs.existsSync(f1)) return fs.readFileSync(f1, "utf8").trim();
  const f2 = path.join(__dirname, "validation-key.txt");
  if (fs.existsSync(f2)) return fs.readFileSync(f2, "utf8").trim();
  return "";
}

function setPiHeaders(res, contentType) {
  res.setHeader("Content-Type", contentType);
  res.setHeader(
    "Content-Security-Policy",
    "frame-ancestors 'self' https://*.pinet.com https://*.minepi.com; connect-src 'self' https://socialchain.app https://api.minepi.com https://sdk.minepi.com;"
  );
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
}

function sendJson(res, status, data, headOnly = false) {
  setPiHeaders(res, "application/json; charset=utf-8");
  res.writeHead(status);
  res.end(headOnly ? "" : JSON.stringify(data));
}

async function readJsonBody(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 512_000) throw new Error("Payload too large");
  }
  return raw ? JSON.parse(raw) : {};
}

async function callPiApi(endpoint, method, headers = {}, body = undefined) {
  const opts = { method, headers: { "Content-Type": "application/json", ...headers } };
  if (body !== undefined) opts.body = JSON.stringify(body);
  const res = await fetch(`${PI_API_BASE}${endpoint}`, opts);
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { json = { raw: text }; }
  return { ok: res.ok, status: res.status, data: json };
}

function computeStats(store) {
  const openWanted = store.items.filter((i) => i.type === "wanted" && i.status === "open").length;
  const openSpares = store.items.filter((i) => i.type === "spare" && i.status === "open").length;
  const devicesSaved = (store.orders || []).length + 14; // includes community saved baseline
  const piCirculated = Math.round(
    (store.orders || []).reduce((s, o) => s + (Number(o.amountPi) || 0), 0) * 100
  ) / 100;
  return { openWanted, openSpares, devicesSaved, piCirculated, totalOrders: (store.orders || []).length };
}

export function createServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const pathname = url.pathname;
    const isGet = req.method === "GET" || req.method === "HEAD";
    const headOnly = req.method === "HEAD";

    try {
      // 1. Domain ownership verification
      if (pathname === "/validation-key.txt" && isGet) {
        const key = getValidationKey();
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.setHeader("Cache-Control", "no-store");
        res.writeHead(key ? 200 : 404);
        res.end(headOnly ? "" : (key || "validation-key not configured yet"));
        return;
      }

      // 2. Health
      if (pathname === "/api/health" && isGet) {
        const store = loadStore();
        return sendJson(
          res,
          200,
          {
            ok: true,
            app: "PiMissingPiece",
            version: "1.0.0",
            stats: computeStats(store),
            validationKeyConfigured: Boolean(getValidationKey()),
            piApiKeyConfigured: Boolean(process.env.PI_API_KEY),
            timestamp: new Date().toISOString(),
          },
          headOnly
        );
      }

      // 3. Scannable QR Code SVG
      if (pathname === "/api/qr.svg" && isGet) {
        const text = (url.searchParams.get("text") || "").trim().slice(0, 512);
        if (!text) return sendJson(res, 400, { error: "Missing text param" }, headOnly);
        const svg = await QRCode.toString(text, {
          type: "svg",
          margin: 2,
          color: { dark: "#1e1038", light: "#ffffff" },
        });
        setPiHeaders(res, "image/svg+xml; charset=utf-8");
        res.setHeader("Cache-Control", "public, max-age=3600");
        res.writeHead(200);
        res.end(headOnly ? "" : svg);
        return;
      }

      // 4. Static pages & logo
      if ((pathname === "/" || pathname === "/index.html") && isGet) {
        setPiHeaders(res, "text/html; charset=utf-8");
        res.writeHead(200);
        res.end(headOnly ? "" : fs.readFileSync(path.join(__dirname, "public/index.html"), "utf8"));
        return;
      }
      if (pathname === "/privacy" && isGet) {
        setPiHeaders(res, "text/html; charset=utf-8");
        res.writeHead(200);
        res.end(headOnly ? "" : fs.readFileSync(path.join(__dirname, "public/privacy.html"), "utf8"));
        return;
      }
      if (pathname === "/terms" && isGet) {
        setPiHeaders(res, "text/html; charset=utf-8");
        res.writeHead(200);
        res.end(headOnly ? "" : fs.readFileSync(path.join(__dirname, "public/terms.html"), "utf8"));
        return;
      }
      if (pathname === "/logo.png" && isGet) {
        const lp = path.join(__dirname, "public/logo.png");
        if (fs.existsSync(lp)) {
          res.setHeader("Content-Type", "image/png");
          res.setHeader("Cache-Control", "public, max-age=86400");
          res.writeHead(200);
          res.end(headOnly ? "" : fs.readFileSync(lp));
          return;
        }
      }

      // 5. Marketplace feed + Smart Matches
      if (pathname === "/api/listings" && isGet) {
        const store = loadStore();
        const matches = findSmartMatches(store.items, 40);
        return sendJson(
          res,
          200,
          { items: store.items, matches, orders: store.orders || [], stats: computeStats(store) },
          headOnly
        );
      }

      if (pathname === "/api/listings" && req.method === "POST") {
        const body = await readJsonBody(req);
        const type = body.type === "spare" ? "spare" : "wanted";
        const title = String(body.title || "").trim();
        const category = String(body.category || "Hardware & Parts").trim();
        const partCode = String(body.partCode || "").trim().toUpperCase().slice(0, 48);
        const description = String(body.description || "").trim().slice(0, 280);
        const location = String(body.location || "Global").trim().slice(0, 80);
        const pricePi = Math.round((Number(body.pricePi) || 0) * 1000) / 1000;
        const postedBy = String(body.postedBy || "@pioneer").trim().slice(0, 40);

        if (!title || !(pricePi > 0)) {
          return sendJson(res, 400, { error: "Title and positive Pi amount are required" });
        }

        const store = loadStore();
        const item = {
          id: `mp-${crypto.randomBytes(4).toString("hex")}`,
          type,
          title,
          category,
          partCode,
          description,
          location,
          pricePi,
          postedBy,
          status: "open",
          createdAt: new Date().toISOString(),
        };
        store.items.unshift(item);
        saveStore(store);
        return sendJson(res, 201, { item, matches: findSmartMatches(store.items, 40), stats: computeStats(store) });
      }

      // 6. Claim / Fulfill a listing (preview or post-Pi-payment)
      const claimMatch = pathname.match(/^\/api\/listings\/([a-zA-Z0-9_-]+)\/claim$/);
      if (claimMatch && req.method === "POST") {
        const itemId = claimMatch[1];
        const body = await readJsonBody(req);
        const store = loadStore();
        const item = store.items.find((i) => i.id === itemId);
        if (!item) return sendJson(res, 404, { error: "Listing not found" });
        if (item.status !== "open") return sendJson(res, 409, { error: "Listing already fulfilled" });

        item.status = "matched";
        const order = {
          id: `ord-${crypto.randomBytes(4).toString("hex")}`,
          itemId: item.id,
          title: item.title,
          buyer: item.type === "spare" ? String(body.actor || "@pioneer") : item.postedBy,
          seller: item.type === "spare" ? item.postedBy : String(body.actor || "@pioneer"),
          amountPi: item.pricePi,
          txid: String(body.txid || `preview-${crypto.randomBytes(3).toString("hex")}`),
          completedAt: new Date().toISOString(),
        };
        store.orders.unshift(order);
        saveStore(store);
        return sendJson(res, 200, { ok: true, item, order, stats: computeStats(store) });
      }

      // 7. Pi Auth & Pi Payments server endpoints
      if (pathname === "/api/pi/me" && req.method === "POST") {
        const body = await readJsonBody(req);
        if (!body.accessToken) return sendJson(res, 400, { error: "Missing accessToken" });
        const piRes = await callPiApi("/me", "GET", { Authorization: `Bearer ${body.accessToken}` });
        if (!piRes.ok) return sendJson(res, 401, { error: "Pi token invalid", detail: piRes.data });
        return sendJson(res, 200, { verified: true, user: piRes.data });
      }

      if (pathname === "/api/pi/payments/approve" && req.method === "POST") {
        const body = await readJsonBody(req);
        const { paymentId, itemId, actor } = body;
        if (!paymentId) return sendJson(res, 400, { error: "Missing paymentId" });

        const store = loadStore();
        store.payments[paymentId] = { paymentId, itemId: itemId || null, actor: actor || null, status: "approved_preview", updatedAt: new Date().toISOString() };
        if (process.env.PI_API_KEY) {
          const piRes = await callPiApi(`/payments/${encodeURIComponent(paymentId)}/approve`, "POST", {
            Authorization: `Key ${process.env.PI_API_KEY}`,
          });
          if (!piRes.ok) return sendJson(res, piRes.status, { error: "Pi approve failed", detail: piRes.data });
          store.payments[paymentId].status = "approved";
        }
        saveStore(store);
        return sendJson(res, 200, { ok: true, payment: store.payments[paymentId] });
      }

      if (pathname === "/api/pi/payments/complete" && req.method === "POST") {
        const body = await readJsonBody(req);
        const { paymentId, txid, itemId, actor } = body;
        if (!paymentId || !txid) return sendJson(res, 400, { error: "Missing paymentId or txid" });

        if (process.env.PI_API_KEY) {
          const piRes = await callPiApi(
            `/payments/${encodeURIComponent(paymentId)}/complete`,
            "POST",
            { Authorization: `Key ${process.env.PI_API_KEY}` },
            { txid }
          );
          if (!piRes.ok) return sendJson(res, piRes.status, { error: "Pi complete failed", detail: piRes.data });
        }

        const store = loadStore();
        store.payments[paymentId] = { ...(store.payments[paymentId] || {}), paymentId, txid, status: "completed", completedAt: new Date().toISOString() };

        let order = null;
        const item = itemId ? store.items.find((i) => i.id === itemId) : null;
        if (item && item.status === "open") {
          item.status = "matched";
          order = {
            id: `ord-${crypto.randomBytes(4).toString("hex")}`,
            itemId: item.id,
            title: item.title,
            buyer: item.type === "spare" ? String(actor || "@pioneer") : item.postedBy,
            seller: item.type === "spare" ? item.postedBy : String(actor || "@pioneer"),
            amountPi: item.pricePi,
            paymentId,
            txid,
            completedAt: new Date().toISOString(),
          };
          store.orders.unshift(order);
        }
        saveStore(store);
        return sendJson(res, 200, { ok: true, payment: store.payments[paymentId], order, stats: computeStats(store) });
      }

      sendJson(res, 404, { error: "Not found" }, headOnly);
    } catch (err) {
      sendJson(res, 500, { error: err.message || "Internal server error" }, headOnly);
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = createServer();
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`PiMissingPiece listening on http://0.0.0.0:${PORT}`);
  });
}
