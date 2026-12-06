import { isSupabaseConfigured } from '../env';
import type { AuctionStore } from './interface';
import { SqliteAuctionStore } from './sqlite-store';
import { SupabaseAuctionStore } from './supabase-store';

const sqliteStore = new SqliteAuctionStore();
const supabaseStore = new SupabaseAuctionStore();

export function getAuctionStore(): AuctionStore {
  return isSupabaseConfigured() ? supabaseStore : sqliteStore;
}
