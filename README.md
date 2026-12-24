# Bigasan POS — Rice Store Sales, Stock & Utang

A point-of-sale web app for a neighborhood rice retailer (bigasan). Sell by the kilo or by the 50 kg sack, keep stock per variety, track utang, and see the day's sales and gross profit — all in the browser, no server needed.

**Live demo:** https://franks1-byte.github.io/bigasan-pos/

## Features

| Area | What it does |
|---|---|
| **Benta (POS)** | Tap a variety → choose kilos (quick 1/2/3/5/10/25 kg buttons) or whole sacks. The sack price shows how much the buyer saves vs. per-kilo. You can't sell more than you have in stock. |
| **Payments** | Cash with automatic sukli (change), GCash with 13-digit reference check, or Utang to a named customer. |
| **Stock** | Kilos on hand per variety, low-stock badge under 25 kg, retail vs. sack price, and margin per kilo. **Receive delivery** updates a *weighted average cost*, so profit stays correct even when supplier prices change. |
| **Utang** | One running balance per customer (however the name is typed), history of purchases and payments, record partial payments (can't overpay). |
| **Report** | Sales, gross profit, kilos sold, and cash / GCash / utang split and utang collected for any day, plus kilos sold per variety. Download the day's sales as CSV, or back up and restore all records. |
| **Price board** | A big, high-contrast "Presyo sa Bugas Karon" screen for a TV or tablet facing customers — full-screen mode included. Out-of-stock varieties are struck through. |

## Design system

The UI is built on a three-layer design-token system in `tokens.css`:

```
Primitive  (--color-paddy-600, --space-4, --radius-md)      raw values
   ↓
Semantic   (--color-primary, --color-danger, --text-label)   meaning
   ↓
Component  (--button-primary-bg, --card-radius, --board-price)  per component
```

`style.css` uses **only** `var(--…)` tokens — no hard-coded colors or sizes — so the whole look can be re-themed from one file. Includes visible focus rings, 44 px touch targets and `prefers-reduced-motion` support.

## Run it

Open `index.html` in any browser, or visit the live demo. Data is saved in your browser (localStorage). Sample varieties, sales and utang load on first open; clear site data to start fresh.

## Files

```
index.html   page structure and dialogs
tokens.css   design tokens (primitive → semantic → component)
style.css    layout and components (tokens only)
rules.js     prices, stock, utang and report math (no page access)
app.js       screens and events
tests/       tests for rules.js
```

## Tests

```bash
npm test   # 9 tests, Node 22+, nothing to install
```

## Tech

HTML, CSS and vanilla JavaScript. No frameworks, no build step.

---
Made by John Francis
