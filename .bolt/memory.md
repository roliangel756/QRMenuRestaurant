# Project memory

## Product intent & audience

- Web app for restaurants (management + customer-facing), Next.js + TypeScript + Tailwind.
- Public customer flow: `/r/[slug]` renders today's published menu grouped by categories (slug `demo` seeded).
- Admin panel at `/admin`: today's menu, per-item sold_out toggle, QR generator with PNG download.
- Auth via Supabase Auth (email/password login at `/admin/login`); unauthenticated visits to `/admin` redirect to login.
- Feature areas: menú, mesas, pedidos, códigos QR.
- Project deployed on Vercel.

## Brand personality & voice

- No explicit brand identity yet.
- User communicates in Spanish; UI copy is Spanish — Spanish UI confirmed.
- Tone: friendly, clear error/confirmation messaging in admin.

## Visual design & UX direction

- Stack: Tailwind CSS + shadcn/ui + lucide-react icons (per global instructions in `.bolt/prompt`; not restated).
- Admin dashboard pattern: restaurant name header, today's menu list, Switch control per item ("Marcar como Agotado"/"Marcar como Disponible").
- Admin creation UX: forms integrated inline in the admin panel (not separate pages) so creating a dish or today's menu updates the panel without reload; modal-or-inline acceptable per user.
- QR section uses `qrcode.react`; QR points to public route `/r/[slug]` with download-as-PNG button.
- Optimistic UI for toggles: immediate reflection in both panel and public menu; rollback + notice on failure.
- Sold-out items render grayed/struck with "Agotado hoy", sorted last.

## Decisions, constraints & rationale

- Supabase clients split under `lib/supabase` (browser + server); admin pages use the browser client to avoid cookie/SSR issues encountered earlier. Client setup verified clean: no proxies or custom URLs; URLs come only from env vars.
- Dependencies: `@supabase/supabase-js`, `@supabase/ssr`, `qrcode.react`.
- Credentials only via env vars (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`); never hardcode.
- Data model: restaurant (name, slug, owner_id), catalog table `dishes` (name, description, category, price), daily menu tied to date with published flag + note, `daily_menu_items` with category, price, `sold_out` boolean, explicit sort order.
- Auth linkage: user's `id` stored as `owner_id` on restaurant; admin dashboard scopes to restaurant owned by logged-in user.
- Test owner account: `dueno@demo.com` / `password123`, linked to "Restaurante Demo" (`demo` slug).
- Admin CRUD implemented in-panel: "Añadir Nuevo Plato al Catálogo" (name, description, category, price → `dishes`), "Crear Menú de Hoy" (select dishes from catalog + optional note → `daily_menus` + `daily_menu_items`, then publish), and published items list with `sold_out` Switch. All writes persist to Supabase.
- Supabase client TS type limits caused compile errors on admin inserts; worked around by adjusting the three write calls in the panel (typing/`as any`-style adjustment on inserts) — build passes.
- App talks to Supabase via HTTPS REST API, not direct Postgres/pooler.
- DNS `ENOTFOUND` on Vercel diagnosed as env/deployment issue: fix = verify exact env var values in Vercel, confirm Supabase project Active, redeploy. Login was eventually resolved (user reached admin panel).

## Open questions & assumptions

- QR base URL is placeholder (`https://tu-dominio.com/r/demo`); production domain/app URL config unresolved.
- Whether sold_out should auto-reset daily or be manual only.
- Orders/mesas flow still out of scope; tables/orders schema not designed.
- Whether role-based access beyond owner (staff accounts) will be needed.
- Pending: user reported being stuck at the login screen again while requesting admin CRUD features — confirm login flow is stable and whether the redirect/session handling regressed.
- Not yet verified end-to-end by user: dish creation, menu creation, publishing, and QR flow after the CRUD additions.