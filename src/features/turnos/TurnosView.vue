<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { parseApiError } from "@/api/errors";
import type { PrioridadTurno, Turno, Ventanilla } from "@/api/types";
import AppButton from "@/components/ui/AppButton.vue";
import AppInput from "@/components/ui/AppInput.vue";
import AppSelect from "@/components/ui/AppSelect.vue";
import AppQr from "@/components/ui/AppQr.vue";
import AppToggle from "@/components/ui/AppToggle.vue";
import { RUBRO } from "@/config/rubro";
import { formatTime } from "@/lib/format";
import { usePolling } from "@/lib/polling";
import { useToastStore } from "@/stores/toast";
import { turnosApi } from "./turnos.api";

// CONSOLA DEL OPERADOR. Tres cosas:
//   1) «Mi ventanilla»: llamar al siguiente, iniciar, finalizar.
//   2) Generar un turno para quien llega sin cita.   3) Check-in de quien llega con cita.
// La cola se actualiza sola cada 10 s (polling); tras cada acción se recarga al instante.
const toast = useToastStore();

const cola = ref<Turno[]>([]);
const ventanillas = ref<Ventanilla[]>([]);
const cargando = ref(false);
const trabajando = ref(false); // evita doble clic mientras se procesa una acción

// La ventanilla elegida se recuerda en este equipo (el operador siempre usa la misma).
const KEY = "turnos.ventanilla";
const ventanillaId = ref<string>(localStorage.getItem(KEY) ?? "");
watch(ventanillaId, (v) => localStorage.setItem(KEY, v));

const ventanilla = computed(() => ventanillas.value.find((v) => v.id === ventanillaId.value));

// El turno que esta ventanilla tiene en mano (llamado o en atención), si lo hay.
const actual = computed(
  () =>
    cola.value.find(
      (t) =>
        t.ventanilla?.id === ventanillaId.value &&
        (t.estado === "LLAMADO" || t.estado === "ATENDIENDO"),
    ) ?? null,
);

const esperando = computed(() => cola.value.filter((t) => t.estado === "ESPERANDO"));
const enOtrasVentanillas = computed(() =>
  cola.value.filter(
    (t) => (t.estado === "LLAMADO" || t.estado === "ATENDIENDO") && t.id !== actual.value?.id,
  ),
);

// Cuántos esperan por servicio (solo los de esta ventanilla, si ya eligió una).
const porServicio = computed(() => {
  const ids = new Set(ventanilla.value?.servicios.map((s) => s.id));
  const mapa = new Map<string, { nombre: string; n: number }>();
  for (const t of esperando.value) {
    if (ventanilla.value && !ids.has(t.servicio.id)) continue;
    const e = mapa.get(t.servicio.id) ?? { nombre: t.servicio.nombre, n: 0 };
    e.n++;
    mapa.set(t.servicio.id, e);
  }
  return [...mapa.values()];
});

async function cargar(silencioso = false) {
  if (!silencioso) cargando.value = true;
  try {
    cola.value = await turnosApi.list();
  } catch (e) {
    if (!silencioso) toast.error(parseApiError(e).message);
  } finally {
    cargando.value = false;
  }
}

// Ejecuta una acción, muestra el resultado y recarga la cola. Un solo molde para todas.
async function ejecutar(fn: () => Promise<Turno | void>, ok: (t: Turno | void) => string) {
  if (trabajando.value) return;
  trabajando.value = true;
  try {
    toast.success(ok(await fn()));
  } catch (e) {
    toast.error(parseApiError(e).message);
  } finally {
    trabajando.value = false;
    await cargar(true);
  }
}

const llamar = () =>
  ejecutar(
    () => turnosApi.llamarSiguiente(ventanillaId.value),
    (t) => `Llamando a ${(t as Turno).codigo}`,
  );
const accion = (
  t: Turno,
  a: "iniciar" | "finalizar" | "no-se-presento" | "cancelar",
  msg: string,
) =>
  ejecutar(
    () => turnosApi.accion(t.id, a),
    () => `${t.codigo}: ${msg}`,
  );

// --- Generar turno de mostrador ---
const nuevo = ref({ servicioId: "", preferencial: false, nombre: "", estudiante: "" });
const servicios = computed(() => {
  // Servicios que ofrece la ventanilla elegida; si no hay, los de todas.
  const lista = (ventanilla.value ? [ventanilla.value] : ventanillas.value).flatMap(
    (v) => v.servicios,
  );
  return [...new Map(lista.map((s) => [s.id, s])).values()];
});
const ultimoGenerado = ref<Turno | null>(null);

// A dónde lleva el QR del ticket: la página pública de seguimiento de ese turno.
const urlSeguimiento = (codigo: string) => `${window.location.origin}/turno/${codigo}`;
const imprimirTicket = () => window.print();

// La pantalla pública detecta el nuevo `llamadoEn` y vuelve a sonar.
const rellamar = (t: Turno) =>
  ejecutar(
    () => turnosApi.rellamar(t.id),
    () => "Llamado de nuevo",
  );

async function generar() {
  if (!nuevo.value.servicioId) {
    toast.error("Elige el servicio");
    return;
  }
  const prioridad: "NORMAL" | "PREFERENCIAL" = nuevo.value.preferencial ? "PREFERENCIAL" : "NORMAL";
  await ejecutar(
    async () => {
      const t = await turnosApi.crear({
        servicioId: nuevo.value.servicioId,
        prioridad,
        nombreVisitante: nuevo.value.nombre.trim() || null,
        estudianteReferencia: nuevo.value.estudiante.trim() || null,
      });
      ultimoGenerado.value = t;
      nuevo.value = { ...nuevo.value, preferencial: false, nombre: "", estudiante: "" };
      return t;
    },
    (t) => `Turno ${(t as Turno).codigo} generado`,
  );
}

// --- Check-in de cita ---
const codigoCita = ref("");
async function checkin() {
  if (!codigoCita.value.trim()) return;
  await ejecutar(
    async () => {
      const t = await turnosApi.checkin(codigoCita.value);
      ultimoGenerado.value = t;
      codigoCita.value = "";
      return t;
    },
    (t) => `Check-in listo: turno ${(t as Turno).codigo}`,
  );
}

const etiquetaPrioridad: Record<PrioridadTurno, string> = {
  PREFERENCIAL: "Preferencial",
  CITA: "Con cita",
  NORMAL: "",
};

usePolling(() => cargar(true), 10);

onMounted(async () => {
  try {
    ventanillas.value = await turnosApi.ventanillas();
    // Si la ventanilla guardada ya no existe, se descarta.
    if (!ventanillas.value.some((v) => v.id === ventanillaId.value)) {
      ventanillaId.value = ventanillas.value.length === 1 ? ventanillas.value[0]!.id : "";
    }
  } catch (e) {
    toast.error(parseApiError(e).message);
  }
  await cargar();
});
</script>

<template>
  <section class="space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <h1 class="text-2xl font-semibold tracking-tight">Turnos de hoy</h1>
      <AppSelect v-model="ventanillaId" aria-label="Mi ventanilla" class="w-56">
        <option value="" disabled>Elige tu ventanilla</option>
        <option v-for="v in ventanillas" :key="v.id" :value="v.id">{{ v.nombre }}</option>
      </AppSelect>
    </div>

    <div class="grid gap-5 lg:grid-cols-[1fr_22rem]">
      <!-- COLUMNA PRINCIPAL -->
      <div class="space-y-5">
        <!-- Mi ventanilla -->
        <div class="tarjeta p-5">
          <p v-if="!ventanilla" class="text-sm text-base-content/70">
            Elige tu ventanilla arriba para empezar a llamar turnos.
          </p>

          <template v-else-if="actual">
            <p class="text-sm text-base-content/70">
              {{
                actual.estado === "LLAMADO" ? "Llamado: esperando que se presente" : "En atención"
              }}
              · {{ ventanilla.nombre }}
            </p>
            <p class="mt-1 font-mono text-5xl font-semibold tracking-wider text-primary">
              {{ actual.codigo }}
            </p>
            <p class="mt-2 text-sm">
              {{ actual.servicio.nombre }}
              <template v-if="actual.nombre"> · {{ actual.nombre }}</template>
              <template v-if="actual.estudiante"> · {{ actual.estudiante }}</template>
            </p>
            <div class="mt-4 flex flex-wrap gap-2">
              <template v-if="actual.estado === 'LLAMADO'">
                <AppButton
                  :loading="trabajando"
                  @click="accion(actual, 'iniciar', 'atención iniciada')"
                >
                  Iniciar atención
                </AppButton>
                <AppButton variant="secondary" :loading="trabajando" @click="rellamar(actual)">
                  Volver a llamar
                </AppButton>
                <AppButton
                  variant="danger-soft"
                  :loading="trabajando"
                  @click="accion(actual, 'no-se-presento', 'no se presentó')"
                >
                  No se presentó
                </AppButton>
              </template>
              <AppButton
                v-else
                :loading="trabajando"
                @click="accion(actual, 'finalizar', 'atención finalizada')"
              >
                Finalizar atención
              </AppButton>
            </div>
          </template>

          <template v-else>
            <p class="text-sm text-base-content/70">{{ ventanilla.nombre }} · libre</p>
            <div class="mt-3 flex flex-wrap items-center gap-3">
              <AppButton :loading="trabajando" :disabled="esperando.length === 0" @click="llamar">
                Llamar siguiente
              </AppButton>
              <span class="text-sm text-base-content/70">
                {{
                  porServicio.length
                    ? porServicio.map((s) => `${s.nombre}: ${s.n}`).join(" · ")
                    : "Nadie esperando"
                }}
              </span>
            </div>
          </template>
        </div>

        <!-- En espera -->
        <div class="tarjeta overflow-x-auto">
          <div class="flex items-center justify-between border-b border-base-300 px-4 py-3">
            <h2 class="font-medium">En espera ({{ esperando.length }})</h2>
            <AppButton size="sm" variant="ghost" :loading="cargando" @click="cargar()">
              Actualizar
            </AppButton>
          </div>
          <table class="table">
            <thead>
              <tr>
                <th>Turno</th>
                <th>Servicio</th>
                <th>Persona</th>
                <th>Llegó</th>
                <th class="text-right"></th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="esperando.length === 0">
                <td colspan="5" class="py-6 text-center text-base-content/70">
                  No hay turnos esperando.
                </td>
              </tr>
              <tr v-for="(t, i) in esperando" :key="t.id" :class="{ 'bg-primary/10': i === 0 }">
                <td class="font-mono font-medium whitespace-nowrap">
                  {{ t.codigo }}
                  <span
                    v-if="etiquetaPrioridad[t.prioridad]"
                    class="badge badge-sm ml-1 font-sans"
                    :class="
                      t.prioridad === 'PREFERENCIAL'
                        ? 'badge-warning badge-soft'
                        : 'badge-info badge-soft'
                    "
                  >
                    {{ etiquetaPrioridad[t.prioridad] }}
                  </span>
                  <span
                    v-if="t.ficha"
                    class="badge badge-sm badge-soft badge-secondary ml-1 font-sans"
                    :title="`Ficha ${t.ficha.codigo}`"
                  >
                    Ficha
                  </span>
                </td>
                <td>{{ t.servicio.nombre }}</td>
                <td>
                  {{ t.nombre ?? "—" }}
                  <span v-if="t.estudiante" class="block text-xs text-base-content/70">
                    {{ t.estudiante }}
                  </span>
                </td>
                <td class="whitespace-nowrap">{{ formatTime(t.creadoEn) }}</td>
                <td>
                  <div class="flex justify-end">
                    <AppButton
                      size="sm"
                      variant="danger-soft"
                      :disabled="trabajando"
                      @click="accion(t, 'cancelar', 'cancelado')"
                    >
                      Cancelar
                    </AppButton>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Otras ventanillas -->
        <div v-if="enOtrasVentanillas.length" class="tarjeta p-4">
          <h2 class="mb-2 text-sm font-medium">En otras ventanillas</h2>
          <ul class="space-y-1 text-sm">
            <li v-for="t in enOtrasVentanillas" :key="t.id" class="flex justify-between">
              <span class="font-mono">{{ t.codigo }} · {{ t.ventanilla?.nombre }}</span>
              <span class="text-base-content/70">
                {{ t.estado === "LLAMADO" ? "llamado" : "en atención" }}
              </span>
            </li>
          </ul>
        </div>
      </div>

      <!-- COLUMNA LATERAL: generar turno y check-in -->
      <div class="space-y-5">
        <!-- El ticket: se ve en pantalla y es lo único que sale al imprimir (ver style.css) -->
        <div v-if="ultimoGenerado" class="tarjeta imprimible p-4 text-center" role="status">
          <p class="text-xs text-base-content/70">Entrega este turno:</p>
          <p class="font-mono text-5xl font-semibold tracking-wider text-primary">
            {{ ultimoGenerado.codigo }}
          </p>
          <p class="text-sm">{{ ultimoGenerado.servicio.nombre }}</p>
          <div class="mt-3 flex flex-col items-center gap-1">
            <AppQr :texto="urlSeguimiento(ultimoGenerado.codigo)" :tamano="120" />
            <p class="text-xs text-base-content/70">
              Escanea para seguir tu turno desde el celular
            </p>
          </div>
          <div class="mt-3 flex justify-center gap-2 no-imprimir">
            <AppButton size="sm" @click="imprimirTicket">Imprimir</AppButton>
            <AppButton size="sm" variant="ghost" @click="ultimoGenerado = null">Cerrar</AppButton>
          </div>
        </div>

        <form class="tarjeta space-y-3 p-4" novalidate @submit.prevent="generar">
          <h2 class="font-medium">Generar turno (sin cita)</h2>
          <AppSelect v-model="nuevo.servicioId" label="Servicio">
            <option value="" disabled>Elige…</option>
            <option v-for="s in servicios" :key="s.id" :value="s.id">{{ s.nombre }}</option>
          </AppSelect>
          <AppInput v-model="nuevo.nombre" label="Nombre (opcional)" maxlength="100" />
          <AppInput
            v-model="nuevo.estudiante"
            :label="`${RUBRO.persona?.titulo ?? 'Referencia'} (opcional)`"
            maxlength="100"
          />
          <AppToggle
            v-model="nuevo.preferencial"
            label="Atención preferencial"
            hint="Adulto mayor, embarazada, persona con discapacidad."
          />
          <AppButton type="submit" class="w-full" :loading="trabajando">Generar turno</AppButton>
        </form>

        <form class="tarjeta space-y-3 p-4" novalidate @submit.prevent="checkin">
          <h2 class="font-medium">Llegó con cita o ficha</h2>
          <AppInput
            v-model="codigoCita"
            label="Código de la cita o ficha"
            placeholder="R-K7M2Q o P-F012"
            autocomplete="off"
            class="font-mono uppercase"
          />
          <AppButton type="submit" variant="secondary" class="w-full" :loading="trabajando">
            Hacer check-in
          </AppButton>
          <p class="text-xs text-base-content/70">
            Tiene prioridad sobre los turnos normales. La cita debe estar aprobada y ser de hoy; la
            ficha debe ser de hoy (las fichas se atienden por número).
          </p>
        </form>
      </div>
    </div>
  </section>
</template>
