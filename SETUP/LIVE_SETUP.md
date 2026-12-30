# DEMO Beauty — simple index.html version (v1.1)

A Pakistan-focused cosmetics storefront and admin panel. Currency: PKR. Checkout: cash on delivery or manually verified bank transfer. No build step, no npm dependencies, no paid commerce subscription. The code is ordinary HTML, CSS and JavaScript; the durable backend is Supabase/PostgreSQL with restricted database functions and Row Level Security (RLS). Cloudflare Pages hosts the static website. GitHub is only code storage/version history.

**Start with Rs. 0:** Cloudflare Pages and Supabase Free plans, subject to current quotas, terms and inactivity limits. You can use the free `.pages.dev` address without buying a domain. Free services do not guarantee uninterrupted production operation; if your Supabase project pauses, the site may load but catalogue/orders will not work until it is restored. Payment transfers, shipment, returns, taxes, custom email and later upgrades may cost money. Do not deploy a commercial storefront on GitHub Pages, whose terms restrict commercial e-commerce.

## 1. Preview on your laptop (Windows)

1. Extract the ZIP using Extract All, then open `DEMO_Beauty_Simple`.
2. Double-click `index.html`. No Node.js, terminal, installation or local server is needed.
3. Scroll down and click **Store admin** (or open the `admin.html` shortcut). Use **View storefront** to return. Both use the exact same index.html pathname, which keeps local demo records together in compatible browsers.
4. Add a product, enter fictional checkout details, and try the coupon `WELCOME10` for subtotals of Rs. 1,000 or more. Copy the private tracking code, then review and cancel the test order in admin to verify stock restoration.
5. The preview uses browser-local storage; moving the folder, changing browser profiles or clearing data can lose the preview records. If browser storage is blocked, preview changes reset when changing page. No real orders or payments should be entered. Permanent records require the live hosted database below.

## 2. Publish a FREE preview address

1. Open [GitHub](https://github.com/) and create a free account. Install [GitHub Desktop](https://desktop.github.com/) and sign in.
2. In GitHub Desktop, select **File → Add local repository…**, browse to your extracted `DEMO_Beauty_Simple` folder, then choose **Create a repository** when asked (or select File → New Repository; use the existing extracted directory, not a nested duplicate). Confirm that the repository contains `index.html` at that path. Commit the files, set the branch to `main` and click **Publish repository**. Keep **Keep this code private** selected.
3. Open [Cloudflare dashboard](https://dash.cloudflare.com/), create a free account, choose **Workers & Pages** → **Create application** → **Pages** → **Import an existing Git repository**. Use the GitHub integration and authorize only your chosen repository.
4. Select the repository **DEMO_Beauty_Simple** and **Begin setup**. Use these exact settings:
   - Project name: `demo-beauty` (or any available unique name).
   - Production branch: `main`.
   - Framework preset: None.
   - Build command: `mkdir -p dist && cp index.html admin.html *.js *.css _headers dist/ && cp -r assets dist/`.
   - Build output directory: `dist`.
   - Root directory: leave blank (repository root).
5. Save and deploy. Cloudflare assigns a public address such as `https://demo-beauty.pages.dev` if that name is available. Actual address appears on your dashboard.
6. Check the published website and append `/admin.html` to see the browser-only preview dashboard. The public site shows the DEMO MODE banner. No real orders are accepted yet.
7. Cloudflare may move labels in the dashboard. Official guide: https://developers.cloudflare.com/pages/framework-guides/deploy-anything/

Tip: If you want a preview on the internet without connecting GitHub yet, Cloudflare's Pages direct upload supports static assets, but use **Git integration** for automatic updates. Do not upload the entire project to the website root; only the generated `dist` is served. Never publish SQL/config secrets or databases.

## 3. Connect the FREE durable database

1. Open [Supabase](https://supabase.com/dashboard). Create a free account and organization (select the Free plan).
2. Choose New project. Name it `demo-beauty`; select a region close to your customers, save a strong database password privately, and create the project. Do not send the password to anyone or put it in GitHub.
3. In the Supabase project open **SQL Editor → New query**.
4. From VS Code open **SETUP/supabase/migrations/001_store.sql**. Copy its ENTIRE contents and paste into the SQL Editor. Click **Run** once. It creates the tables, protected functions, access rules and public product-image bucket. It inserts one disabled default settings record without replacing existing records. It does not insert fake products into the live catalogue.
5. If you see an error, stop and share only the error message, not a database password or secret key. Do not run database reset commands.
6. Open **Authentication → Users → Add user → Create new user**. Create YOUR administrator email and a long unique password. Enable the admin creation/auto-confirm option for this specific owner account if displayed. Copy the UUID from the user row.
7. In SQL Editor run the following once, replacing ONLY the placeholder with the copied UUID. Do not share the UUID/email publicly.

       insert into public.store_admins(user_id)
       values ('PASTE-YOUR-ADMIN-USER-UUID-HERE'::uuid)
       on conflict do nothing;

   This is how an owner is authorized. Ordinary signups do NOT become administrators. The database grants no public access to the admin role table.
8. In project settings or the **Connect** dialog, copy the project URL (looks like `https://abc123.supabase.co`) and the **publishable** key (`sb_publishable_...`) or legacy **anon** public key. These are safe in frontend source when RLS is correct. NEVER copy service_role, sb_secret_, personal access token, API secret, database password or JWT signing secret.
9. Open `config.js` in VS Code. Paste your project URL and publishable/anon key in their quoted fields and change mode from `"demo"` to `"live"` only after the SQL has run. Upload and use the HTTPS hosted website, not the local file, for live mode. To preview the local version again, use a separate demo copy with mode `"demo"`.
10. In Supabase **Authentication → URL Configuration**, set Site URL to your actual Cloudflare `.pages.dev` URL. Allow redirect URLs for the storefront and recovery links, e.g. your actual site URL followed by `/index.html`, `/index.html?reset=1`, and the actual hosted production URL (and optional HTTPS staging URL). Use exact production addresses rather than broad wildcards. Update URLs after purchasing a domain.
11. Save and use GitHub Desktop to commit the config change and push to GitHub. Cloudflare redeploys automatically. Check the published URL and `/admin.html`; only your authorized account can sign in as admin. No sample products or orders will be shown in live mode.
12. **Do not enable public customer accounts initially.** Supabase's default SMTP sends email only to pre-authorized project team recipients. Guest checkout and private tracking work without an email provider. Admin sign-in works for the owner created directly in the dashboard. When ready, set up a custom SMTP service in Supabase, test signup confirmation and password recovery, then enable Customer Accounts in admin Settings. Keep email confirmation on for public signups. See https://supabase.com/docs/guides/auth/auth-smtp.

## 4. Prepare and launch your actual store

Use your live website's `/admin.html` and sign in.
- **Products:** Add real product name, category, prices, quantity, accurate size/ingredients/usage and actual product photo. You can upload a JPG/PNG/WebP (max 5 MB) into Supabase Storage, then save. Alternatively enter an HTTPS image URL that you own or have rights to use. Uploading a new photo creates a separate asset; delete unused media only after verified backups and checking product references. Set Published and Featured as appropriate. Do not use AI sample atlas images as actual product photos. Unpublish discontinued items rather than deleting their IDs.
- **Settings:** Set support email, announcement, delivery charge, free delivery threshold (0 disables the threshold), accurate privacy/terms and return conditions. Shipping is currently a flat PKR charge; adjust it to actual courier pricing. If you choose bank transfer, enter only your verified receiving bank, account title and account number/IBAN. Never enter account login password, card details, OTP or PIN. Manual verification only.
- **Coupons:** create a percentage or fixed PKR discount, minimum subtotal and active flag. Disable promos when finished. A coupon applies before checking the free-delivery threshold. Tax inclusion is your responsibility; the store currently uses a single final selling price per item and has no separate tax engine.
- **Home photography:** the hero/category artwork is illustrative fictional imagery from the package. Change or remove it if your real products/branding differ. To change existing artwork without code, replace the image file with the same name and a 3×2 contact sheet, or ask for a branded update ZIP. Product photos are managed through admin.
- Preview the catalogue; verify mobile and desktop storefront, policies, bank details and contact email. Once all details are real, enable **Accept real orders**. The database defaults this setting to false. Never go live merely by switching config.js.

### Controlled live smoke test (required before taking customer orders)

Use a private test window, one real test product at a low price, a controlled delivery address and your own contact details:
1. Check that a logged-out visitor can browse but cannot view admin orders or edit products. Sign in to admin with a separate test customer (after SMTP setup) and verify it is denied.
2. Add 2 units, apply a test coupon, verify total and checkout with COD. Record initial stock, confirm it decrements by 2, and verify the private tracking code works when logged out. An arbitrary wrong code must fail.
3. In the admin, confirm the order and then cancel. Stock should return by 2 once. Save the cancelled order again; stock must not increase again. Order lines retain original name/prices even if catalogue prices change afterward.
4. Test bank checkout after verified details have been entered; do **not** make a real test transfer unless you intend to. Check the receipt shows the exact payment instruction, stays Unpaid initially, and admin can confirm after payment proof is independently verified. The store never collects card information or automatically moves any money.
5. Test a zero-stock product, a stale price, invalid coupon and attempted duplicate submit; ensure no wrong order or oversold stock occurs. Note that a retry using the same in-progress checkout request is safe, but customers should check with you before resubmitting after a lost confirmation.
6. Turn orders OFF if anything fails. Send screenshots of errors, redacting private tracking codes, passwords, API secrets, and real customer information. No one can guarantee production security from a source package alone.
7. Before larger public campaigns, add server-side bot protection / per-IP rate limiting (the included database guard limits orders per phone, but isn't a complete anti-bot system), monitor order abuse, enable strong owner account protection and implement verified backups. Test concurrent checkout on your real Supabase project. This zero-cost version is designed for controlled early-stage use, not an audited production platform.

## 5. Fulfilment workflow

The admin dashboard is the operational record, not your laptop or GitHub. Orders reserve stock transactionally. Manually review and confirm; update status Pending → Confirmed → Processing → Shipped → Delivered. Mark payment Paid only after COD/courier collection or independently checking that the bank transfer actually cleared. For cancellation, the order is closed and inventory restored once (delivered orders cannot be cancelled via this workflow). A status of Refunded is only a record of a refund you've actually processed outside the system. Private guest tracking codes are given on-screen after checkout, not sent automatically by email/SMS. Customers should save their tracking code and contact the support email for assistance. No courier API/tracking-number integration, automated invoices, online card gateway, SMS or order email service is configured. You may add these later.

## 6. Update code WITHOUT disturbing customer records

1. Keep this repository as your permanent project. Do not make a new Supabase database to update the design.
2. Before applying a future update ZIP: commit all current files; make a separate private backup (never commit private DB data). Save a copy of `config.js` separately.
3. Extract a future ZIP into a **separate temporary folder**. Merge only the files specified in its update instructions into your original project. Preserve your live `config.js`, your product images if stored locally, and custom branding/policies. Do not copy over `.git`.
4. An ordinary frontend update never touches the database. Only run an explicitly documented newer migration, e.g. `002_...`, after a backup and test. Do not run reset, drop or truncate commands. This initial migration can safely re-run on its own unmodified v1 schema; use forward migrations if the schema evolves.
5. Open index.html in a separate demo copy and verify changes. GitHub Desktop → confirm file diff → Commit to main → Push origin. Cloudflare builds the new site. If a code-only deploy has an issue, roll it back to prior commit/deployment; do not revert the DB unless following a tested migration recovery plan.
6. Supabase records and Storage assets stay in the same project. If you later buy hosting, you can redeploy only the website files (index.html, admin.html, CSS, JS, _headers and assets; omit the SETUP folder) on any HTTPS static hosting provider and update domain DNS. Update Supabase auth redirect URLs, CORS/CSP settings as needed and test login/checkout.
7. If you migrate the BACKEND, export the full PostgreSQL schema and data, customer/order relationships, coupons, admin roles, authentication users and product storage files via supported backup/migration tools (e.g. Supabase migration guides). Export authentication securely; switching auth providers may require password resets. Update app integration and URLs on the target, test permissions and order totals, then switch the live DNS. Supabase Auth/Storage are service-specific; database is standard Postgres, but a different backend provider needs adaptation. An admin CSV export is useful for reconciliation and NOT a complete restorable backup. Do not store any real customer data in GitHub.
8. Domain later: buy and register under your own name/account; in Cloudflare Pages add the custom domain and follow DNS instructions. Redirect old address as appropriate. Keep the repository; no rebuild from scratch.

## 7. Files map

| File / folder | Purpose |
|---|---|
| index.html | Double-click to open the store; footer link opens admin |
| routes.js | Same-page admin routing |
| styles.css | Responsive beauty design |
| admin.html / admin.css | Admin interface |
| store.js / admin.js | Store + admin functionality |
| api.js | Local preview and Supabase REST/Auth integration |
| data.js | Sample data (demo only) |
| config.js | Public project URL/key and mode: preserve during updates |
| _headers | Cloudflare security headers (adjust connect-src if backend changes) |
| assets | AI-generated sample photography and OFL display fonts |
| SETUP/supabase/migrations/001_store.sql | Schema, access policies, order functions, storage rules |
| SETUP/tests/store.test.mjs | Dependency-free API/data flow tests |
| SETUP/tests/browser_test.py | Optional desktop/mobile Playwright smoke test |
| SETUP/TEST_REPORT.md | Test status and known limitations |

Optional developer-only checks: `node --test SETUP/tests/store.test.mjs`. Node.js is not needed for the actual site. Browser smoke tests require optional Python Playwright and an installed Chromium; see test script. The actual Supabase integration must be configured and tested with your credentials; no live account was supplied for this package.

Official references (verified 30 December 2026):
- Cloudflare static deployment: https://developers.cloudflare.com/pages/framework-guides/deploy-anything/
- Cloudflare free limits: https://developers.cloudflare.com/pages/platform/limits/
- Supabase free project pausing: https://supabase.com/docs/guides/platform/free-project-pausing
- Supabase SMTP: https://supabase.com/docs/guides/auth/auth-smtp
- Supabase backup information: https://supabase.com/docs/guides/platform/backups
