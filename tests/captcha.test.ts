import { describe, expect, it } from "vitest";
import { cabeceraCaptcha, CAPTCHA_ACTIVO } from "../src/lib/captcha";

describe("captcha (frontend)", () => {
  it("sin token no manda cabecera", () => {
    expect(cabeceraCaptcha()).toEqual({});
    expect(cabeceraCaptcha("")).toEqual({});
  });
  it("con token manda X-Captcha-Token", () => {
    expect(cabeceraCaptcha("abc")).toEqual({ "X-Captcha-Token": "abc" });
  });
  it("sin VITE_TURNSTILE_SITE_KEY queda desactivado", () => {
    expect(CAPTCHA_ACTIVO).toBe(false);
  });
});
