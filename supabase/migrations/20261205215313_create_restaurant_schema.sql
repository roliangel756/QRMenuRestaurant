/*
# Create restaurant menu schema

1. New Tables
- `restaurants`: the restaurant businesses using the app.
  - `id` (uuid, primary key)
  - `slug` (text, unique, not null) — used in public URLs like /r/[slug]
  - `name` (text, not null)
  - `owner_id` (uuid, references auth.users) — nullable until staff accounts exist
  - `created_at` (timestamptz, default now)
- `dishes`: reusable dishes belonging to a restaurant.
  - `id` (uuid, primary key)
  - `restaurant_id` (uuid, not null, FK -> restaurants ON DELETE CASCADE)
  - `name` (text, not null)
  - `description` (text)
  - `category` (text, not null)
  - `base_price` (numeric, not null)
  - `image_url` (text)
  - `active` (boolean, default true)
  - `created_at` (timestamptz, default now)
- `daily_menus`: a menu published for a specific date.
  - `id` (uuid, primary key)
  - `restaurant_id` (uuid, not null, FK -> restaurants ON DELETE CASCADE)
  - `menu_date` (date, not null)
  - `published` (boolean, default false)
  - `notes` (text)
  - `created_at` (timestamptz, default now)
- `daily_menu_items`: line items of a daily menu, referencing a dish.
  - `id` (uuid, primary key)
  - `daily_menu_id` (uuid, not null, FK -> daily_menus ON DELETE CASCADE)
  - `dish_id` (uuid, not null, FK -> dishes ON DELETE CASCADE)
  - `price_override` (numeric) — when set, shown instead of the dish base price
  - `sold_out` (boolean, default false)
  - `sort_order` (integer, default 0)

2. Indexes
- `dishes(restaurant_id)`, `daily_menus(restaurant_id, menu_date)`, `daily_menu_items(daily_menu_id)` for the public menu query.

3. Security
- RLS enabled on all four tables.
- Public read (anon + authenticated): menu data is intentionally public — visitors scan a QR and view today's published menu.
- Owner-scoped writes for `authenticated` users (via restaurants.owner_id) for future staff dashboard.
- Grants: SELECT for anon + authenticated; INSERT/UPDATE/DELETE for authenticated only.

4. Notes
- The public page filters `published = true` in its query; RLS allows reading all rows so staff tooling can reuse the same tables later.
*/

CREATE TABLE IF NOT EXISTS restaurants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  owner_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS dishes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  category text NOT NULL,
  base_price numeric(10, 2) NOT NULL,
  image_url text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS daily_menus (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  menu_date date NOT NULL,
  published boolean NOT NULL DEFAULT false,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, menu_date)
);

CREATE TABLE IF NOT EXISTS daily_menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  daily_menu_id uuid NOT NULL REFERENCES daily_menus(id) ON DELETE CASCADE,
  dish_id uuid NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
  price_override numeric(10, 2),
  sold_out boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  UNIQUE (daily_menu_id, dish_id)
);

CREATE INDEX IF NOT EXISTS idx_dishes_restaurant ON dishes(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_daily_menus_restaurant_date ON daily_menus(restaurant_id, menu_date);
CREATE INDEX IF NOT EXISTS idx_daily_menu_items_menu ON daily_menu_items(daily_menu_id);

ALTER TABLE restaurants ENABLE ROW LEVEL SECURITY;
ALTER TABLE dishes ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_menus ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_menu_items ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON restaurants, dishes, daily_menus, daily_menu_items TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON restaurants, dishes, daily_menus, daily_menu_items TO authenticated;

-- Public read: menu data is intentionally public (QR-scanned menus)
DROP POLICY IF EXISTS "Public can read restaurants" ON restaurants;
CREATE POLICY "Public can read restaurants" ON restaurants
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public can read dishes" ON dishes;
CREATE POLICY "Public can read dishes" ON dishes
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public can read daily menus" ON daily_menus;
CREATE POLICY "Public can read daily menus" ON daily_menus
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public can read daily menu items" ON daily_menu_items;
CREATE POLICY "Public can read daily menu items" ON daily_menu_items
FOR SELECT TO anon, authenticated USING (true);

-- Owner-scoped writes for the future staff dashboard
DROP POLICY IF EXISTS "Owner can insert restaurants" ON restaurants;
CREATE POLICY "Owner can insert restaurants" ON restaurants
FOR INSERT TO authenticated WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Owner can update own restaurant" ON restaurants;
CREATE POLICY "Owner can update own restaurant" ON restaurants
FOR UPDATE TO authenticated
USING (auth.uid() = owner_id)
WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Owner can delete own restaurant" ON restaurants;
CREATE POLICY "Owner can delete own restaurant" ON restaurants
FOR DELETE TO authenticated
USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Owner can insert dishes" ON dishes;
CREATE POLICY "Owner can insert dishes" ON dishes
FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM restaurants WHERE restaurants.id = dishes.restaurant_id AND restaurants.owner_id = auth.uid()));

DROP POLICY IF EXISTS "Owner can update dishes" ON dishes;
CREATE POLICY "Owner can update dishes" ON dishes
FOR UPDATE TO authenticated
USING (EXISTS (SELECT 1 FROM restaurants WHERE restaurants.id = dishes.restaurant_id AND restaurants.owner_id = auth.uid()))
WITH CHECK (EXISTS (SELECT 1 FROM restaurants WHERE restaurants.id = dishes.restaurant_id AND restaurants.owner_id = auth.uid()));

DROP POLICY IF EXISTS "Owner can delete dishes" ON dishes;
CREATE POLICY "Owner can delete dishes" ON dishes
FOR DELETE TO authenticated
USING (EXISTS (SELECT 1 FROM restaurants WHERE restaurants.id = dishes.restaurant_id AND restaurants.owner_id = auth.uid()));

DROP POLICY IF EXISTS "Owner can insert daily menus" ON daily_menus;
CREATE POLICY "Owner can insert daily menus" ON daily_menus
FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM restaurants WHERE restaurants.id = daily_menus.restaurant_id AND restaurants.owner_id = auth.uid()));

DROP POLICY IF EXISTS "Owner can update daily menus" ON daily_menus;
CREATE POLICY "Owner can update daily menus" ON daily_menus
FOR UPDATE TO authenticated
USING (EXISTS (SELECT 1 FROM restaurants WHERE restaurants.id = daily_menus.restaurant_id AND restaurants.owner_id = auth.uid()))
WITH CHECK (EXISTS (SELECT 1 FROM restaurants WHERE restaurants.id = daily_menus.restaurant_id AND restaurants.owner_id = auth.uid()));

DROP POLICY IF EXISTS "Owner can delete daily menus" ON daily_menus;
CREATE POLICY "Owner can delete daily menus" ON daily_menus
FOR DELETE TO authenticated
USING (EXISTS (SELECT 1 FROM restaurants WHERE restaurants.id = daily_menus.restaurant_id AND restaurants.owner_id = auth.uid()));

DROP POLICY IF EXISTS "Owner can insert daily menu items" ON daily_menu_items;
CREATE POLICY "Owner can insert daily menu items" ON daily_menu_items
FOR INSERT TO authenticated
WITH CHECK (EXISTS (
  SELECT 1 FROM daily_menus
  JOIN restaurants ON restaurants.id = daily_menus.restaurant_id
  WHERE daily_menus.id = daily_menu_items.daily_menu_id AND restaurants.owner_id = auth.uid()
));

DROP POLICY IF EXISTS "Owner can update daily menu items" ON daily_menu_items;
CREATE POLICY "Owner can update daily menu items" ON daily_menu_items
FOR UPDATE TO authenticated
USING (EXISTS (
  SELECT 1 FROM daily_menus
  JOIN restaurants ON restaurants.id = daily_menus.restaurant_id
  WHERE daily_menus.id = daily_menu_items.daily_menu_id AND restaurants.owner_id = auth.uid()
))
WITH CHECK (EXISTS (
  SELECT 1 FROM daily_menus
  JOIN restaurants ON restaurants.id = daily_menus.restaurant_id
  WHERE daily_menus.id = daily_menu_items.daily_menu_id AND restaurants.owner_id = auth.uid()
));

DROP POLICY IF EXISTS "Owner can delete daily menu items" ON daily_menu_items;
CREATE POLICY "Owner can delete daily menu items" ON daily_menu_items
FOR DELETE TO authenticated
USING (EXISTS (
  SELECT 1 FROM daily_menus
  JOIN restaurants ON restaurants.id = daily_menus.restaurant_id
  WHERE daily_menus.id = daily_menu_items.daily_menu_id AND restaurants.owner_id = auth.uid()
));
