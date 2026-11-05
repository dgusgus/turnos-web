<script setup lang="ts">
import { onMounted, ref } from "vue";
import { parseApiError } from "@/api/errors";
import type { Servicio, Ventanilla } from "@/api/types";
import AppButton from "@/components/ui/AppButton.vue";
import { useToastStore } from "@/stores/toast";
import { serviciosApi } from "../servicios/servicios.api";
import VentanillaFormModal from "./VentanillaFormModal.vue";
import { ventanillasApi } from "./ventanillas.api";

// ADMIN: cuántas ventanillas hay y qué servicios atiende cada una.
const toast = useToastStore();

const items = ref<Ventanilla[]>([]);
const servicios = ref<Servicio[]>([]); // solo los activos: son los que se pueden asignar
const loading = ref(false);

const modalAbierto = ref(false);
const editando = ref<Ventanilla | null>(null);

async function load() {
  loading.value = true;
  try {
    items.value = await ventanillasApi.listAdmin();
  } catch (e) {
    toast.error(parseApiError(e).message);
  } finally {
    loading.value = false;
  }
}

function abrir(v: Ventanilla | null) {
  editando.value = v;
  modalAbierto.value = true;
}

async function alternarActiva(v: Ventanilla) {
  try {
    await ventanillasApi.update(v.id, { activa: !v.activa });
    toast.success(v.activa ? "Ventanilla desactivada" : "Ventanilla activada");
    await load();
  } catch (e) {
    toast.error(parseApiError(e).message); // ej. "tiene un turno en curso"
  }
}

async function eliminar(v: Ventanilla) {
  if (!window.confirm(`¿Eliminar «${v.nombre}»? Solo es posible si nunca atendió turnos.`)) return;
  try {
    await ventanillasApi.remove(v.id);
    toast.success("Ventanilla eliminada");
    await load();
  } catch (e) {
    toast.error(parseApiError(e).message); // ej. "ya atendió turnos: desactívala"
  }
}

onMounted(async () => {
  await load();
  try {
    servicios.value = (await serviciosApi.list({ limit: 100 })).data.filter((s) => s.activo);
  } catch (e) {
    toast.error(parseApiError(e).message);
  }
});
</script>

<template>
  <section class="space-y-4">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">Ventanillas</h1>
        <p class="mt-1 text-sm text-base-content/70">
          Los puestos de atención y los servicios que cada uno atiende.
        </p>
      </div>
      <AppButton @click="abrir(null)">Nueva ventanilla</AppButton>
    </div>

    <div class="tarjeta overflow-x-auto">
      <table class="table">
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Servicios</th>
            <th>Estado</th>
            <th class="text-right">Acciones</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="loading && items.length === 0">
            <td colspan="4" class="py-8 text-center text-base-content/70">Cargando...</td>
          </tr>
          <tr v-else-if="items.length === 0">
            <td colspan="4" class="py-8 text-center text-base-content/70">
              No hay ventanillas. Crea la primera con «Nueva ventanilla».
            </td>
          </tr>
          <tr v-for="v in items" :key="v.id" :class="!v.activa && 'opacity-60'">
            <td class="font-medium">{{ v.nombre }}</td>
            <td>
              <div class="flex flex-wrap gap-1">
                <span v-for="s in v.servicios" :key="s.id" class="badge badge-soft">
                  {{ s.prefijo }} · {{ s.nombre }}
                </span>
              </div>
            </td>
            <td>
              <span class="badge badge-soft" :class="v.activa ? 'badge-success' : 'badge-neutral'">
                {{ v.activa ? "Activa" : "Inactiva" }}
              </span>
            </td>
            <td>
              <div class="flex flex-wrap justify-end gap-2">
                <AppButton size="sm" variant="secondary" @click="abrir(v)">Editar</AppButton>
                <AppButton size="sm" variant="secondary" @click="alternarActiva(v)">
                  {{ v.activa ? "Desactivar" : "Activar" }}
                </AppButton>
                <AppButton size="sm" variant="danger-soft" @click="eliminar(v)">Eliminar</AppButton>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <VentanillaFormModal
      v-model="modalAbierto"
      :ventanilla="editando"
      :servicios="servicios"
      @saved="load"
    />
  </section>
</template>
