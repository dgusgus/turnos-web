<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { parseApiError } from "@/api/errors";
import type { Reporte, Servicio } from "@/api/types";
import AppButton from "@/components/ui/AppButton.vue";
import AppInput from "@/components/ui/AppInput.vue";
import AppSelect from "@/components/ui/AppSelect.vue";
import { formatDay, hoyISO, sumarDias } from "@/lib/format";
import { alturaBarra, formatMin, formatPct, horasConMovimiento } from "@/lib/reportes";
import { serviciosApi } from "@/features/servicios/servicios.api";
import { useToastStore } from "@/stores/toast";
import { reportesApi } from "./reportes.api";

// ADMIN: cómo está funcionando la atención. Todo sale de los turnos, citas y fichas que ya existen.
// Los gráficos son barras CSS (sin librerías): suficientes para ver tendencias y horas pico.
const toast = useToastStore();

const filtro = reactive({ desde: sumarDias(hoyISO(), -29), hasta: hoyISO(), servicioId: "" });
const servicios = ref<Servicio[]>([]);
const reporte = ref<Reporte | null>(null);
const loading = ref(false);
const exportando = ref(false);
const error = ref("");

const params = () => ({
  desde: filtro.desde,
  hasta: filtro.hasta,
  ...(filtro.servicioId && { servicioId: filtro.servicioId }),
});

async function cargar() {
  loading.value = true;
  error.value = "";
  try {
    reporte.value = await reportesApi.resumen(params());
  } catch (e) {
    error.value = parseApiError(e).message; // ej. "El rango máximo es de 92 días"
  } finally {
    loading.value = false;
  }
}

function rapido(dias: number) {
  filtro.hasta = hoyISO();
  filtro.desde = sumarDias(filtro.hasta, -(dias - 1));
  void cargar();
}

async function exportar() {
  exportando.value = true;
  try {
    await reportesApi.descargarTurnosCsv(params());
  } catch (e) {
    toast.error(parseApiError(e).message);
  } finally {
    exportando.value = false;
  }
}

onMounted(async () => {
  void cargar();
  try {
    servicios.value = (await serviciosApi.list({ limit: 100 })).data;
  } catch {
    /* sin la lista, el filtro por servicio simplemente no ofrece opciones */
  }
});

const maxDia = computed(() => Math.max(0, ...(reporte.value?.porDia.map((d) => d.turnos) ?? [])));
const horas = computed(() => horasConMovimiento(reporte.value?.porHora ?? []));
const maxHora = computed(() => Math.max(0, ...horas.value.map((h) => h.turnos)));
const horaPico = computed(() =>
  horas.value.find((h) => h.turnos === maxHora.value && h.turnos > 0),
);
const sinDatos = computed(
  () =>
    !!reporte.value &&
    reporte.value.turnos.total + reporte.value.citas.total + reporte.value.fichas.total === 0,
);
const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;
</script>

<template>
  <section class="space-y-6">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">Reportes</h1>
        <p class="text-sm text-base-content/70">
          Cuánto se espera, cuánto dura la atención, a qué hora llega la gente y cuántas citas se
          pierden.
        </p>
      </div>
      <AppButton variant="secondary" :loading="exportando" :disabled="!reporte" @click="exportar">
        Descargar turnos (CSV)
      </AppButton>
    </div>

    <!-- Filtros -->
    <form class="tarjeta flex flex-wrap items-end gap-3 p-4" @submit.prevent="cargar">
      <AppInput v-model="filtro.desde" type="date" label="Desde" :max="filtro.hasta" />
      <AppInput v-model="filtro.hasta" type="date" label="Hasta" :min="filtro.desde" />
      <AppSelect v-model="filtro.servicioId" label="Servicio">
        <option value="">Todos</option>
        <option v-for="s in servicios" :key="s.id" :value="s.id">{{ s.nombre }}</option>
      </AppSelect>
      <AppButton type="submit" :loading="loading">Ver reporte</AppButton>
      <div class="flex gap-1">
        <AppButton size="sm" variant="ghost" @click="rapido(1)">Hoy</AppButton>
        <AppButton size="sm" variant="ghost" @click="rapido(7)">7 días</AppButton>
        <AppButton size="sm" variant="ghost" @click="rapido(30)">30 días</AppButton>
        <AppButton size="sm" variant="ghost" @click="rapido(90)">90 días</AppButton>
      </div>
    </form>

    <p v-if="error" class="alert alert-error" role="alert">{{ error }}</p>

    <template v-if="reporte">
      <p v-if="sinDatos" class="tarjeta p-6 text-center text-base-content/70">
        No hay movimiento en este período. Prueba con un rango más amplio.
      </p>

      <template v-else>
        <!-- Indicadores -->
        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div class="tarjeta p-4">
            <p class="text-sm text-base-content/70">Turnos atendidos</p>
            <p class="text-3xl font-semibold">{{ reporte.turnos.finalizados }}</p>
            <p class="text-xs text-base-content/60">
              de {{ reporte.turnos.total }} · {{ reporte.turnos.noSePresento }} no se presentaron ·
              {{ reporte.turnos.cancelados }} cancelados
            </p>
          </div>
          <div class="tarjeta p-4">
            <p class="text-sm text-base-content/70">Espera promedio</p>
            <p class="text-3xl font-semibold">{{ formatMin(reporte.turnos.esperaPromedioMin) }}</p>
            <p class="text-xs text-base-content/60">
              El 90 % esperó {{ formatMin(reporte.turnos.esperaP90Min) }} o menos
            </p>
          </div>
          <div class="tarjeta p-4">
            <p class="text-sm text-base-content/70">Duración de la atención</p>
            <p class="text-3xl font-semibold">
              {{ formatMin(reporte.turnos.atencionPromedioMin) }}
            </p>
            <p class="text-xs text-base-content/60">Promedio por turno finalizado</p>
          </div>
          <div class="tarjeta p-4">
            <p class="text-sm text-base-content/70">Ausencia en citas</p>
            <p class="text-3xl font-semibold">{{ formatPct(reporte.citas.tasaAusenciaPct) }}</p>
            <p class="text-xs text-base-content/60">
              {{ reporte.citas.noAsistio }} no asistieron de
              {{ reporte.citas.atendidas + reporte.citas.noAsistio }} resueltas
            </p>
          </div>
        </div>

        <!-- Turnos por día -->
        <div class="tarjeta p-4">
          <h2 class="font-medium">Turnos por día</h2>
          <div
            class="mt-3 flex h-40 items-end gap-px"
            role="img"
            :aria-label="`Turnos por día, máximo ${maxDia}`"
          >
            <div
              v-for="d in reporte.porDia"
              :key="d.fecha"
              class="flex-1 rounded-t bg-primary/70 transition hover:bg-primary"
              :style="{ height: alturaBarra(d.turnos, maxDia) + '%' }"
              :title="`${formatDay(d.fecha)}: ${d.turnos} turnos (${d.finalizados} atendidos, ${d.noSePresento} no se presentaron)`"
            />
          </div>
          <div class="mt-1 flex justify-between text-xs text-base-content/60">
            <span>{{ formatDay(reporte.rango.desde) }}</span>
            <span>{{ formatDay(reporte.rango.hasta) }}</span>
          </div>
        </div>

        <!-- Horas pico -->
        <div class="tarjeta p-4">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <h2 class="font-medium">¿A qué hora llega la gente?</h2>
            <p v-if="horaPico" class="text-sm text-base-content/70">
              Hora pico: <strong>{{ hh(horaPico.hora) }}</strong> ({{ horaPico.turnos }} turnos)
            </p>
          </div>
          <div v-if="horas.length" class="mt-3 flex h-36 items-end gap-1">
            <div
              v-for="h in horas"
              :key="h.hora"
              class="flex h-full flex-1 flex-col justify-end text-center"
            >
              <div
                class="rounded-t"
                :class="h.hora === horaPico?.hora ? 'bg-warning' : 'bg-primary/70'"
                :style="{ height: alturaBarra(h.turnos, maxHora) + '%' }"
                :title="`${hh(h.hora)}: ${h.turnos} turnos`"
              />
              <span class="mt-1 text-[10px] text-base-content/60">{{ h.hora }}</span>
            </div>
          </div>
          <p v-else class="mt-3 text-sm text-base-content/60">Sin turnos en este período.</p>
          <p class="mt-2 text-xs text-base-content/60">
            Úsalo para decidir cuántas ventanillas abrir y a qué hora reforzar al personal.
          </p>
        </div>

        <!-- Por servicio y por ventanilla -->
        <div class="grid gap-4 xl:grid-cols-2">
          <div class="tarjeta overflow-x-auto p-4">
            <h2 class="mb-2 font-medium">Por servicio</h2>
            <table class="table table-sm">
              <thead>
                <tr>
                  <th>Servicio</th>
                  <th class="text-right">Turnos</th>
                  <th class="text-right">No vinieron</th>
                  <th class="text-right">Espera</th>
                  <th class="text-right">Atención</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="s in reporte.porServicio" :key="s.servicioId">
                  <td>{{ s.nombre }}</td>
                  <td class="text-right">{{ s.total }}</td>
                  <td class="text-right">{{ s.noSePresento }}</td>
                  <td class="text-right">{{ formatMin(s.esperaPromedioMin) }}</td>
                  <td class="text-right">{{ formatMin(s.atencionPromedioMin) }}</td>
                </tr>
                <tr v-if="!reporte.porServicio.length">
                  <td colspan="5" class="text-center text-base-content/60">Sin datos</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="tarjeta overflow-x-auto p-4">
            <h2 class="mb-2 font-medium">Por ventanilla</h2>
            <table class="table table-sm">
              <thead>
                <tr>
                  <th>Ventanilla</th>
                  <th class="text-right">Atendidos</th>
                  <th class="text-right">Atención promedio</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="v in reporte.porVentanilla" :key="v.ventanillaId">
                  <td>{{ v.nombre }}</td>
                  <td class="text-right">{{ v.atendidos }}</td>
                  <td class="text-right">{{ formatMin(v.atencionPromedioMin) }}</td>
                </tr>
                <tr v-if="!reporte.porVentanilla.length">
                  <td colspan="3" class="text-center text-base-content/60">Sin datos</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Citas y fichas -->
        <div class="grid gap-4 sm:grid-cols-2">
          <div class="tarjeta p-4">
            <h2 class="font-medium">Citas</h2>
            <p class="mt-1 text-sm text-base-content/80">
              {{ reporte.citas.total }} en total: {{ reporte.citas.atendidas }} atendidas,
              {{ reporte.citas.noAsistio }} no asistieron,
              {{ reporte.citas.canceladas }} canceladas, {{ reporte.citas.rechazadas }} rechazadas.
            </p>
          </div>
          <div class="tarjeta p-4">
            <h2 class="font-medium">Fichas</h2>
            <p class="mt-1 text-sm text-base-content/80">
              {{ reporte.fichas.total }} entregadas: {{ reporte.fichas.atendidas }} atendidas,
              {{ reporte.fichas.noAsistio }} no asistieron.
            </p>
          </div>
        </div>
      </template>
    </template>

    <p v-else-if="loading" class="text-center text-base-content/60">Calculando…</p>
  </section>
</template>
