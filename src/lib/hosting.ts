export function browserSaveMode() {
  return process.env.SONGILLION_BROWSER_SAVE === '1' ||
    Boolean(process.env.VERCEL && !process.env.SUPABASE_SERVICE_ROLE_KEY);
}
