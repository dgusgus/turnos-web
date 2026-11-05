<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { parseApiError } from "@/api/errors";
import type { Servicio, Ventanilla } from "@/api/types";
import AppButton from "@/components/ui/AppButton.vue";
import AppInput from "@/components/ui/AppInput.vue";
import AppModal from "@/components/ui/AppModal.vue";
import AppToggle from "@/components/ui/AppToggle.vue";
import { useToastStore } from "@/stores/toast";
import { ventanillasApi } from "./ventanillas.api";

// Un solo formulario para CREAR y EDITAR (si llega `ventanilla` es edición).
const props = defineProps<{ ventanilla: Ventanilla | null; servicios: Servicio[] }>();
const emit = defineEmits<{ saved: [] }>();
const open = defineModel<boolean>({ required: true });

const toast = useToastStore();
const editando = computed(() => props.ventanilla !== null);

const form = reactive({ nombre: "", activa: true, servicioIds: [] as string[] });
const errors = ref<Record<string, string>>({});
const saving = ref(false);

watch(open, (isOpen) => {
  if (!isOpen) return;
  errors.value = {};
  const v = props.ventanilla;
  Object.assign(form, {
    nombre: v?.nombre ?? "",
    activa: v?.activa ?? true,
    servicioIds: v ? v.servicios.map((s) => s.id) : [],
  });
});

async function submit() {
  const found: Record<string, string> = {};
  if (form.nombre.trim().length < 2) found.nombre = "Mínimo 2 caracteres";
  if (form.servicioIds.length === 0) found.servicioIds = "Elige al menos un servicio";
  errors.value = found;
  if (Object.keys(found).length > 0) return;

  const input = {
    nombre: form.nombre.trim(),
    activa: form.activa,
    servicioIds: [...form.servicioIds],
  };

  saving.value = true;
  try {
    if (props.ventanilla) {
      await ventanillasApi.update(props.ventanilla.id, input);
      toast.success("Ventanilla actualizada");
    } else {
      await ventanillasApi.create(input);
      toast.success("Ventanilla creada");
    }
    open.value = false;
    emit("saved");
  } catch (e) {
    const info = parseApiError(e);
    errors.value = info.fieldErrors;
    toast.error(info.message);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <AppModal v-model="open" :title="editando ? 'Editar ventanilla' : 'Nueva ventanilla'">
    <form class="space-y-4" novalidate @submit.prevent="submit">
      <AppInput
        v-model="form.nombre"
        label="Nombre"
        maxlength="60"
        placeholder="Ventanilla 1"
        :error="errors.nombre"
      />

      <fieldset class="space-y-2">
        <legend class="text-sm font-medium">Servicios que atiende</legend>
        <p class="text-xs text-base-content/70">
          El operador de esta ventanilla solo podrá llamar turnos de estos servicios.
        </p>
        <label
          v-for="s in servicios"
          :key="s.id"
          class="flex cursor-pointer items-center gap-3 rounded-box bg-base-200 px-3 py-2"
        >
          <input
            v-model="form.servicioIds"
            type="checkbox"
            class="checkbox checkbox-primary checkbox-sm"
            :value="s.id"
          />
          <span class="text-sm">{{ s.nombre }}</span>
          <span class="badge badge-soft badge-sm ml-auto">{{ s.prefijo }}</span>
        </label>
        <p v-if="servicios.length === 0" class="text-sm text-base-content/70">
          Primero crea servicios en «Servicios y horarios».
        </p>
        <p v-if="errors.servicioIds" class="text-sm text-error" role="alert">
          {{ errors.servicioIds }}
        </p>
      </fieldset>

      <div v-if="editando" class="rounded-box bg-base-200 p-4">
        <AppToggle
          v-model="form.activa"
          label="Ventanilla activa"
          hint="Si la desactivas deja de aparecer para el operador y en la pantalla pública."
        />
      </div>

      <div class="flex justify-end gap-2 pt-2">
        <AppButton variant="secondary" @click="open = false">Cancelar</AppButton>
        <AppButton type="submit" :loading="saving">{{ editando ? "Guardar" : "Crear" }}</AppButton>
      </div>
    </form>
  </AppModal>
</template>
