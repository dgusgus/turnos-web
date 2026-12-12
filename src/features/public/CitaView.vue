<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { parseApiError } from "@/api/errors";
import type { CitaSeguimiento, Franja } from "@/api/types";
import AppButton from "@/components/ui/AppButton.vue";
import SelectorHorario from "@/components/SelectorHorario.vue";
import EstadoBadge from "@/features/citas/EstadoBadge.vue";
import { capitalizar, RUBRO } from "@/config/rubro";
import { formatDateTime } from "@/lib/format";
import { getMisCitas, guardarMiCita, quitarMiCita } from "@/lib/misCitas";
import { usePolling } from "@/lib/polling";
import { useToastStore } from "@/stores/toast";
import { publicApi } from "./public.api";

// "Mi cita" con el ENLACE SECRETO (/cita/:token): estado, motivo de rechazo y cancelar.
const route = useRoute();
const toast = useToastStore();

const token = computed(() => String(route.params.token ?? ""));
const cita = ref<CitaSeguimiento | null>(null);
const cargando = ref(true);
const error = ref("");
const cancelando = ref(false);
const guardada = ref(getMisCitas().some((c) => c.token === token.value));

async function cargar() {
  try {
    cita.value = await publicApi.citaPorToken(token.value);
    error.value = "";
  } catch (e) {
    // En una actualización automática, un fallo de red no borra la cita que ya se mostraba
    if (!cita.value) error.value = parseApiError(e).message;
  } finally {
    cargando.value = false;
  }
}

// Mientras espera la aprobación, se revisa sola cada tanto.
usePolling(() => {
  if (cita.value?.estado === "PENDIENTE") void cargar();
}, 30);

async function cancelar() {
  if (!window.confirm("¿Cancelar esta cita? Tu horario quedará libre para otra persona.")) return;
  cancelando.value = true;
  try {
    cita.value = await publicApi.cancelar(token.value);
    toast.success("Cita cancelada");
  } catch (e) {
    toast.error(parseApiError(e).message);
    await cargar();
  } finally {
    cancelando.value = false;
  }
}

// --- Cambiar el horario (mismo código y mismo enlace; solo se mueve la hora) ---
const cambiando = ref(false);
const nuevaFranja = ref<Franja | null>(null);
const guardandoCambio = ref(false);

function abrirCambio() {
  nuevaFranja.value = null;
  cambiando.value = true;
}

async function confirmarCambio() {
  if (!nuevaFranja.value) return;
  guardandoCambio.value = true;
  try {
    cita.value = await publicApi.reprogramar(token.value, nuevaFranja.value.inicio);
    toast.success("Horario cambiado");
    cambiando.value = false;
    nuevaFranja.value = null;
    // Si la cita estaba guardada en este dispositivo, se actualiza la hora que recuerda
    if (guardada.value) {
      guardarMiCita({
        token: token.value,
        codigo: cita.value.codigo,
        inicio: cita.value.inicio,
        servicio: cita.value.servicio.nombre,
      });
    }
  } catch (e) {
    toast.error(parseApiError(e).message);
    // La hora pudo ocuparse mientras elegías: se vuelve a cargar para ver el estado real
    await cargar();
  } finally {
    guardandoCambio.value = false;
  }
}

function alternarGuardada() {
  if (!cita.value) return;
  if (guardada.value) {
    quitarMiCita(token.value);
  } else {
    guardarMiCita({
      token: token.value,
      codigo: cita.value.codigo,
      inicio: cita.value.inicio,
      servicio: cita.value.servicio.nombre,
    });
  }
  guardada.value = getMisCitas().some((c) => c.token === token.value);
}

onMounted(cargar);
</script>

<template>
  <section class="mx-auto max-w-xl space-y-5">
    <p v-if="cargando" class="text-base-content/70">Cargando tu cita...</p>

    <div v-else-if="error" class="space-y-3 tarjeta p-6">
      <h1 class="text-lg font-semibold">No pudimos abrir esta cita</h1>
      <p role="alert" class="text-sm text-base-content/80">{{ error }}</p>
      <RouterLink to="/mi-cita" class="text-sm font-medium text-primary hover:underline">
        Buscarla con mi código y CI
      </RouterLink>
    </div>

    <template v-else-if="cita">
      <div class="space-y-4 tarjeta p-6">
        <div>
          <p class="text-sm text-base-content/70">Código de tu cita</p>
          <p class="font-mono text-4xl font-semibold tracking-wider text-primary">
            {{ cita.codigo }}
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <EstadoBadge :estado="cita.estado" />
          <span class="text-sm text-base-content/80">
            {{ cita.servicio.nombre }} · {{ formatDateTime(cita.inicio) }}
          </span>
        </div>

        <p v-if="cita.estado === 'PENDIENTE'" class="alert alert-warning alert-soft text-sm">
          {{ capitalizar(RUBRO.el) }} todavía no responde. Esta página se actualiza sola; también
          puedes volver más tarde con tu enlace.
        </p>
        <p v-else-if="cita.estado === 'CONFIRMADA'" class="text-sm text-base-content/80">
          Llega unos minutos antes y lleva tu carnet de identidad.
        </p>
        <div v-else-if="cita.estado === 'RECHAZADA'" class="alert alert-error alert-soft text-sm">
          <div>
            <p class="font-medium">Motivo del rechazo</p>
            <p>{{ cita.motivoRechazo ?? "Sin motivo indicado." }}</p>
            <RouterLink to="/reservar" class="link mt-2 inline-block font-medium">
              Reservar otro horario
            </RouterLink>
          </div>
        </div>

        <dl class="grid gap-x-6 gap-y-3 border-t border-base-300 pt-4 text-sm sm:grid-cols-2">
          <div>
            <dt class="text-base-content/70">A nombre de</dt>
            <dd class="font-medium">{{ cita.nombres }} {{ cita.apellidos }}</dd>
          </div>
          <div v-if="RUBRO.persona">
            <dt class="text-base-content/70">{{ RUBRO.persona.titulo }}</dt>
            <dd class="font-medium">
              {{ cita.estudianteNombre
              }}<template v-if="cita.estudianteCurso"> · {{ cita.estudianteCurso }}</template>
            </dd>
          </div>
          <div class="sm:col-span-2">
            <dt class="text-base-content/70">Motivo</dt>
            <dd>{{ cita.motivo }}</dd>
          </div>
        </dl>
      </div>

      <!-- Cambiar horario -->
      <div v-if="cambiando" class="space-y-4 tarjeta p-6">
        <div>
          <h2 class="font-medium">Elige tu nuevo horario</h2>
          <p class="text-sm text-base-content/70">
            Tu código y tu enlace no cambian. Te
            {{
              cita.reprogramacionesRestantes === 1
                ? "queda 1 cambio"
                : `quedan ${cita.reprogramacionesRestantes} cambios`
            }}.
          </p>
        </div>
        <SelectorHorario
          v-model="nuevaFranja"
          :servicio-id="cita.servicioId"
          :fecha-inicial="cita.inicio.slice(0, 10)"
          :actual="cita.inicio"
        />
        <div v-if="nuevaFranja" class="alert text-sm">
          {{ cita.servicio.nombre }} · {{ formatDateTime(nuevaFranja.inicio) }}
        </div>
        <div class="flex flex-wrap gap-2">
          <AppButton :disabled="!nuevaFranja" :loading="guardandoCambio" @click="confirmarCambio">
            Confirmar cambio
          </AppButton>
          <AppButton variant="ghost" @click="cambiando = false">No cambiar</AppButton>
        </div>
      </div>

      <div class="flex flex-wrap gap-2">
        <AppButton v-if="cita.puedeReprogramar && !cambiando" @click="abrirCambio">
          Cambiar horario
        </AppButton>
        <AppButton
          v-if="cita.puedeCancelar"
          variant="danger"
          :loading="cancelando"
          @click="cancelar"
        >
          Cancelar cita
        </AppButton>
        <AppButton variant="secondary" @click="alternarGuardada">
          {{ guardada ? "Quitar de este dispositivo" : "Guardar en este dispositivo" }}
        </AppButton>
        <RouterLink to="/agenda"
          ><AppButton variant="ghost">Ver agenda del día</AppButton></RouterLink
        >
      </div>
    </template>
  </section>
</template>
