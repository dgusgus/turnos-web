<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { parseApiError } from "@/api/errors";
import type { EstadoListaEspera, ListaEsperaItem } from "@/api/types";
import AppButton from "@/components/ui/AppButton.vue";
import { formatDateTime, formatDay } from "@/lib/format";
import { usePolling } from "@/lib/polling";
import { useToastStore } from "@/stores/toast";
import AsignarEsperaModal from "./AsignarEsperaModal.vue";
import { listaEsperaApi } from "./lista-espera.api";

// Personas que querían un día que estaba completo. Si se libera una hora (alguien cancela), aquí
// aparece el aviso «hay N horarios libres»: se les llama y con un clic se convierten en cita.
const toast = useToastStore();

const ESTADOS: { valor: EstadoListaEspera; label: string }[] = [
  { valor: "ESPERANDO", label: "En espera" },
  { valor: "ASIGNADA", label: "Con hora asignada" },
  { valor: "CANCELADA", label: "Descartadas" },
  { valor: "VENCIDA", label: "Vencidas" },
];

const estado = ref<EstadoListaEspera>("ESPERANDO");
const items = ref<ListaEsperaItem[]>([]);
const loading = ref(true);
const error = ref("");

async function cargar() {
  try {
    items.value = await listaEsperaApi.list({ estado: estado.value });
    error.value = "";
  } catch (e) {
    error.value = parseApiError(e).message;
  } finally {
    loading.value = false;
  }
}

function cambiarEstado(valor: EstadoListaEspera) {
  estado.value = valor;
  loading.value = true;
  void cargar();
}

onMounted(cargar);
usePolling(cargar, 60); // las horas libres cambian cuando alguien cancela

// Agrupado por servicio y día, como lo piensa el operador: «Secretaría · jueves 11»
const grupos = computed(() => {
  const mapa = new Map<string, { titulo: string; libres: number; items: ListaEsperaItem[] }>();
  for (const i of items.value) {
    const clave = `${i.servicio.id}|${i.fecha}`;
    const g = mapa.get(clave) ?? {
      titulo: `${i.servicio.nombre} · ${formatDay(i.fecha)}`,
      libres: i.horariosLibres,
      items: [],
    };
    g.items.push(i);
    mapa.set(clave, g);
  }
  return [...mapa.values()];
});

// --- asignar / descartar ---
const asignando = ref<ListaEsperaItem | null>(null);
const modalAbierto = ref(false);

function asignar(i: ListaEsperaItem) {
  asignando.value = i;
  modalAbierto.value = true;
}

async function descartar(i: ListaEsperaItem) {
  if (!window.confirm(`¿Sacar a ${i.nombres} ${i.apellidos} de la lista de espera?`)) return;
  try {
    await listaEsperaApi.descartar(i.id);
    toast.success("Quitado de la lista");
  } catch (e) {
    toast.error(parseApiError(e).message);
  }
  await cargar();
}
</script>

<template>
  <section class="space-y-5">
    <div>
      <h1 class="text-2xl font-semibold tracking-tight">Lista de espera</h1>
      <p class="text-sm text-base-content/70">
        Personas que querían un día completo. Si se libera una hora, llámalas por orden de llegada.
      </p>
    </div>

    <div class="flex flex-wrap gap-1" role="tablist">
      <button
        v-for="e in ESTADOS"
        :key="e.valor"
        type="button"
        role="tab"
        class="btn btn-sm"
        :class="estado === e.valor ? 'btn-primary' : 'btn-ghost'"
        :aria-selected="estado === e.valor"
        @click="cambiarEstado(e.valor)"
      >
        {{ e.label }}
      </button>
    </div>

    <p v-if="error" role="alert" class="alert alert-error alert-soft text-sm">{{ error }}</p>
    <p v-else-if="loading" class="text-base-content/60">Cargando...</p>
    <p v-else-if="grupos.length === 0" class="tarjeta p-6 text-center text-base-content/70">
      No hay nadie en esta lista.
    </p>

    <div v-for="g in grupos" :key="g.titulo" class="tarjeta overflow-hidden">
      <div
        class="flex flex-wrap items-center justify-between gap-2 border-b border-base-300 bg-base-200/50 px-4 py-3"
      >
        <h2 class="font-medium">{{ g.titulo }}</h2>
        <span v-if="estado === 'ESPERANDO' && g.libres > 0" class="badge badge-success">
          ¡Hay {{ g.libres }} {{ g.libres === 1 ? "horario libre" : "horarios libres" }}!
        </span>
        <span v-else-if="estado === 'ESPERANDO'" class="badge badge-ghost">Día completo</span>
      </div>

      <ul class="divide-y divide-base-300">
        <li
          v-for="(i, n) in g.items"
          :key="i.id"
          class="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
        >
          <div class="min-w-0">
            <p class="font-medium">
              <span v-if="estado === 'ESPERANDO'" class="mr-1 text-base-content/50"
                >{{ n + 1 }}.</span
              >
              {{ i.nombres }} {{ i.apellidos }}
              <span class="font-normal text-base-content/60">· CI {{ i.documento }}</span>
            </p>
            <p class="text-sm text-base-content/80">
              <a class="link" :href="`tel:${i.telefono}`">{{ i.telefono }}</a>
              · {{ i.estudianteNombre
              }}<template v-if="i.estudianteCurso"> ({{ i.estudianteCurso }})</template>
            </p>
            <p class="text-sm text-base-content/70">{{ i.motivo }}</p>
            <p class="text-xs text-base-content/50">Se anotó {{ formatDateTime(i.creadoEn) }}</p>
          </div>
          <div v-if="estado === 'ESPERANDO'" class="flex gap-2">
            <AppButton
              size="sm"
              :variant="g.libres > 0 ? 'primary' : 'secondary'"
              @click="asignar(i)"
            >
              Asignar hora
            </AppButton>
            <AppButton size="sm" variant="ghost" @click="descartar(i)">Quitar</AppButton>
          </div>
        </li>
      </ul>
    </div>

    <AsignarEsperaModal v-model="modalAbierto" :item="asignando" @saved="cargar" />
  </section>
</template>
