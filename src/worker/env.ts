export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  ANYAPI_API_KEY: string;
  OPENROUTER_API_KEY: string;
  TURNSTILE_SECRET?: string;
  PUBLIC_ORIGIN: string;
  ANYAPI_ORIGIN: string;
  OPENROUTER_MODEL: string;
  DAILY_SPEND_CAP_USD: string;
}
