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
- QR section uses `qrcode.react`; QR points to public route `/r/[slug]` with download-as-PNG button.
- Optimistic UI for toggles: immediate reflection in both panel and public menu; rollback + notice on failure.
- Sold-out items render grayed/struck with "Agotado hoy", sorted last.

## Decisions, constraints & rationale

- Supabase clients split under `lib/supabase` (browser + server); admin pages use the browser client to avoid cookie/SSR issues encountered earlier. Client setup verified clean: no proxies or custom URLs; URLs come only from env vars.
- Dependencies: `@supabase/supabase-js`, `@supabase/ssr`, `qrcode.react`.
- Credentials only via env vars (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`); never hardcode.
- Data model: restaurant (name, slug, owner_id), daily menu tied to date with published flag + note, `daily_menu_items` with category, price, `sold_out` boolean, explicit sort order.
- Auth linkage: user's `id` stored as `owner_id` on restaurant; admin dashboard scopes to restaurant owned by logged-in user.
- Test owner account: `dueno@demo.com` / `password123`, linked to "Restaurante Demo" (`demo` slug).
- App talks to Supabase via HTTPS REST API, not direct Postgres/pooler — no connection-string changes needed.
- DNS `ENOTFOUND` on Vercel (`zdpglapdbnelmepsrmo.supabase.co`) diagnosed as environment/deployment issue, not code: fix = verify exact env var values in Vercel (copied from Supabase panel), confirm Supabase project is Active, then redeploy. Fallback debugging: temporary log printing whether `NEXT_PUBLIC_SUPABASE_URL` is defined (not its value).

## Open questions & assumptions

- QR base URL is placeholder (`https://tu-dominio.com/r/demo`); production domain/app URL config unresolved.
- Admin CRUD for dishes/menus (create, edit, publish) is the proposed next step — not built.
- Whether sold_out should auto-reset daily or be manual only.
- Orders/mesas flow still out of scope; tables/orders schema not designed.
- Whether role-based access beyond owner (staff accounts) will be needed.
- Pending: confirm the Vercel ENOTFOUND issue is resolved after env-var fix + redeploy.