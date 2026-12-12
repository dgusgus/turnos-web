<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { parseApiError } from "@/api/errors";
import type { CitaCreada, Franja, ListaEsperaItem } from "@/api/types";
import AppButton from "@/components/ui/AppButton.vue";
import AppModal from "@/components/ui/AppModal.vue";
import SelectorHorario from "@/components/SelectorHorario.vue";
import { formatDateTime, formatDay } from "@/lib/format";
import { useToastStore } from "@/stores/toast";
import { listaEsperaApi } from "./lista-espera.api";

// Darle una hora libre a quien estaba esperando. Al confirmar se crea su cita (confirmada) y se
// muestra el código para que el operador se lo diga por teléfono.
const props = defineProps<{ item: ListaEsperaItem | null }>();
const emit = defineEmits<{ saved: [] }>();
const open = defineModel<boolean>({ required: true });

const router = useRouter();
const toast = useToastStore();
const franja = ref<Franja | null>(null);
const error = ref("");
const saving = ref(false);
const resultado = ref<CitaCreada | null>(null);

watch(open, (abierto) => {
  if (!abierto) return;
  franja.value = null;
  error.value = "";
  resultado.value = null;
});

const enlace = computed(() => {
  if (!resultado.value) return "";
  const { href } = router.resolve({ name: "cita", params: { token: resultado.value.token } });
  return `${window.location.origin}${href}`;
});

async function asignar() {
  if (!props.item || !franja.value) return;
  saving.value = true;
  error.value = "";
  try {
    resultado.value = await listaEsperaApi.asignar(props.item.id, franja.value.inicio);
    toast.success("Cita creada");
    emit("saved"); // la lista se actualiza detrás del modal
  } catch (e) {
    error.value = parseApiError(e).message; // ej. "Ese horario ya fue reservado"; sigue en la lista
  } finally {
    saving.value = false;
  }
}

async function copiar() {
  try {
    await navigator.clipboard.writeText(enlace.value);
    toast.success("Enlace copiado");
  } catch {
    toast.info("Selecciona el enlace y cópialo manualmente");
  }
}
</script>

<template>
  <AppModal v-model="open" title="Asignar hora" wide>
    <div v-if="item" class="space-y-4">
      <!-- Hecho: la cita ya existe -->
      <template v-if="resultado">
        <div class="alert alert-success alert-soft text-sm">
          <div>
            <p class="font-medium">Cita confirmada para {{ item.nombres }} {{ item.apellidos }}</p>
            <p>
              {{ resultado.cita.servicio.nombre }} · {{ formatDateTime(resultado.cita.inicio) }}
            </p>
          </div>
        </div>
        <p class="text-sm text-base-content/80">
          Avísale por teléfono (<a class="link" :href="`tel:${item.telefono}`">{{
            item.telefono
          }}</a
          >) y dile su código:
        </p>
        <p class="font-mono text-3xl font-semibold tracking-wider text-primary">
          {{ resultado.cita.codigo }}
        </p>
        <div class="flex flex-col gap-2 sm:flex-row">
          <input
            :value="enlace"
            readonly
            aria-label="Enlace de la cita"
            class="input w-full"
            @focus="($event.target as HTMLInputElement).select()"
          />
          <AppButton variant="secondary" @click="copiar">Copiar enlace</AppButton>
        </div>
        <div class="flex justify-end pt-2">
          <AppButton @click="open = false">Listo</AppButton>
        </div>
      </template>

      <!-- Elegir la hora -->
      <template v-else>
        <p class="text-sm text-base-content/80">
          <strong>{{ item.nombres }} {{ item.apellidos }}</strong> · {{ item.servicio.nombre }}.
          Quería el <strong>{{ formatDay(item.fecha) }}</strong
          >, pero puedes ofrecerle otro día si ese sigue completo.
        </p>
        <SelectorHorario
          v-model="franja"
          :servicio-id="item.servicio.id"
          :fecha-inicial="item.fecha"
        />
        <p v-if="error" role="alert" class="alert alert-error alert-soft text-sm">{{ error }}</p>
        <div class="flex justify-end gap-2 pt-2">
          <AppButton variant="secondary" @click="open = false">Cancelar</AppButton>
          <AppButton :disabled="!franja" :loading="saving" @click="asignar">
            Crear la cita{{ franja ? ` a las ${franja.hora}` : "" }}
          </AppButton>
        </div>
      </template>
    </div>
  </AppModal>
</template>
