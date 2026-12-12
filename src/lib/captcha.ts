// El captcha (Cloudflare Turnstile) solo se activa si hay una "site key" configurada.
// Sin ella (desarrollo, o colegio que no lo quiere) el formulario funciona igual,
// y el backend tampoco lo exige si no tiene TURNSTILE_SECRET_KEY.
export const TURNSTILE_SITE_KEY: string = (import.meta.env.VITE_TURNSTILE_SITE_KEY ?? "").trim();
export const CAPTCHA_ACTIVO = TURNSTILE_SITE_KEY !== "";

export const CAPTCHA_HEADER = "X-Captcha-Token";

// Cabeceras para una petición que exige captcha (vacío si no hay token).
export function cabeceraCaptcha(token?: string): Record<string, string> {
  return token ? { [CAPTCHA_HEADER]: token } : {};
}
