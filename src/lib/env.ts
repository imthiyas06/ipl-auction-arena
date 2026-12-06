export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
      process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

export function getAuthSessionSecret(): string {
  return process.env.AUTH_SESSION_SECRET || 'ipl-auction-arena-dev-secret-change-me';
}
