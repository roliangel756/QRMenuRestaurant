import { notFound } from 'next/navigation';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import type { DailyMenuItem, Dish, Restaurant } from '@/types/supabase';

type MenuItem = DailyMenuItem & { dish: Dish };

export const dynamic = 'force-dynamic';

function createClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}

interface PageProps {
  params: {
    slug: string;
  };
}

function formatPrice(value: number): string {
  return new Intl.NumberFormat('es', {
    style: 'currency',
    currency: 'EUR',
  }).format(value);
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat('es', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export default async function PublicMenuPage({ params }: PageProps) {
  const { slug } = params;
  const supabase = createClient();

  const { data: restaurant, error: restaurantError } = await supabase
    .from('restaurants')
    .select('id, slug, name')
    .eq('slug', slug)
    .maybeSingle<Restaurant>();

  if (restaurantError) {
    return (
      <main className="min-h-screen bg-neutral-50 flex items-center justify-center px-4">
        <p className="text-neutral-600 text-center">
          Hubo un problema al cargar el menú. Inténtalo de nuevo más tarde.
        </p>
      </main>
    );
  }

  if (!restaurant) {
    notFound();
  }

  const today = new Date().toISOString().slice(0, 10);

  const { data: menu } = await supabase
    .from('daily_menus')
    .select('id, notes')
    .eq('restaurant_id', restaurant.id)
    .eq('menu_date', today)
    .eq('published', true)
    .maybeSingle<{ id: string; notes: string | null }>();

  let items: MenuItem[] = [];
  if (menu) {
    const { data: menuItems } = await supabase
      .from('daily_menu_items')
      .select(
        `id, daily_menu_id, dish_id, price_override, sold_out, sort_order,
         dish:dishes ( id, restaurant_id, name, description, category, base_price, image_url, active, created_at )`
      )
      .eq('daily_menu_id', menu.id)
      .order('sort_order', { ascending: true })
      .returns<MenuItem[]>();
    items = Array.isArray(menuItems) ? (menuItems as MenuItem[]) : [];
  }

  const available = items.filter((item) => !item.sold_out);
  const grouped = available.reduce<Record<string, MenuItem[]>>((acc, item) => {
    const category = item.dish.category;
    if (!acc[category]) acc[category] = [];
    acc[category].push(item);
    return acc;
  }, {});
  const categories = Object.keys(grouped);
  const soldOut = items.filter((item) => item.sold_out);

  return (
    <main className="min-h-screen bg-neutral-50 text-neutral-900">
      <header className="bg-white border-b border-neutral-200">
        <div className="max-w-xl mx-auto px-5 py-10 text-center">
          <h1 className="text-3xl font-semibold tracking-tight">
            {restaurant.name}
          </h1>
          <p className="mt-2 text-sm text-neutral-500 capitalize">
            {formatDate(new Date())}
          </p>
        </div>
      </header>

      <div className="max-w-xl mx-auto px-5 pb-16">
        {!menu ? (
          <div className="mt-16 text-center px-6 py-14 bg-white rounded-2xl border border-neutral-200">
            <p className="text-4xl" aria-hidden="true">
              🍽️
            </p>
            <p className="mt-4 text-neutral-600">
              Aún no hemos publicado el menú de hoy. ¡Vuelve pronto!
            </p>
          </div>
        ) : (
          <>
            {menu.notes && (
              <div className="mt-6 px-4 py-3 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-900">
                {menu.notes}
              </div>
            )}

            {categories.map((category) => (
              <section key={category} className="mt-10">
                <h2 className="text-xs font-semibold uppercase tracking-widest text-neutral-500 border-b border-neutral-200 pb-2">
                  {category}
                </h2>
                <ul className="divide-y divide-neutral-100">
                  {grouped[category].map((item) => (
                    <li key={item.id} className="py-4 flex justify-between gap-4">
                      <div className="min-w-0">
                        <p className="font-medium">{item.dish.name}</p>
                        {item.dish.description && (
                          <p className="mt-1 text-sm text-neutral-500 leading-relaxed">
                            {item.dish.description}
                          </p>
                        )}
                      </div>
                      <p className="font-medium whitespace-nowrap">
                        {formatPrice(
                          item.price_override ?? item.dish.base_price
                        )}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            ))}

            {soldOut.length > 0 && (
              <section className="mt-10">
                <h2 className="text-xs font-semibold uppercase tracking-widest text-neutral-500 border-b border-neutral-200 pb-2">
                  Agotado
                </h2>
                <ul className="divide-y divide-neutral-100">
                  {soldOut.map((item) => (
                    <li
                      key={item.id}
                      className="py-4 flex justify-between gap-4 text-neutral-400"
                    >
                      <div className="min-w-0">
                        <p className="font-medium line-through">
                          {item.dish.name}
                        </p>
                        <p className="mt-1 text-xs uppercase tracking-wide">
                          Agotado hoy
                        </p>
                      </div>
                      <p className="font-medium line-through whitespace-nowrap">
                        {formatPrice(
                          item.price_override ?? item.dish.base_price
                        )}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
