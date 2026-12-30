DEMO BEAUTY — SIMPLE VERSION
============================

OPEN THE SHOP (NO INSTALLATION)
1. Right-click the ZIP and choose Extract All.
2. Open the extracted DEMO_Beauty_Simple folder.
3. Double-click index.html. It opens in your browser.
   Use Microsoft Edge or Google Chrome if Windows asks.
4. For admin, scroll to the bottom of the store and click Store admin.
   Click View storefront to return. Both use the very same index.html file.

No Node.js, terminal, npm, server or internet connection required for sample
store and admin. Keep the files and assets folder together. Do not open only
index.html directly from inside the ZIP. Demo records are browser-local;
keep the same browser and folder location, and avoid private browsing.
Some browsers can restrict file-based storage; use a normal browser profile.
Browser storage is not a secure or shared business database.

REAL STORE (LATER, FREE HOSTING OPTION)
At first the store is a sample preview. Do not collect real customer data,
accept actual orders, or publish payment instructions until the live
database, HTTPS hosting, real products and business settings are configured.
See SETUP/LIVE_SETUP.md for the database and publishing procedure.
The original Supabase migration is included in SETUP/supabase/migrations.
Only the public/anon project key goes in config.js (never a service-role key).
Live configuration and records must be preserved during future upgrades.

FILES
index.html     Store homepage + admin interface
admin.html     Shortcut to admin route
styles.css     Store design
admin.css      Admin design
config.js      Public database connection settings (demo by default)
data.js        Sample products
api.js         Shared data layer
routes.js      Page navigation
store.js       Shopping functions
admin.js       Administration functions
assets/        Product artwork, fonts
SETUP/         Optional live setup instructions and migration
