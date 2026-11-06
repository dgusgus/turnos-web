<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { parseApiError } from "@/api/errors";
import type { CuposFicha, EstadoFicha, Ficha, ResumenFichas, ServicioConFichas } from "@/api/types";
import AppButton from "@/components/ui/AppButton.vue";
import AppInput from "@/components/ui/AppInput.vue";
import AppSelect from "@/components/ui/AppSelect.vue";
import { RUBRO } from "@/config/rubro";
import { formatDay, hoyISO } from "@/lib/format";
import { usePolling } from "@/lib/polling";
import { useToastStore } from "@/stores/toast";
import { fichasApi } from "./fichas.api";

// FICHAS: números con cupo limitado por día, sin hora. El personal las entrega en persona:
// cuando el cupo de hoy se llena, el sistema sugiere la próxima fecha con cupo y el operador
// confirma o elige otra. Se imprime el papelito; el día de la ficha se hace check-in en «Turnos».
const toast = useToastStore();

// --- Servicios que entregan fichas ---
const servicios = ref<ServicioConFichas[]>([]);
const cargandoServicios = ref(true);
const servicioId = ref("");

// --- Entregar una ficha ---
const cupos = ref<CuposFicha | null>(null);
const fechaElegida = ref<string | null>(null);
const cargandoCupos = ref(false);
const form = ref({ nombre: "", documento: "", telefono: "", referencia: "" });
const errors = ref<Record<string, string>>({});
const enviando = ref(false);
let pedidoCupos = 0; // descarta respuestas viejas si se cambia de servicio rápido

async function cargarCupos(conservarFecha = false) {
  if (!servicioId.value) {
    cupos.value = null;
    return;
  }
  const pedido = ++pedidoCupos;
  cargandoCupos.value = true;
  try {
    const r = await fichasApi.cupos(servicioId.value);
    if (pedido !== pedidoCupos) return;
    cupos.value = r;
    // Se preselecciona la sugerida (la primera con cupo), salvo que el operador ya eligiera otra.
    const sigueValida = r.fechas.some((f) => f.fecha === fechaElegida.value && f.libres > 0);
    if (!(conservarFecha && sigueValida)) fechaElegida.value = r.sugerida;
  } catch (e) {
    if (pedido !== pedidoCupos) return;
    cupos.value = null;
    toast.error(parseApiError(e).message);
  } finally {
    if (pedido === pedidoCupos) cargandoCupos.value = false;
  }
}

watch(servicioId, () => {
  fechaElegida.value = null;
  void cargarCupos();
});

const hoy = hoyISO();
const sugeridaNoEsHoy = computed(
  () => cupos.value?.sugerida != null && cupos.value.sugerida !== hoy,
);

// La ficha recién entregada (o la que se quiere reimprimir): es el papelito.
const ticket = ref<Ficha | null>(null);

async function entregar() {
  const found: Record<string, string> = {};
  if (!servicioId.value) found.servicioId = "Elige el servicio";
  if (form.value.nombre.trim().length < 2) found.nombre = "Escribe el nombre";
  if (!fechaElegida.value) found.fecha = "No hay una fecha con cupo disponible";
  errors.value = found;
  if (Object.keys(found).length > 0) return;

  enviando.value = true;
  try {
    const f = await fichasApi.crear({
      servicioId: servicioId.value,
      fecha: fechaElegida.value ?? undefined,
      nombre: form.value.nombre.trim(),
      documento: form.value.documento.trim() || null,
      telefono: form.value.telefono.trim() || null,
      referencia: form.value.referencia.trim() || null,
    });
    ticket.value = f;
    form.value = { nombre: "", documento: "", telefono: "", referencia: "" };
    toast.success(`Ficha ${f.codigo} entregada`);
    await Promise.all([cargarCupos(true), cargarLista(true)]);
  } catch (e) {
    const info = parseApiError(e);
    errors.value = info.fieldErrors;
    toast.error(info.message); // ej. "Se acabaron las fichas para ese día"
    void cargarCupos(); // el cupo pudo cambiar: se actualiza
  } finally {
    enviando.value = false;
  }
}

async function imprimir(f: Ficha) {
  ticket.value = f;
  await nextTick(); // espera a que el papelito exista en pantalla antes de imprimir
  window.print();
}

// --- Fichas de un día ---
const dia = ref(hoy);
const fichas = ref<Ficha[]>([]);
const resumen = ref<ResumenFichas[]>([]);
const cargandoLista = ref(false);

async function cargarLista(silencioso = false) {
  if (!silencioso) cargandoLista.value = true;
  try {
    const r = await fichasApi.list({ fecha: dia.value || hoy });
    fichas.value = r.data;
    resumen.value = r.meta.resumen;
  } catch (e) {
    if (!silencioso) toast.error(parseApiError(e).message);
  } finally {
    cargandoLista.value = false;
  }
}

watch(dia, () => void cargarLista());
usePolling(() => cargarLista(true), 30); // otro operador pudo entregar fichas

const cancelando = ref<string | null>(null);
async function cancelar(f: Ficha) {
  if (!window.confirm(`¿Cancelar la ficha ${f.codigo} de ${f.nombre}? Se libera su cupo.`)) return;
  cancelando.value = f.id;
  try {
    await fichasApi.cancelar(f.id);
    toast.success(`Ficha ${f.codigo} cancelada`);
    if (ticket.value?.id === f.id) ticket.value = null;
    await Promise.all([cargarLista(true), cargarCupos(true)]);
  } catch (e) {
    toast.error(parseApiError(e).message);
  } finally {
    cancelando.value = null;
  }
}

const ESTADO: Record<EstadoFicha, { label: string; clase: string }> = {
  ACTIVA: { label: "Activa", clase: "badge-info" },
  EN_COLA: { label: "En cola", clase: "badge-warning" },
  ATENDIDA: { label: "Atendida", clase: "badge-success" },
  NO_ASISTIO: { label: "No asistió", clase: "badge-neutral" },
  CANCELADA: { label: "Cancelada", clase: "badge-neutral" },
};

const etiquetaReferencia = RUBRO.persona?.titulo ?? "Referencia";

onMounted(async () => {
  try {
    servicios.value = await fichasApi.servicios();
    // Con un solo servicio, no hace falta elegir.
    if (servicios.value.length === 1) servicioId.value = servicios.value[0]!.id;
  } catch (e) {
    toast.error(parseApiError(e).message);
  } finally {
    cargandoServicios.value = false;
  }
  await cargarLista();
});
</script>

<template>
  <section class="space-y-6">
    <div>
      <h1 class="text-2xl font-semibold tracking-tight">Fichas</h1>
      <p class="mt-1 text-sm text-base-content/70">
        Números con cupo por día. Cuando se acaban las de hoy, se entregan para el siguiente día con
        cupo. El día de la ficha, la persona hace check-in en «Turnos».
      </p>
    </div>

    <div class="grid items-start gap-6 lg:grid-cols-[22rem_1fr]">
      <!-- ENTREGAR -->
      <div class="space-y-4 no-imprimir">
        <form class="tarjeta space-y-4 p-4" novalidate @submit.prevent="entregar">
          <h2 class="font-medium">Entregar una ficha</h2>

          <p v-if="cargandoServicios" class="text-sm text-base-content/70">Cargando...</p>
          <p
            v-else-if="servicios.length === 0"
            class="alert alert-info alert-soft text-sm"
            role="status"
          >
            Ningún servicio entrega fichas todavía. El administrador puede activarlas en «Servicios
            y horarios».
          </p>

          <template v-else>
            <AppSelect v-model="servicioId" label="Servicio" :error="errors.servicioId">
              <option value="" disabled>Elige el servicio</option>
              <option v-for="s in servicios" :key="s.id" :value="s.id">
                {{ s.nombre }} ({{ s.fichasPorDia }} por día)
              </option>
            </AppSelect>

            <template v-if="servicioId">
              <p v-if="cargandoCupos && !cupos" class="text-sm text-base-content/70">
                Buscando cupo...
              </p>

              <template v-if="cupos">
                <p
                  v-if="cupos.sugerida === null"
                  class="alert alert-error alert-soft text-sm"
                  role="alert"
                >
                  No hay cupo en los próximos 60 días para este servicio.
                </p>
                <p
                  v-else-if="sugeridaNoEsHoy"
                  class="alert alert-warning alert-soft text-sm"
                  role="status"
                >
                  Las fichas de hoy se acabaron. La próxima fecha con cupo es el
                  {{ formatDay(cupos.sugerida) }}.
                </p>

                <fieldset class="space-y-2">
                  <legend class="text-sm font-medium">Para qué día</legend>
                  <div class="flex flex-wrap gap-2">
                    <button
                      v-for="f in cupos.fechas"
                      :key="f.fecha"
                      type="button"
                      class="btn btn-sm h-auto flex-col items-start gap-0 py-1.5"
                      :class="
                        f.fecha === fechaElegida
                          ? 'btn-primary'
                          : f.libres === 0
                            ? 'btn-disabled'
                            : 'btn-outline'
                      "
                      :disabled="f.libres === 0"
                      :aria-pressed="f.fecha === fechaElegida"
                      @click="fechaElegida = f.fecha"
                    >
                      <span>{{ f.fecha === hoy ? "Hoy" : formatDay(f.fecha) }}</span>
                      <span class="text-xs font-normal opacity-80">
                        {{ f.libres === 0 ? "Lleno" : `${f.libres} de ${f.cupo} libres` }}
                      </span>
                    </button>
                  </div>
                  <p v-if="errors.fecha" class="text-xs text-error">{{ errors.fecha }}</p>
                </fieldset>
              </template>

              <AppInput
                v-model="form.nombre"
                label="Nombre completo"
                maxlength="100"
                :error="errors.nombre"
              />
              <AppInput
                v-model="form.documento"
                label="CI (opcional)"
                autocomplete="off"
                :error="errors.documento"
              />
              <AppInput
                v-model="form.telefono"
                label="Teléfono (opcional)"
                type="tel"
                inputmode="tel"
                :error="errors.telefono"
              />
              <AppInput
                v-if="RUBRO.persona"
                v-model="form.referencia"
                :label="`${etiquetaReferencia} (opcional)`"
                maxlength="100"
                :error="errors.referencia"
              />

              <AppButton type="submit" class="w-full" :loading="enviando" :disabled="!fechaElegida">
                Entregar ficha
              </AppButton>
            </template>
          </template>
        </form>
      </div>

      <div class="space-y-6">
        <!-- EL PAPELITO: se ve en pantalla y es lo único que sale al imprimir -->
        <div v-if="ticket" class="tarjeta imprimible p-6 text-center">
          <p class="text-sm text-base-content/70">{{ ticket.servicio.nombre }}</p>
          <p class="my-2 font-mono text-6xl font-bold tracking-wider text-primary">
            {{ ticket.codigo }}
          </p>
          <p class="text-lg font-medium">{{ formatDay(ticket.fecha) }}</p>
          <p class="mt-3">{{ ticket.nombre }}</p>
          <p v-if="ticket.referencia" class="text-sm text-base-content/70">
            {{ ticket.referencia }}
          </p>
          <p class="mt-4 text-sm text-base-content/80">
            Presenta esta ficha el día indicado y entrégala en ventanilla para hacer tu check-in.
          </p>
          <div class="mt-4 flex justify-center gap-2 no-imprimir">
            <AppButton @click="imprimir(ticket)">Imprimir</AppButton>
            <AppButton variant="ghost" @click="ticket = null">Cerrar</AppButton>
          </div>
        </div>

        <!-- LISTA DEL DÍA -->
        <div class="space-y-3 no-imprimir">
          <div class="flex flex-wrap items-center gap-3">
            <h2 class="font-medium">Fichas del día</h2>
            <input v-model="dia" type="date" aria-label="Día" class="input w-44" />
            <AppButton v-if="dia !== hoy" variant="ghost" @click="dia = hoy">Hoy</AppButton>
          </div>

          <div v-if="resumen.length" class="flex flex-wrap gap-2">
            <span
              v-for="r in resumen"
              :key="r.servicioId"
              class="badge badge-soft h-auto py-1.5"
              :class="r.libres === 0 ? 'badge-error' : 'badge-success'"
            >
              {{ r.nombre }}: {{ r.usadas }}/{{ r.cupo }}
              {{ r.libres === 0 ? "· lleno" : `· ${r.libres} libres` }}
            </span>
          </div>

          <div class="tarjeta overflow-x-auto">
            <table class="table">
              <thead>
                <tr>
                  <th>Ficha</th>
                  <th>Persona</th>
                  <th>Servicio</th>
                  <th>Estado</th>
                  <th class="text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="cargandoLista && fichas.length === 0">
                  <td colspan="5" class="py-8 text-center text-base-content/70">Cargando...</td>
                </tr>
                <tr v-else-if="fichas.length === 0">
                  <td colspan="5" class="py-8 text-center text-base-content/70">
                    No hay fichas para este día.
                  </td>
                </tr>
                <tr
                  v-for="f in fichas"
                  :key="f.id"
                  :class="f.estado === 'CANCELADA' && 'opacity-60'"
                >
                  <td class="font-mono font-medium whitespace-nowrap">{{ f.codigo }}</td>
                  <td>
                    {{ f.nombre }}
                    <span v-if="f.referencia" class="block text-xs text-base-content/70">
                      {{ f.referencia }}
                    </span>
                  </td>
                  <td>{{ f.servicio.nombre }}</td>
                  <td>
                    <span
                      class="badge badge-soft whitespace-nowrap"
                      :class="ESTADO[f.estado].clase"
                    >
                      {{ ESTADO[f.estado].label }}
                    </span>
                  </td>
                  <td>
                    <div class="flex justify-end gap-2">
                      <AppButton size="sm" variant="secondary" @click="imprimir(f)">
                        Imprimir
                      </AppButton>
                      <AppButton
                        v-if="f.estado === 'ACTIVA'"
                        size="sm"
                        variant="danger-soft"
                        :loading="cancelando === f.id"
                        @click="cancelar(f)"
                      >
                        Cancelar
                      </AppButton>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
