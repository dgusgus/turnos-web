<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import type { PantallaDatos } from "@/api/types";
import AppQr from "@/components/ui/AppQr.vue";
import { usePolling } from "@/lib/polling";
import { activarAudio, anunciar, campanilla } from "@/lib/voz";
import { publicApi } from "./public.api";

// Pantalla de la TV: se abre en /pantalla y se deja en pantalla completa. Sin login.
//
// CÓMO SE ENTERA DE LOS CAMBIOS (dos mecanismos, a propósito):
//   1) SSE (principal): el servidor avisa al instante; al recibir el aviso, pedimos la foto nueva.
//   2) Polling cada 30 s (respaldo): si el canal se cortó sin que nos enteremos, igual nos
//      ponemos al día. Una TV desatendida tiene que recuperarse sola.
const datos = ref<PantallaDatos | null>(null);
const error = ref(false);
const sonidoActivo = ref(false);
const resaltadas = ref(new Set<string>()); // ventanillas con llamado reciente (se animan)

// Último `llamadoEn` visto por ventanilla: si cambia, hubo un llamado NUEVO (o un "volver a llamar").
let vistos = new Map<string, string>();
let primeraCarga = true;

async function cargar() {
  try {
    const nuevo = await publicApi.pantalla();
    const llamados: { codigo: string; ventanilla: string; id: string }[] = [];
    const ahora = new Map<string, string>();

    for (const v of nuevo.ventanillas) {
      const t = v.turno;
      if (t?.estado === "LLAMADO" && t.llamadoEn) {
        ahora.set(v.id, `${t.codigo}|${t.llamadoEn}`);
        // En la primera carga no sonamos: sería anunciar llamados viejos al abrir la pantalla.
        if (!primeraCarga && vistos.get(v.id) !== ahora.get(v.id)) {
          llamados.push({ codigo: t.codigo, ventanilla: v.nombre, id: v.id });
        }
      }
    }
    vistos = ahora;
    primeraCarga = false;
    datos.value = nuevo;
    error.value = false;

    if (llamados.length > 0) {
      resaltadas.value = new Set(llamados.map((l) => l.id));
      setTimeout(() => (resaltadas.value = new Set()), 8000);
      if (sonidoActivo.value) {
        campanilla();
        // La voz entra tras la campanilla. Si hay varios a la vez, se anuncia el primero.
        const l = llamados[0]!;
        setTimeout(() => anunciar(l.codigo, l.ventanilla), 900);
      }
    }
  } catch {
    error.value = true;
  }
}

let canal: EventSource | null = null;
function conectar() {
  canal = new EventSource(publicApi.urlEventosPantalla());
  canal.addEventListener("cola", () => void cargar());
  // "hola" llega al conectar y también al reconectar tras un corte: nos ponemos al día.
  canal.addEventListener("hola", () => void cargar());
  // EventSource reintenta solo; no hace falta código de reconexión.
}

usePolling(cargar, 30);

function activarSonido() {
  activarAudio();
  sonidoActivo.value = true;
  campanilla(); // prueba: así quien lo configura comprueba que el volumen del TV está bien
}

// Reloj
const hora = ref(new Date());
let reloj: ReturnType<typeof setInterval>;

onMounted(() => {
  void cargar();
  conectar();
  reloj = setInterval(() => (hora.value = new Date()), 1000);
});
onUnmounted(() => {
  canal?.close(); // si no se cierra, el servidor seguiría empujando a una pantalla que ya no existe
  clearInterval(reloj);
  window.speechSynthesis?.cancel();
});

const urlSeguimiento = `${window.location.origin}/turno`;

const horaTexto = computed(() =>
  hora.value.toLocaleTimeString("es-BO", { hour: "2-digit", minute: "2-digit" }),
);

async function pantallaCompleta() {
  if (document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
}
</script>

<template>
  <main class="flex min-h-screen flex-col gap-6 bg-base-200 p-6 text-base-content lg:p-10">
    <header class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-3xl font-bold tracking-tight lg:text-5xl">
          {{ datos?.sede.nombre ?? "Turnos" }}
        </h1>
        <p class="text-base-content/70 lg:text-xl">
          <template v-if="datos">{{ datos.esperando }} en espera</template>
        </p>
      </div>
      <div class="flex items-center gap-3">
        <button v-if="!sonidoActivo" class="btn btn-primary" @click="activarSonido">
          🔔 Activar sonido
        </button>
        <button class="btn btn-ghost" @click="pantallaCompleta">⛶ Pantalla completa</button>
        <span class="text-3xl font-semibold tabular-nums lg:text-5xl">{{ horaTexto }}</span>
      </div>
    </header>

    <p v-if="error" class="rounded-box bg-warning/20 px-4 py-2 text-warning-content" role="status">
      Sin conexión con el servidor. Reintentando…
    </p>

    <div v-if="datos" class="grid flex-1 gap-6 lg:grid-cols-3">
      <!-- Ventanillas: lo principal -->
      <section class="grid content-start gap-4 sm:grid-cols-2 lg:col-span-2">
        <article
          v-for="v in datos.ventanillas"
          :key="v.id"
          class="tarjeta flex flex-col items-center justify-center gap-1 p-6 text-center transition-all duration-500"
          :class="[
            resaltadas.has(v.id) && 'animate-pulse border-primary bg-primary text-primary-content',
            !resaltadas.has(v.id) && v.turno && 'border-primary',
          ]"
        >
          <h2 class="text-xl font-semibold lg:text-3xl">{{ v.nombre }}</h2>
          <template v-if="v.turno">
            <p class="text-6xl font-black tabular-nums lg:text-8xl">{{ v.turno.codigo }}</p>
            <p class="text-lg lg:text-2xl">{{ v.turno.servicio }}</p>
            <p class="text-sm uppercase tracking-wide opacity-70 lg:text-lg">
              {{ v.turno.estado === "LLAMADO" ? "Llamado" : "En atención" }}
            </p>
          </template>
          <p v-else class="py-6 text-2xl text-base-content/50 lg:text-4xl">Libre</p>
        </article>
        <p v-if="datos.ventanillas.length === 0" class="text-xl text-base-content/70">
          No hay ventanillas configuradas.
        </p>
      </section>

      <!-- Próximos -->
      <aside class="tarjeta p-6">
        <h2 class="mb-4 text-2xl font-semibold lg:text-3xl">Próximos</h2>
        <ul v-if="datos.proximos.length" class="space-y-3">
          <li
            v-for="p in datos.proximos"
            :key="p.codigo"
            class="flex items-baseline justify-between gap-3 border-b border-base-300 pb-2"
          >
            <span class="text-3xl font-bold tabular-nums lg:text-4xl">{{ p.codigo }}</span>
            <span class="text-right text-base-content/70 lg:text-lg">{{ p.servicio }}</span>
          </li>
        </ul>
        <p v-else class="text-lg text-base-content/60">No hay nadie esperando.</p>
      </aside>
    </div>

    <p v-else-if="!error" class="text-xl text-base-content/70">Cargando…</p>

    <!-- Invitación a seguir el turno desde el celular -->
    <footer class="flex items-center justify-center gap-4 text-base-content/70">
      <AppQr :texto="urlSeguimiento" :tamano="88" />
      <p class="max-w-xs text-sm lg:text-lg">
        ¿Tienes un turno? Escanea y síguelo desde tu celular: verás cuántas personas faltan.
      </p>
    </footer>
  </main>
</template>
