DEMO BEAUTY SIMPLE v1.1 — VALIDATION

PASS: all source JavaScript syntax checks.
PASS: seven automated tests covering catalogue, coupon and delivery totals,
checkout, idempotency, stock restoration, product updates, account history,
settings persistence, secure errors for incomplete live setup, escaping,
direct-file preview with no network, same-file admin route transitions.
PASS: all local scripts, styles and product artwork exist in root package;
Cloudflare static build copy command tested.

The complete visual/click-through browser test remains unverified because
the execution environment has no usable Chromium executable. A browser
smoke-test script is included for optional developer testing.
Live Supabase setup, database permissions/concurrency and hosted behavior
have not been tested using actual credentials, and must be verified before
real customer data or payments are accepted. Demo records use local
browser storage and are not real or shared business records.
