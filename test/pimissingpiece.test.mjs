import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { findSmartMatches } from "../lib/matcher.mjs";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pimissing-test-"));
process.env.PIMISSING_DATA_DIR = tmpDir;

const { createServer } = await import("../server.mjs");

test("Smart matcher pairs exact part codes with high confidence", () => {
  const matches = findSmartMatches([
    { id: "w1", type: "wanted", status: "open", title: "LG Remote Cover", category: "Remote & TV", partCode: "LG-MR21GA-BACK" },
    { id: "s1", type: "spare", status: "open", title: "Spare Back Cover", category: "Remote & TV", partCode: "LG-MR21GA-BACK" },
  ]);
  assert.equal(matches.length, 1);
  assert.ok(matches[0].confidence >= 90);
});

test("HTTP server serves GET/HEAD, Pi CSP headers, QR SVG, and listing CRUD", async () => {
  const server = createServer();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // 1. HEAD / & Pi CSP header check
    const headRes = await fetch(`${base}/`, { method: "HEAD" });
    assert.equal(headRes.status, 200);
    const csp = headRes.headers.get("content-security-policy") || "";
    assert.ok(csp.includes("https://*.pinet.com"));
    assert.ok(csp.includes("https://*.minepi.com"));
    assert.equal(headRes.headers.get("x-frame-options"), null);

    // 2. Health & Privacy & Terms & QR
    const health = await (await fetch(`${base}/api/health`)).json();
    assert.equal(health.ok, true);
    assert.equal(health.app, "PiMissingPiece");

    assert.equal((await fetch(`${base}/privacy`)).status, 200);
    assert.equal((await fetch(`${base}/terms`)).status, 200);

    const qrRes = await fetch(`${base}/api/qr.svg?text=https://pimissingpiece-calzx.sprites.app`);
    assert.equal(qrRes.status, 200);
    assert.ok((await qrRes.text()).includes("<svg"));

    // 3. Create listing & auto-match & claim
    const postRes = await fetch(`${base}/api/listings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "spare",
        title: "Staunton Rosewood Black Knight 76mm",
        category: "Chess & Games",
        partCode: "STAUNTON-KNIGHT-76",
        pricePi: 1.8,
        location: "Surabaya, Indonesia",
        postedBy: "@chess_saver",
      }),
    });
    assert.equal(postRes.status, 201);
    const created = await postRes.json();
    assert.ok(created.matches.some((m) => m.spare.id === created.item.id && m.confidence >= 90));

    const claimRes = await fetch(`${base}/api/listings/${created.item.id}/claim`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actor: "@grandmaster_id" }),
    });
    assert.equal(claimRes.status, 200);
    const claimed = await claimRes.json();
    assert.equal(claimed.item.status, "matched");
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
