<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { parseApiError } from "@/api/errors";
import type { Disponibilidad, Franja } from "@/api/types";
import AppButton from "@/components/ui/AppButton.vue";
import { formatDay, hoyISO, sumarDias } from "@/lib/format";
import { publicApi } from "@/features/public/public.api";

// Elegir DÍA y HORA de un servicio. Lo usan: "cambiar horario" de una cita (público) y
// "asignar hora" de la lista de espera (personal). Lee la disponibilidad pública, así que
// siempre muestra lo mismo que verá quien reserva.
//
// Cuántos días adelante se puede reservar (igual que CITA_MAX_DIAS_ANTICIPACION de la API; si
// el colegio lo cambia allá y no aquí, la API responde con un mensaje claro).
const MAX_DIAS = 30;

const props = defineProps<{
  servicioId: string;
  fechaInicial?: string; // día con el que abre (si ya pasó, abre en hoy)
  actual?: string | null; // la hora que ya tiene (ISO): se muestra pero no se puede elegir
}>();
const franja = defineModel<Franja | null>({ default: null });

const hoy = hoyISO();
const maxFecha = sumarDias(hoy, MAX_DIAS);
const fecha = ref(props.fechaInicial && props.fechaInicial >= hoy ? props.fechaInicial : hoy);
const disp = ref<Disponibilidad | null>(null);
const cargando = ref(false);
const error = ref("");
let pedido = 0; // descarta respuestas viejas si se cambia de día rápido

const libres = computed(() => disp.value?.franjas.filter((f) => f.libre).length ?? 0);

async function cargar() {
  const mio = ++pedido;
  cargando.value = true;
  error.value = "";
  try {
    const r = await publicApi.disponibilidad(props.servicioId, fecha.value);
    if (mio !== pedido) return;
    disp.value = r;
    if (franja.value && !r.franjas.some((f) => f.inicio === franja.value?.inicio && f.libre)) {
      franja.value = null; // la elegida se ocupó mientras tanto
    }
  } catch (e) {
    if (mio !== pedido) return;
    disp.value = null;
    error.value = parseApiError(e).message;
  } finally {
    if (mio === pedido) cargando.value = false;
  }
}

watch(fecha, () => {
  franja.value = null;
  void cargar();
});
onMounted(cargar);

function mover(dias: number) {
  const nueva = sumarDias(fecha.value, dias);
  if (nueva >= hoy && nueva <= maxFecha) fecha.value = nueva;
}

defineExpose({ recargar: cargar });
</script>

<template>
  <div class="space-y-3">
    <div class="flex flex-wrap items-center gap-2">
      <AppButton
        variant="secondary"
        :disabled="fecha <= hoy"
        aria-label="Día anterior"
        @click="mover(-1)"
        >←</AppButton
      >
      <input
        v-model="fecha"
        type="date"
        :min="hoy"
        :max="maxFecha"
        aria-label="Día"
        class="input w-44"
      />
      <AppButton
        variant="secondary"
        :disabled="fecha >= maxFecha"
        aria-label="Día siguiente"
        @click="mover(1)"
        >→</AppButton
      >
      <span class="text-sm text-base-content/80">{{ formatDay(fecha) }}</span>
    </div>

    <p v-if="cargando && !disp" class="text-sm text-base-content/70">Buscando horarios...</p>
    <p v-else-if="error" role="alert" class="alert alert-error alert-soft text-sm">{{ error }}</p>
    <template v-else-if="disp">
      <p v-if="disp.cerrado" class="alert text-sm">{{ disp.cerrado }}. Prueba con otro día.</p>
      <template v-else>
        <p class="text-sm text-base-content/80">
          {{ libres }} {{ libres === 1 ? "horario libre" : "horarios libres" }}
        </p>
        <div class="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-6">
          <AppButton
            v-for="f in disp.franjas"
            :key="f.inicio"
            size="sm"
            :variant="franja?.inicio === f.inicio ? 'primary' : 'secondary'"
            :disabled="!f.libre || f.inicio === actual"
            :aria-pressed="franja?.inicio === f.inicio"
            :class="{ 'line-through': !f.libre && f.inicio !== actual }"
            :title="f.inicio === actual ? 'Tu horario actual' : undefined"
            @click="franja = f"
          >
            {{ f.hora }}<span v-if="f.inicio === actual" class="sr-only"> (actual)</span>
          </AppButton>
        </div>
      </template>
    </template>
  </div>
</template>
