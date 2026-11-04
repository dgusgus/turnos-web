import { http } from "@/api/http";
import type { ItemResponse, Turno, TurnoNuevoInput, Ventanilla } from "@/api/types";

type Accion = "iniciar" | "finalizar" | "no-se-presento" | "cancelar";

export const turnosApi = {
  // La cola de hoy, ya ordenada como se atenderá.
  async list(vista: "activos" | "todos" = "activos") {
    const { data } = await http.get<{ data: Turno[] }>("/turnos", { params: { vista } });
    return data.data;
  },

  async crear(input: TurnoNuevoInput) {
    const { data } = await http.post<ItemResponse<Turno>>("/turnos", input);
    return data.data;
  },

  // Convierte una cita confirmada en turno (la persona llegó).
  async checkin(codigo: string) {
    const { data } = await http.post<ItemResponse<Turno>>("/turnos/checkin", { codigo });
    return data.data;
  },

  async llamarSiguiente(ventanillaId: string) {
    const { data } = await http.post<ItemResponse<Turno>>("/turnos/llamar-siguiente", {
      ventanillaId,
    });
    return data.data;
  },

  async accion(id: string, accion: Accion) {
    const { data } = await http.post<ItemResponse<Turno>>(`/turnos/${id}/${accion}`);
    return data.data;
  },

  // «Volver a llamar»: renueva el llamado y la pantalla pública vuelve a sonar.
  async rellamar(id: string) {
    const { data } = await http.post<ItemResponse<Turno>>(`/turnos/${id}/rellamar`);
    return data.data;
  },

  async ventanillas() {
    const { data } = await http.get<{ data: Ventanilla[] }>("/ventanillas");
    return data.data;
  },
};
