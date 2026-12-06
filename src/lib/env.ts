export function cleanEnv(value: string | undefined | null): string {
  if (!value) return '';
  let trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function readFirstEnv(...names: string[]): string {
  for (const name of names) {
    const val = cleanEnv(process.env[name]);
    if (val) return val;
  }
  return '';
}

function normalizeSupabaseUrl(raw: string): string {
  const cleaned = cleanEnv(raw);
  if (!cleaned) return '';
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin;
    }
  } catch {
    // Return cleaned string as-is if not a full URL
  }
  return cleaned.replace(/\/+$/, '');
}

export function getSupabaseUrl(): string {
  return normalizeSupabaseUrl(readFirstEnv('NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_URL'));
}

export function getSupabasePublishableKey(): string {
  return readFirstEnv(
    'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
    'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY',
    'SUPABASE_ANON_KEY',
    'SUPABASE_PUBLISHABLE_KEY',
    'SUPABASE_PUBLISHABLE_DEFAULT_KEY'
  );
}

export function getSupabaseSecretKey(): string {
  return readFirstEnv(
    'SUPABASE_SERVICE_ROLE_KEY',
    'SUPABASE_SECRET_KEY',
    'SUPABASE_SECRET_DEFAULT_KEY'
  );
}

export function hasAnySupabaseEnv(): boolean {
  return Boolean(
    getSupabaseUrl() || getSupabasePublishableKey() || getSupabaseSecretKey()
  );
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    getSupabaseUrl() && getSupabasePublishableKey() && getSupabaseSecretKey()
  );
}

export function getMissingSupabaseEnvVars(): string[] {
  const missing: string[] = [];
  if (!getSupabaseUrl()) {
    missing.push('NEXT_PUBLIC_SUPABASE_URL');
  }
  if (!getSupabasePublishableKey()) {
    missing.push('NEXT_PUBLIC_SUPABASE_ANON_KEY (or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)');
  }
  if (!getSupabaseSecretKey()) {
    missing.push('SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SECRET_KEY)');
  }
  return missing;
}

export function getPublicSupabaseConfig(): { url: string; publishableKey: string } | null {
  const url = getSupabaseUrl();
  const publishableKey = getSupabasePublishableKey();
  if (!url || !publishableKey || publishableKey.startsWith('sb_secret_')) {
    return null;
  }
  return { url, publishableKey };
}

export function isVercelRuntime(): boolean {
  return cleanEnv(process.env.VERCEL) === '1' || Boolean(cleanEnv(process.env.VERCEL_ENV));
}

export function isProductionRuntime(): boolean {
  return cleanEnv(process.env.NODE_ENV) === 'production' || isVercelRuntime();
}

/**
 * SQLite is strictly disabled on Vercel and never used as a silent fallback in production
 * or when Supabase variables are configured. It activates only when explicitly opted into
 * for local development or local integration tests.
 */
export function canUseLocalSqlite(): boolean {
  if (isVercelRuntime() || hasAnySupabaseEnv()) {
    return false;
  }
  const explicitLocal =
    cleanEnv(process.env.ENABLE_LOCAL_SQLITE).toLowerCase() === 'true' ||
    Boolean(cleanEnv(process.env.SQLITE_DB_PATH));
  return explicitLocal;
}

export function getStorageMode(): 'supabase' | 'local' | 'unconfigured' {
  if (isSupabaseConfigured()) return 'supabase';
  if (canUseLocalSqlite()) return 'local';
  return 'unconfigured';
}

export function getAuthSessionSecret(): string {
  return cleanEnv(process.env.AUTH_SESSION_SECRET) || 'ipl-auction-arena-dev-secret-change-me';
}
