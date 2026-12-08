'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import { createClient } from '@/lib/supabase/client';
import type { DailyMenuItem, Dish } from '@/types/supabase';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

type MenuItem = DailyMenuItem & { dish: Dish };

interface RestaurantInfo {
  id: string;
  name: string;
  slug: string;
}

export default function AdminPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [restaurant, setRestaurant] = useState<RestaurantInfo | null>(null);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const supabase = createClient();
      const { data: sessionData } = await supabase.auth.getSession();

      if (!sessionData.session) {
        router.replace('/admin/login');
        return;
      }

      const userId = sessionData.session.user.id;

      const { data: restaurantRow, error: restaurantError } = await supabase
        .from('restaurants')
        .select('id, name, slug')
        .eq('owner_id', userId)
        .maybeSingle<RestaurantInfo>();

      if (cancelled) return;

      if (restaurantError || !restaurantRow) {
        setError('No se encontró un restaurante asociado a tu cuenta.');
        setLoading(false);
        return;
      }

      setRestaurant(restaurantRow);

      const today = new Date().toISOString().slice(0, 10);
      const { data: menuRow } = await supabase
        .from('daily_menus')
        .select('id')
        .eq('restaurant_id', restaurantRow.id)
        .eq('menu_date', today)
        .maybeSingle<{ id: string }>();

      if (!menuRow) {
        setLoading(false);
        return;
      }

      setMenuId(menuRow.id);

      const { data: menuItems } = await supabase
        .from('daily_menu_items')
        .select(
          `id, daily_menu_id, dish_id, price_override, sold_out, sort_order,
           dish:dishes ( id, restaurant_id, name, description, category, base_price, image_url, active, created_at )`
        )
        .eq('daily_menu_id', menuRow.id)
        .order('sort_order', { ascending: true })
        .returns<MenuItem[]>();

      if (!cancelled) {
        setItems(menuItems ?? []);
        setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const toggleSoldOut = useCallback(
    async (item: MenuItem, soldOut: boolean) => {
      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, sold_out: soldOut } : i))
      );

      const supabase = createClient();
      const { error: updateError } = await supabase
        .from('daily_menu_items')
        .update({ sold_out: soldOut } as never)
        .eq('id', item.id);

      if (updateError) {
        setItems((prev) =>
          prev.map((i) =>
            i.id === item.id ? { ...i, sold_out: !soldOut } : i
          )
        );
        setError('No se pudo actualizar el plato. Inténtalo de nuevo.');
      }
    },
    []
  );

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace('/admin/login');
  }

  function downloadQr() {
    if (!restaurant) return;
    const svg = document.getElementById('restaurant-qr');
    if (!svg) return;

    const xml = new XMLSerializer().serializeToString(svg);
    const img = new Image();
    const svgBlob = new Blob([xml], {
      type: 'image/svg+xml;charset=utf-8',
    });
    const url = URL.createObjectURL(svgBlob);

    img.onload = () => {
      const canvas = document.createElement('canvas');
      const size = 512;
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, 0, 0, size, size);
        const a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = `qr-${restaurant.slug}.png`;
        a.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-neutral-50 px-5 py-10">
        <div className="max-w-xl mx-auto space-y-4">
          <Skeleton className="h-10 w-2/3" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      </main>
    );
  }

  const publicUrl =
    restaurant && typeof window !== 'undefined'
      ? `${window.location.origin}/r/${restaurant.slug}`
      : '';

  return (
    <main className="min-h-screen bg-neutral-50 text-neutral-900">
      <header className="bg-white border-b border-neutral-200">
        <div className="max-w-xl mx-auto px-5 py-6 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">
              {restaurant?.name ?? 'Panel'}
            </h1>
            <p className="text-sm text-neutral-500">Panel de administración</p>
          </div>
          <Button variant="outline" size="sm" onClick={handleSignOut}>
            Salir
          </Button>
        </div>
      </header>

      <div className="max-w-xl mx-auto px-5 py-8 pb-16 space-y-8">
        {error && (
          <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
            {error}
          </p>
        )}

        <section>
          <h2 className="text-xs font-semibold uppercase tracking-widest text-neutral-500 border-b border-neutral-200 pb-2">
            Menú de hoy
          </h2>
          {items.length === 0 ? (
            <p className="mt-4 text-sm text-neutral-500">
              No hay menú publicado para hoy.
            </p>
          ) : (
            <ul className="divide-y divide-neutral-100 mt-2">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="py-4 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p
                      className={`font-medium ${
                        item.sold_out ? 'text-neutral-400 line-through' : ''
                      }`}
                    >
                      {item.dish.name}
                    </p>
                    <p className="text-xs text-neutral-500">
                      {item.dish.category}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-neutral-600">
                      {item.sold_out ? 'Agotado' : 'Disponible'}
                    </span>
                    <Switch
                      checked={!item.sold_out}
                      onCheckedChange={(checked) =>
                        toggleSoldOut(item, !checked)
                      }
                      aria-label={
                        item.sold_out
                          ? `Marcar ${item.dish.name} como disponible`
                          : `Marcar ${item.dish.name} como agotado`
                      }
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {restaurant && (
          <section>
            <h2 className="text-xs font-semibold uppercase tracking-widest text-neutral-500 border-b border-neutral-200 pb-2">
              Código QR del menú
            </h2>
            <div className="mt-6 flex flex-col items-center gap-4">
              <div className="bg-white p-4 rounded-2xl border border-neutral-200">
                <QRCodeSVG
                  id="restaurant-qr"
                  value={publicUrl}
                  size={200}
                  level="M"
                />
              </div>
              <p className="text-sm text-neutral-500 text-center break-all">
                Escanea para abrir {publicUrl}
              </p>
              <Button variant="outline" onClick={downloadQr}>
                Descargar QR
              </Button>
            </div>
          </section>
        )}

        <section className="text-center">
          <Link
            href={`/r/${restaurant?.slug ?? ''}`}
            className="text-sm text-neutral-500 underline underline-offset-4 hover:text-neutral-800"
          >
            Ver menú público
          </Link>
        </section>
      </div>
    </main>
  );
}
