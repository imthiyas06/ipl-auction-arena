import { createBrowserClient } from '@supabase/ssr';

export interface SupabasePublicConfig {
  url: string;
  publishableKey: string;
}

function cleanPublic(val: string | undefined): string {
  if (!val) return '';
  let trimmed = val.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function normalizePublicUrl(val: string | undefined): string {
  const cleaned = cleanPublic(val);
  if (!cleaned) return '';
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin;
    }
  } catch {
    // Keep cleaned value
  }
  return cleaned.replace(/\/+$/, '');
}

/**
 * Reads public Supabase settings inlined into the browser bundle using static NEXT_PUBLIC_* literals,
 * supporting both legacy `ANON_KEY` and modern `PUBLISHABLE_KEY` / `PUBLISHABLE_DEFAULT_KEY`.
 */
export function getBrowserSupabaseConfig(): SupabasePublicConfig | null {
  const url = normalizePublicUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const publishableKey =
    cleanPublic(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) ||
    cleanPublic(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ||
    cleanPublic(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY);

  if (!url || !publishableKey || publishableKey.startsWith('sb_secret_')) {
    return null;
  }
  return { url, publishableKey };
}

export function createSupabaseBrowserClient(override?: SupabasePublicConfig | null) {
  const fallback = getBrowserSupabaseConfig();
  const url = normalizePublicUrl(override?.url) || fallback?.url || '';
  const publishableKey =
    cleanPublic(override?.publishableKey) || fallback?.publishableKey || '';

  if (!url || !publishableKey || publishableKey.startsWith('sb_secret_')) {
    return null;
  }
  return createBrowserClient(url, publishableKey);
}
