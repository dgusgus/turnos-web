<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { parseApiError } from "@/api/errors";
import type { TurnoSeguimiento } from "@/api/types";
import AppButton from "@/components/ui/AppButton.vue";
import AppInput from "@/components/ui/AppInput.vue";
import { hoyISO } from "@/lib/format";
import { usePolling } from "@/lib/polling";
import { publicApi } from "./public.api";

// SEGUIR MI TURNO desde el celular. Sin login: basta el código del ticket ("A-007"), que ya es
// público en la TV de la sala. Se llega escaneando el QR del ticket (/turno/A-007) o escribiéndolo.
//
// CÓMO SE MANTIENE AL DÍA: SSE (el servidor avisa cuando la cola cambia) + un respaldo cada 60 s
// por si el canal se corta. Es el mismo mecanismo que la pantalla de la TV.
const route = useRoute();
const router = useRouter();

const KEY = "miTurno"; // el último turno consultado, para no volver a escribirlo si recarga
const codigo = ref("");
const datos = ref<TurnoSeguimiento | null>(null);
const error = ref("");
const cargando = ref(false);
let buscando = ""; // código en consulta (descarta respuestas viejas)

function recordar(c: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ codigo: c, dia: hoyISO() }));
  } catch {
    // almacenamiento bloqueado: funciona igual, solo no se recuerda
  }
}
function recordado(): string {
  try {
    const g = JSON.parse(localStorage.getItem(KEY) ?? "{}") as { codigo?: string; dia?: string };
    return g.dia === hoyISO() && g.codigo ? g.codigo : ""; // un turno de ayer ya no sirve
  } catch {
    return "";
  }
}

async function consultar(c: string, silencioso = false) {
  if (!c.trim()) return;
  buscando = c;
  if (!silencioso) cargando.value = true;
  try {
    const nuevo = await publicApi.seguimientoTurno(c);
    if (buscando !== c) return;
    avisarSiLlaman(datos.value, nuevo);
    datos.value = nuevo;
    error.value = "";
    recordar(nuevo.codigo);
  } catch (e) {
    if (buscando !== c) return;
    // En una actualización silenciosa, un fallo de red no borra lo que ya se mostraba.
    if (!silencioso || !datos.value) {
      error.value = parseApiError(e).message;
      datos.value = null;
    }
  } finally {
    if (buscando === c) cargando.value = false;
  }
}

// Cuando pasa a LLAMADO: vibra el celular (si puede) y cambia el título de la pestaña.
const tituloOriginal = document.title;
function avisarSiLlaman(antes: TurnoSeguimiento | null, ahora: TurnoSeguimiento) {
  if (antes && antes.estado !== "LLAMADO" && ahora.estado === "LLAMADO") {
    navigator.vibrate?.([300, 150, 300, 150, 600]);
    document.title = "¡Es tu turno! · " + tituloOriginal;
  }
  if (ahora.estado !== "LLAMADO") document.title = tituloOriginal;
}

async function buscar() {
  const c = codigo.value.trim();
  if (!c) {
    error.value = "Escribe el código de tu turno, por ejemplo A-007";
    return;
  }
  // La dirección queda como /turno/A-007: se puede compartir o volver a abrir.
  await router.replace({ name: "turno", params: { codigo: c.toUpperCase().replace(/\s+/g, "") } });
  datos.value = null;
  await consultar(c);
}

function otroTurno() {
  datos.value = null;
  error.value = "";
  codigo.value = "";
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nada
  }
  document.title = tituloOriginal;
  void router.replace({ name: "turno", params: { codigo: "" } });
}

// --- Tiempo real ---
let canal: EventSource | null = null;
function conectar() {
  if (canal) return;
  canal = new EventSource(publicApi.urlEventosPantalla());
  const refrescar = () => {
    if (datos.value) void consultar(datos.value.codigo, true);
  };
  canal.addEventListener("cola", refrescar);
  canal.addEventListener("hola", refrescar); // al (re)conectar nos ponemos al día
}
usePolling(() => (datos.value ? consultar(datos.value.codigo, true) : undefined), 60);

onMounted(() => {
  const inicial = (route.params.codigo as string | undefined) || recordado();
  if (inicial) {
    codigo.value = inicial;
    void consultar(inicial);
  }
  conectar();
});
onUnmounted(() => {
  canal?.close(); // si no se cierra, el servidor seguiría empujando a un celular que ya salió
  document.title = tituloOriginal;
});

// Si el QR/enlace cambia el código con la página abierta
watch(
  () => route.params.codigo,
  (c) => {
    if (typeof c === "string" && c && c.toUpperCase() !== datos.value?.codigo.replace("-", "")) {
      codigo.value = c;
      void consultar(c);
    }
  },
);

const esperando = computed(() => datos.value?.estado === "ESPERANDO");
const aviso = computed(() => {
  const d = datos.value;
  if (!d) return null;
  switch (d.estado) {
    case "LLAMADO":
      return {
        clase: "alert-success",
        titulo: "¡Es tu turno!",
        texto: `Pasa a ${d.ventanilla ?? "la ventanilla"}.`,
      };
    case "ATENDIENDO":
      return {
        clase: "alert-info",
        titulo: "Te están atendiendo",
        texto: d.ventanilla ? `En ${d.ventanilla}.` : "",
      };
    case "FINALIZADO":
      return {
        clase: "alert-success",
        titulo: "Tu atención terminó",
        texto: "¡Gracias por venir!",
      };
    case "NO_SE_PRESENTO":
      return {
        clase: "alert-warning",
        titulo: "Ya pasó tu turno",
        texto: "Te llamaron y no te presentaste. Si sigues aquí, acércate a ventanilla.",
      };
    case "CANCELADO":
      return {
        clase: "alert-error",
        titulo: "Este turno fue cancelado",
        texto: "Consulta en ventanilla.",
      };
    default:
      return null;
  }
});
</script>

<template>
  <section class="mx-auto max-w-md space-y-5">
    <div>
      <h1 class="text-2xl font-semibold tracking-tight">Seguir mi turno</h1>
      <p class="mt-1 text-sm text-base-content/80">
        Escribe el código de tu ticket y mira cuántas personas faltan. Esta página se actualiza
        sola.
      </p>
    </div>

    <form v-if="!datos" class="tarjeta space-y-3 p-4" novalidate @submit.prevent="buscar">
      <AppInput
        v-model="codigo"
        label="Código de tu turno"
        placeholder="A-007"
        autocomplete="off"
        autocapitalize="characters"
        class="font-mono text-lg uppercase"
        :error="error"
      />
      <AppButton type="submit" class="w-full" :loading="cargando">Ver mi turno</AppButton>
    </form>

    <template v-if="datos">
      <div class="tarjeta space-y-4 p-6 text-center" aria-live="polite">
        <p class="text-sm text-base-content/70">{{ datos.servicio }}</p>
        <p class="font-mono text-6xl font-bold tracking-wider text-primary">{{ datos.codigo }}</p>

        <p v-if="aviso" class="alert alert-soft flex-col gap-0 text-center" :class="aviso.clase">
          <span class="text-xl font-semibold">{{ aviso.titulo }}</span>
          <span v-if="aviso.texto">{{ aviso.texto }}</span>
        </p>

        <template v-if="esperando">
          <div>
            <p v-if="datos.delante === 0" class="text-2xl font-semibold text-success">
              ¡Eres el siguiente!
            </p>
            <template v-else>
              <p class="text-5xl font-bold tabular-nums">{{ datos.delante }}</p>
              <p class="text-base-content/80">
                {{ datos.delante === 1 ? "persona antes que tú" : "personas antes que tú" }}
              </p>
            </template>
          </div>
          <p v-if="datos.esperaMin" class="text-sm text-base-content/80">
            Espera aproximada: unos <strong>{{ datos.esperaMin }} min</strong>
            <span class="block text-xs text-base-content/60">
              Es una estimación; puede cambiar si llegan personas con prioridad.
            </span>
          </p>
        </template>

        <div v-if="esperando && datos.enAtencion.length" class="border-t border-base-300 pt-3">
          <p class="text-xs text-base-content/70">Ahora se atiende</p>
          <p v-for="a in datos.enAtencion" :key="a.codigo" class="font-mono text-lg font-medium">
            {{ a.codigo }}
            <span v-if="a.ventanilla" class="font-sans text-sm text-base-content/70">
              · {{ a.ventanilla }}
            </span>
          </p>
        </div>
      </div>

      <p v-if="error" class="alert alert-warning alert-soft text-sm" role="status">
        {{ error }}
      </p>
      <div class="text-center">
        <AppButton variant="ghost" @click="otroTurno">Consultar otro turno</AppButton>
      </div>
    </template>
  </section>
</template>
