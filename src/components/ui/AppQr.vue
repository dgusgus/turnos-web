<script setup lang="ts">
import QRCode from "qrcode";
import { ref, watch } from "vue";

// Código QR de un texto (normalmente una dirección). Se genera en el navegador, sin servicios
// externos. Fondo blanco fijo: un QR sobre fondo oscuro no lo leen bien todos los celulares.
const props = defineProps<{ texto: string; tamano?: number }>();

const src = ref("");

watch(
  () => props.texto,
  async (texto) => {
    try {
      // Se genera al doble de tamaño para que se vea nítido en pantallas de alta densidad.
      src.value = await QRCode.toDataURL(texto, { margin: 1, width: (props.tamano ?? 160) * 2 });
    } catch {
      src.value = "";
    }
  },
  { immediate: true },
);
</script>

<template>
  <img
    v-if="src"
    :src="src"
    :width="tamano ?? 160"
    :height="tamano ?? 160"
    alt="Código QR"
    class="rounded bg-white p-1"
  />
</template>
