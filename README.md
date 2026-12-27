# PiMissingPiece — Global Missing Spare Parts Marketplace on Pi Network

> **One person's spare trash is another Pioneer's missing piece.**

**PiMissingPiece** is a mobile-first circular-economy marketplace built for **Pi Network (Pi Browser & PiNet)** where Pioneers buy, sell, and auto-match single missing spare parts — like a lost TV remote battery cover, one missing LEGO brick, a single chess knight, a left earbud, or a specialty laptop screw — using **Pi (π)**.

## Live App
- **Live App:** https://pimissingpiece-calzx.sprites.app
- **Privacy Policy:** https://pimissingpiece-calzx.sprites.app/privacy
- **Terms of Service:** https://pimissingpiece-calzx.sprites.app/terms

## Key Features
- **Wanted Bounties & Have Spare Board:** Post a missing part bounty or list leftover spare parts from broken devices.
- **Smart Part-Code & Fuzzy Auto-Matcher:** Automatically pairs `Wanted` and `Spare` listings by exact part code (`99%` match) or keyword/category similarity.
- **Native Pi SDK v2.0 Integration:** Supports `Pi.authenticate(["username", "payments"])`, `Pi.createPayment`, and server-side `/api/pi/payments/approve` + `/api/pi/payments/complete` endpoints with graceful preview mode outside Pi Browser.
- **Scannable Pi QR Sharing:** Every listing generates a crisp SVG QR code (`/api/qr.svg`) so Pioneers can share parts in person or across groups.
- **Circular Economy Impact Tracker:** Live counter of devices saved from e-waste, open bounties, and available spares.
- **Full Pi Network Compliance:** Exact `Content-Security-Policy: frame-ancestors 'self' https://*.pinet.com https://*.minepi.com`, `GET`/`HEAD` support, and dynamic `/validation-key.txt`.

## Local Development & Tests
```bash
npm install
npm test
npm start
```
