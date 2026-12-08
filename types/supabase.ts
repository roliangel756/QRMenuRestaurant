export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Restaurant {
  id: string;
  slug: string;
  name: string;
  owner_id: string | null;
  created_at: string;
}

export interface Dish {
  id: string;
  restaurant_id: string;
  name: string;
  description: string | null;
  category: string;
  base_price: number;
  image_url: string | null;
  active: boolean;
  created_at: string;
}

export interface DailyMenu {
  id: string;
  restaurant_id: string;
  menu_date: string;
  published: boolean;
  notes: string | null;
  created_at: string;
}

export interface DailyMenuItem {
  id: string;
  daily_menu_id: string;
  dish_id: string;
  price_override: number | null;
  sold_out: boolean;
  sort_order: number;
  dish?: Dish;
}

export interface Database {
  public: {
    Tables: {
      restaurants: {
        Row: Restaurant;
        Insert: Omit<Restaurant, 'id' | 'created_at'> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Restaurant>;
        Relationships: [];
      };
      dishes: {
        Row: Dish;
        Insert: Omit<Dish, 'id' | 'created_at'> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Dish>;
        Relationships: [];
      };
      daily_menus: {
        Row: DailyMenu;
        Insert: Omit<DailyMenu, 'id' | 'created_at'> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<DailyMenu>;
        Relationships: [];
      };
      daily_menu_items: {
        Row: DailyMenuItem;
        Insert: Omit<DailyMenuItem, 'id'> & { id?: string };
        Update: Partial<DailyMenuItem>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
