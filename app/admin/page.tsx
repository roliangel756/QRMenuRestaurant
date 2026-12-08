'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import { createClient } from '@/lib/supabase/client';
import type { DailyMenuItem, Dish } from '@/types/supabase';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface MenuItem extends DailyMenuItem {
  dish: Dish;
}

interface RestaurantInfo {
  id: string;
  name: string;
  slug: string;
}

interface DishForm {
  name: string;
  description: string;
  category: string;
  basePrice: string;
}

const initialDishForm: DishForm = {
  name: '',
  description: '',
  category: 'Platos de fondo',
  basePrice: '',
};

function sortDishes(dishes: Dish[]): Dish[] {
  return [...dishes].sort((a, b) =>
    `${a.category}-${a.name}`.localeCompare(`${b.category}-${b.name}`, 'es')
  );
}

export default function AdminPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [restaurant, setRestaurant] = useState<RestaurantInfo | null>(null);
  const [catalog, setCatalog] = useState<Dish[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [menuDialogOpen, setMenuDialogOpen] = useState(false);
  const [dishDialogOpen, setDishDialogOpen] = useState(false);
  const [selectedDishIds, setSelectedDishIds] = useState<string[]>([]);
  const [menuNotes, setMenuNotes] = useState('');
  const [dishForm, setDishForm] = useState<DishForm>(initialDishForm);
  const [savingDish, setSavingDish] = useState(false);
  const [savingMenu, setSavingMenu] = useState(false);

  const loadMenuData = useCallback(async (restaurantId: string) => {
    const supabase = createClient();
    const today = new Date().toISOString().slice(0, 10);
    const { data: menuRow, error: menuError } = await supabase
      .from('daily_menus')
      .select('id, notes')
      .eq('restaurant_id', restaurantId)
      .eq('menu_date', today)
      .maybeSingle<{ id: string; notes: string | null }>();

    if (menuError) {
      setError('No se pudo cargar el menú de hoy.');
      return;
    }

    if (!menuRow) {
      setMenuId(null);
      setItems([]);
      return;
    }

    setMenuId(menuRow.id);
    setMenuNotes(menuRow.notes ?? '');

    const { data: menuItems, error: itemsError } = await supabase
      .from('daily_menu_items')
      .select(
        `id, daily_menu_id, dish_id, price_override, sold_out, sort_order,
         dish:dishes ( id, restaurant_id, name, description, category, base_price, image_url, active, created_at )`
      )
      .eq('daily_menu_id', menuRow.id)
      .order('sort_order', { ascending: true })
      .returns<MenuItem[]>();

    if (itemsError) {
      setError('No se pudieron cargar los platos del menú.');
      return;
    }

    setItems(menuItems ?? []);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const supabase = createClient();
      const { data: sessionData } = await supabase.auth.getSession();

      if (!sessionData.session) {
        router.replace('/admin/login');
        return;
      }

      const { data: restaurantRow, error: restaurantError } = await supabase
        .from('restaurants')
        .select('id, name, slug')
        .eq('owner_id', sessionData.session.user.id)
        .maybeSingle<RestaurantInfo>();

      if (cancelled) return;

      if (restaurantError || !restaurantRow) {
        setError('No se encontró un restaurante asociado a tu cuenta.');
        setLoading(false);
        return;
      }

      const { data: dishes, error: dishesError } = await supabase
        .from('dishes')
        .select(
          'id, restaurant_id, name, description, category, base_price, image_url, active, created_at'
        )
        .eq('restaurant_id', restaurantRow.id)
        .eq('active', true)
        .order('category', { ascending: true })
        .order('name', { ascending: true })
        .returns<Dish[]>();

      if (cancelled) return;

      setRestaurant(restaurantRow);
      setCatalog(dishes ?? []);

      if (dishesError) {
        setError('No se pudo cargar el catálogo de platos.');
      }

      await loadMenuData(restaurantRow.id);
      if (!cancelled) setLoading(false);
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [loadMenuData, router]);

  const toggleSoldOut = useCallback(
    async (item: MenuItem, soldOut: boolean) => {
      setItems((prev) =>
        prev.map((current) =>
          current.id === item.id ? { ...current, sold_out: soldOut } : current
        )
      );

      const supabase = createClient();
      const { error: updateError } = await supabase
        .from('daily_menu_items')
        .update({ sold_out: soldOut } as never)
        .eq('id', item.id);

      if (updateError) {
        setItems((prev) =>
          prev.map((current) =>
            current.id === item.id
              ? { ...current, sold_out: !soldOut }
              : current
          )
        );
        setError('No se pudo actualizar el plato. Inténtalo de nuevo.');
      }
    },
    []
  );

  function toggleDishSelection(dishId: string) {
    setSelectedDishIds((current) =>
      current.includes(dishId)
        ? current.filter((id) => id !== dishId)
        : [...current, dishId]
    );
  }

  async function handleCreateDish(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!restaurant) return;

    const price = Number.parseFloat(dishForm.basePrice.replace(',', '.'));
    if (!Number.isFinite(price) || price < 0) {
      setError('Introduce un precio válido para el plato.');
      return;
    }

    setSavingDish(true);
    setError(null);
    setNotice(null);

    const supabase = createClient();
    const { data: dish, error: insertError } = await supabase
      .from('dishes')
      .insert({
        restaurant_id: restaurant.id,
        name: dishForm.name.trim(),
        description: dishForm.description.trim() || null,
        category: dishForm.category.trim(),
        base_price: price,
        image_url: null,
        active: true,
      } as never)
      .select(
        'id, restaurant_id, name, description, category, base_price, image_url, active, created_at'
      )
      .maybeSingle<Dish>();

    setSavingDish(false);

    if (insertError || !dish) {
      setError('No se pudo guardar el plato. Revisa los datos e inténtalo de nuevo.');
      return;
    }

    setCatalog((current) => sortDishes([...current, dish]));
    setDishForm(initialDishForm);
    setDishDialogOpen(false);
    setNotice(`${dish.name} se añadió al catálogo.`);
  }

  async function handleCreateMenu(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!restaurant || selectedDishIds.length === 0) {
      setError('Selecciona al menos un plato para crear el menú.');
      return;
    }

    setSavingMenu(true);
    setError(null);
    setNotice(null);

    const supabase = createClient();
    const today = new Date().toISOString().slice(0, 10);
    const { data: menu, error: menuError } = await supabase
      .from('daily_menus')
      .insert({
        restaurant_id: restaurant.id,
        menu_date: today,
        published: true,
        notes: menuNotes.trim() || null,
      } as never)
      .select('id')
      .maybeSingle<{ id: string }>();

    if (menuError || !menu) {
      setSavingMenu(false);
      setError(
        menuError?.code === '23505'
          ? 'Ya existe un menú para hoy.'
          : 'No se pudo crear el menú. Inténtalo de nuevo.'
      );
      return;
    }

    const menuItems = selectedDishIds.map((dishId, index) => ({
      daily_menu_id: menu.id,
      dish_id: dishId,
      price_override: null,
      sold_out: false,
      sort_order: index,
    }));
    const { error: itemsError } = await supabase
      .from('daily_menu_items')
      .insert(menuItems as never);

    if (itemsError) {
      await supabase.from('daily_menus').delete().eq('id', menu.id);
      setSavingMenu(false);
      setError('No se pudieron añadir los platos al menú. Inténtalo de nuevo.');
      return;
    }

    await loadMenuData(restaurant.id);
    setSelectedDishIds([]);
    setMenuDialogOpen(false);
    setSavingMenu(false);
    setNotice('El menú de hoy está publicado y listo para tus clientes.');
  }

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
    const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    img.onload = () => {
      const canvas = document.createElement('canvas');
      const size = 512;
      canvas.width = size;
      canvas.height = size;
      const context = canvas.getContext('2d');
      if (context) {
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, size, size);
        context.drawImage(img, 0, 0, size, size);
        const link = document.createElement('a');
        link.href = canvas.toDataURL('image/png');
        link.download = `qr-${restaurant.slug}.png`;
        link.click();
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
        {(error || notice) && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm ${
              error
                ? 'border-red-200 bg-red-50 text-red-700'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
            }`}
            role="status"
          >
            {error ?? notice}
          </div>
        )}

        <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-neutral-500">
                Gestión del menú
              </p>
              <h2 className="mt-1 text-lg font-semibold">
                {menuId ? 'Menú de hoy publicado' : 'Empieza con tu menú de hoy'}
              </h2>
              <p className="mt-1 text-sm text-neutral-500">
                {menuId
                  ? 'Puedes marcar cualquier plato como agotado cuando lo necesites.'
                  : 'Elige platos del catálogo y publícalos en pocos pasos.'}
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:items-end">
              <Button
                onClick={() => setMenuDialogOpen(true)}
                disabled={!restaurant || Boolean(menuId) || catalog.length === 0}
              >
                {menuId ? 'Menú de hoy creado' : 'Crear Menú de Hoy'}
              </Button>
              {catalog.length === 0 && !menuId && (
                <p className="text-xs text-neutral-500">
                  Añade un plato al catálogo primero.
                </p>
              )}
            </div>
          </div>
        </section>

        <section>
          <div className="flex items-end justify-between gap-4 border-b border-neutral-200 pb-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-neutral-500">
                Menú de hoy
              </p>
              <h2 className="mt-1 text-lg font-semibold">
                {items.length > 0 ? `${items.length} platos publicados` : 'Sin platos todavía'}
              </h2>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDishDialogOpen(true)}
            >
              Añadir Nuevo Plato al Catálogo
            </Button>
          </div>

          {items.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-neutral-300 bg-white px-6 py-12 text-center">
              <p className="text-sm text-neutral-500">
                {menuId
                  ? 'El menú de hoy no tiene platos añadidos.'
                  : 'Todavía no hay un menú publicado para hoy.'}
              </p>
              {!menuId && catalog.length > 0 && (
                <Button
                  className="mt-5"
                  onClick={() => setMenuDialogOpen(true)}
                >
                  Crear Menú de Hoy
                </Button>
              )}
            </div>
          ) : (
            <ul className="mt-2 divide-y divide-neutral-100 rounded-b-2xl bg-white px-4">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-4 py-4"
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

        <section className="rounded-2xl border border-neutral-200 bg-white p-5">
          <div className="flex items-center justify-between gap-4 border-b border-neutral-100 pb-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-neutral-500">
                Catálogo
              </p>
              <h2 className="mt-1 text-lg font-semibold">Tus platos</h2>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDishDialogOpen(true)}
            >
              Añadir plato
            </Button>
          </div>
          {catalog.length === 0 ? (
            <p className="py-6 text-sm text-neutral-500">
              Aún no tienes platos en el catálogo.
            </p>
          ) : (
            <ul className="divide-y divide-neutral-100">
              {catalog.map((dish) => (
                <li key={dish.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="font-medium">{dish.name}</p>
                    <p className="text-xs text-neutral-500">{dish.category}</p>
                  </div>
                  <p className="whitespace-nowrap text-sm text-neutral-600">
                    {Number(dish.base_price).toFixed(2)} €
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {restaurant && (
          <section>
            <h2 className="border-b border-neutral-200 pb-2 text-xs font-semibold uppercase tracking-widest text-neutral-500">
              Código QR del menú
            </h2>
            <div className="mt-6 flex flex-col items-center gap-4">
              <div className="rounded-2xl border border-neutral-200 bg-white p-4">
                <QRCodeSVG
                  id="restaurant-qr"
                  value={publicUrl}
                  size={200}
                  level="M"
                />
              </div>
              <p className="break-all text-center text-sm text-neutral-500">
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

      <Dialog open={dishDialogOpen} onOpenChange={setDishDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Añadir plato al catálogo</DialogTitle>
            <DialogDescription>
              Guarda un plato para poder incluirlo en los menús de tu restaurante.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateDish} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="dish-name">Nombre</Label>
              <Input
                id="dish-name"
                required
                value={dishForm.name}
                onChange={(event) =>
                  setDishForm((current) => ({ ...current, name: event.target.value }))
                }
                placeholder="Ej. Lomo Saltado"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="dish-description">Descripción</Label>
              <Textarea
                id="dish-description"
                value={dishForm.description}
                onChange={(event) =>
                  setDishForm((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
                placeholder="Ingredientes o una breve descripción"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="dish-category">Categoría</Label>
                <Input
                  id="dish-category"
                  required
                  value={dishForm.category}
                  onChange={(event) =>
                    setDishForm((current) => ({
                      ...current,
                      category: event.target.value,
                    }))
                  }
                  placeholder="Ej. Entradas"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="dish-price">Precio</Label>
                <Input
                  id="dish-price"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={dishForm.basePrice}
                  onChange={(event) =>
                    setDishForm((current) => ({
                      ...current,
                      basePrice: event.target.value,
                    }))
                  }
                  placeholder="0,00"
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDishDialogOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={savingDish}>
                {savingDish ? 'Guardando…' : 'Guardar plato'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={menuDialogOpen} onOpenChange={setMenuDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Crear Menú de Hoy</DialogTitle>
            <DialogDescription>
              Selecciona los platos que estarán disponibles hoy. El menú se publicará al guardarlo.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateMenu} className="space-y-5">
            <div className="space-y-3">
              <Label>Platos del catálogo</Label>
              <div className="max-h-64 space-y-2 overflow-y-auto rounded-xl border border-neutral-200 p-3">
                {catalog.map((dish) => {
                  const selected = selectedDishIds.includes(dish.id);
                  return (
                    <label
                      key={dish.id}
                      className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-3 transition-colors ${
                        selected
                          ? 'border-neutral-900 bg-neutral-50'
                          : 'border-transparent hover:bg-neutral-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleDishSelection(dish.id)}
                        className="h-4 w-4 accent-neutral-900"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">{dish.name}</span>
                        <span className="block text-xs text-neutral-500">
                          {dish.category} · {Number(dish.base_price).toFixed(2)} €
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
              <p className="text-xs text-neutral-500">
                {selectedDishIds.length} {selectedDishIds.length === 1 ? 'plato seleccionado' : 'platos seleccionados'}
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="menu-notes">Nota para tus clientes (opcional)</Label>
              <Textarea
                id="menu-notes"
                value={menuNotes}
                onChange={(event) => setMenuNotes(event.target.value)}
                placeholder="Ej. Incluye pan y bebida"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setMenuDialogOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={savingMenu || selectedDishIds.length === 0}
              >
                {savingMenu ? 'Publicando…' : 'Publicar menú'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  );
}
