import {
  canUseLocalSqlite,
  getMissingSupabaseEnvVars,
  isSupabaseConfigured,
} from '../env';
import type { AuctionStore } from './interface';

const globalStoreCache = globalThis as unknown as {
  __iplSupabaseStore?: AuctionStore;
  __iplSqliteStore?: AuctionStore;
};

/**
 * Returns the active database store without importing SQLite or `node:sqlite`
 * when running in Supabase or production environments.
 */
export async function getAuctionStore(): Promise<AuctionStore> {
  if (isSupabaseConfigured()) {
    if (!globalStoreCache.__iplSupabaseStore) {
      const { SupabaseAuctionStore } = await import('./supabase-store');
      globalStoreCache.__iplSupabaseStore = new SupabaseAuctionStore();
    }
    return globalStoreCache.__iplSupabaseStore;
  }

  if (!canUseLocalSqlite()) {
    const missing = getMissingSupabaseEnvVars();
    throw new Error(
      `Supabase database configuration is required in production. Missing environment variables: ${missing.join(
        ', '
      )}. Configure them in Vercel Environment Variables and redeploy.`
    );
  }

  if (!globalStoreCache.__iplSqliteStore) {
    const { SqliteAuctionStore } = await import('./sqlite-store');
    globalStoreCache.__iplSqliteStore = new SqliteAuctionStore();
  }
  return globalStoreCache.__iplSqliteStore;
}
