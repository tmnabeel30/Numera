# Numera — React + Node.js

The Numera storefront, migrated to a **React (Vite + TypeScript)** front end and an
**Express (TypeScript)** API over Supabase.

```
numera-app/
  server/   Express API  → routes → controllers → services → Supabase (service-role)
  client/   React SPA     → Storefront (/) + product pages (/p/:id) + Checkout (/checkout)
                            + My orders (/account) + Shop Portal (/admin)
```

## Ordering flow

Customers add pieces to a **bag** (persisted in `localStorage`), check out with name /
phone / address, and **pay on delivery** — no online payment. Orders land in the
`orders` table with a snapshot of each item's name and price, and show up instantly in
the Shop Portal's **Orders** tab, where the owner confirms (by call/WhatsApp), then marks
them delivered or cancelled. The confirmation page also offers a prefilled "confirm on
WhatsApp" message, so the WhatsApp-first workflow still works.

> **One-time setup:** run these in the Supabase SQL Editor:
> `server/supabase-orders.sql` (orders table),
> `server/supabase-products-upgrade.sql` (photo galleries, sizes, sale price),
> `server/supabase-accounts.sql` (customer accounts + saved details),
> `server/supabase-features.sql` (per-size stock, featured flag, push subscriptions —
> **already applied** to the current Supabase project; kept as the migration record).
> For instant signup without a verification email, turn off
> Authentication → Sign In / Up → **Confirm email** in the Supabase Dashboard.

### Order safeguards

- **Rate limit** — `POST /api/orders` allows 8 orders per network per 15 minutes
  (`express-rate-limit`).
- **Duplicate guard** — the same phone + items within 5 minutes gets a 409, so double
  taps and refresh-resubmits do not create two orders.
- **Per-size stock** — orders are re-checked against `sold_out_sizes` on the server, so
  a piece that just sold out in size M cannot be ordered in size M.

### WhatsApp status updates

When the owner marks an order **Confirmed** or **Delivered** in the portal, a prefilled
WhatsApp message to the customer opens automatically (nothing auto-opens for cancels).

## Customer accounts

Optional — **guest checkout always works**. Logged-in customers get:

- **My orders** (`/account`) — live status of every order (Placed → Confirmed →
  Delivered/Cancelled, as the owner updates it in the portal).
- **Saved delivery details** — name/phone/address refresh from each order and
  prefill the next checkout.
- Orders placed while logged in carry `user_id`; auth is Supabase email/password
  (same auth that powers the owner login, no extra setup).
- **Password reset** — "Forgot password?" in the login modal emails a recovery link
  that lands on `/reset-password`, where the customer sets a new password.

> **Setup for password reset:** in the Supabase Dashboard, add
> `http://localhost:5173/reset-password` under Authentication → URL Configuration →
> **Redirect URLs** (and the production equivalent, e.g.
> `https://your-store.example/reset-password`, after deploy). Without it Supabase
> refuses the redirect and the email link will not work.

## Listing features (Shop Portal → Items)

- **Up to 5 photos per item** — first photo is the cover; tap "Make cover" to reorder.
- **Sizes** — tap size chips (suggestions adapt to Suit/Abaya) or add custom ones;
  customers must pick a size when ordering, and it arrives inside the order.
- **Sale price** — set an optional "old price" to show a strikethrough + SALE badge.
- **Per-size stock** — tap a size chip on an item to mark just that size sold out;
  customers see it struck through, and an item with every size out shows a
  "Sold out" state with an ask-on-WhatsApp button instead of add-to-bag.
- **Featured** — star an item to pin it to the top of the storefront's default sort,
  with a gold ✦ Featured badge on the card.
- **Duplicate** — prefills the form from an existing item for fast variant listing.
- **Search & filter** the item list once it grows past a few items.

## Orders tab extras (Shop Portal)

- **Manual order entry** — "+ Record an order" logs phone/walk-in orders (name, phone,
  optional address, any items); they skip stock checks and start as **Confirmed**.
- **CSV export** — "Download CSV" exports all orders (Excel-friendly, one row per order).
- **Push alerts** — "Enable order alerts" subscribes the owner's browser to web-push;
  every new storefront order rings a notification (via `client/public/sw.js`) that opens
  the portal. Auto-refresh every 30s plus a beep + "(N new)" title when pending orders
  arrive.

> **Setup for push alerts:** generate VAPID keys once (`npx web-push generate-vapid-keys`)
> and set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (a `mailto:` you
> own) in `server/.env`. Leaving them empty just disables push — orders are unaffected.

## Shareable product pages & SEO

- Every item has a standalone page at `/p/:id` (gallery, sizes, add to bag, share).
- The **Share** button copies `API_URL/s/:id` — a server-rendered OG page (title, price,
  photo) so the link unfurls nicely on WhatsApp/Instagram, then instantly redirects to
  the client product page. Set `CLIENT_URL` on the server so redirects point at the
  deployed storefront.
- `GET /sitemap.xml` (on the API) lists the storefront plus every product page;
  `client/public/robots.txt` allows everything except `/admin`.

## Architecture

- **client** talks to **server** over `/api`. It only uses Supabase directly for the
  owner login (to get a session token).
- **server** holds the Supabase **secret** key and is the security boundary: every write
  passes through `requireOwner`, which validates the Supabase JWT and checks the `owners`
  table. The database's RLS policies remain as defense-in-depth.
- Product photos are compressed in the browser, sent to `POST /api/upload`, and stored in
  the `product-images` bucket; the public URL is saved on the product.

## API

| Method | Path                | Auth   | Purpose                  |
|--------|---------------------|--------|--------------------------|
| GET    | `/api/health`       | –      | Liveness check           |
| GET    | `/api/products`     | public | List products            |
| GET    | `/api/products/:id` | public | One product              |
| POST   | `/api/products`     | owner  | Create                   |
| PATCH  | `/api/products/:id` | owner  | Update (cleans old image)|
| DELETE | `/api/products/:id` | owner  | Delete (removes image)   |
| POST   | `/api/upload`       | owner  | Upload a product photo   |
| POST   | `/api/orders`       | public | Place an order (prices re-read from DB; linked to account when logged in; rate-limited + duplicate-guarded) |
| POST   | `/api/orders/manual`| owner  | Record a phone/walk-in order |
| GET    | `/api/orders/mine`  | customer | Own order history      |
| GET    | `/api/orders`       | owner  | List orders              |
| PATCH  | `/api/orders/:id`   | owner  | Update order status      |
| GET    | `/api/profile`      | customer | Saved delivery details |
| GET    | `/api/push/key`     | public | VAPID public key (null = push off) |
| POST   | `/api/push/subscribe` | owner | Save a push subscription |
| DELETE | `/api/push/subscribe` | owner | Remove a push subscription |
| GET    | `/s/:id`            | public | OG share page → redirects to `/p/:id` |
| GET    | `/sitemap.xml`      | public | Sitemap (storefront + product pages) |

## Run locally

```bash
# 1. API
cd server
cp .env.example .env   # fill in SUPABASE_URL + SUPABASE_SERVICE_KEY
npm install
npm run dev            # http://localhost:4000

# 2. Web app (second terminal)
cd client
cp .env.example .env   # fill in VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY
npm install
npm run dev            # http://localhost:5173
```

Storefront: <http://localhost:5173/> · Shop Portal: <http://localhost:5173/admin>

## Deploy

- **client**: `npm run build` → deploy the `client/dist` folder to Netlify/Vercel (static).
  Set `VITE_API_URL` to the deployed API URL. Add an SPA redirect (`/* -> /index.html`).
- **server**: `npm run build` → `npm start` on Render/Railway/Fly. Set the env vars,
  point `CORS_ORIGIN` and `CLIENT_URL` at the deployed client URL, and set the VAPID
  keys if you want push alerts.
- In Supabase, add `https://<deployed-client>/reset-password` to Authentication →
  URL Configuration → **Redirect URLs** so password reset works in production.

> The previous static site lives in `../numera/` (or its archive) and the same Supabase
> project backs both, so no data migration is needed.
