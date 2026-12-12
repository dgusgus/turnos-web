<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import { CAPTCHA_ACTIVO, TURNSTILE_SITE_KEY } from "@/lib/captcha";

// Casilla "no soy un robot" de Cloudflare Turnstile.
// - v-model: el token (null mientras no esté resuelto o cuando vence).
// - reset(): pide un desafío nuevo. Hay que llamarlo tras CADA envío: el token sirve una
//   sola vez, y un intento fallido (por ejemplo, un error de validación) ya lo gastó.
// Si no hay site key configurada no dibuja nada.

type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id?: string) => void;
  remove: (id?: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const token = defineModel<string | null>({ default: null });
const contenedor = ref<HTMLElement | null>(null);
const errorCarga = ref(false);
let widgetId: string | undefined;

// El script de Cloudflare se descarga una sola vez aunque haya varios widgets.
let promesaScript: Promise<void> | null = null;
function cargarScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  promesaScript ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      promesaScript = null; // permite reintentar
      reject(new Error("No cargó el script de Turnstile"));
    };
    document.head.appendChild(s);
  });
  return promesaScript;
}

async function montar() {
  if (!CAPTCHA_ACTIVO || !contenedor.value) return;
  errorCarga.value = false;
  try {
    await cargarScript();
    if (!window.turnstile || !contenedor.value) throw new Error("Turnstile no disponible");
    widgetId = window.turnstile.render(contenedor.value, {
      sitekey: TURNSTILE_SITE_KEY,
      callback: (t: string) => (token.value = t),
      "expired-callback": () => (token.value = null), // vence a los 300 s
      "error-callback": () => (token.value = null),
    });
  } catch {
    errorCarga.value = true;
  }
}

function reset() {
  token.value = null;
  if (widgetId !== undefined) window.turnstile?.reset(widgetId);
}

onMounted(montar);
onBeforeUnmount(() => {
  if (widgetId !== undefined) window.turnstile?.remove(widgetId);
});
defineExpose({ reset });
</script>

<template>
  <div v-if="CAPTCHA_ACTIVO">
    <div ref="contenedor" data-testid="captcha"></div>
    <p v-if="errorCarga" class="text-sm text-error" role="alert">
      No se pudo cargar la verificación de seguridad. Revisa tu conexión y
      <button type="button" class="link" @click="montar">reintenta</button>.
    </p>
  </div>
</template>
