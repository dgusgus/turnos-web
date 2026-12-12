import { http } from "@/api/http";
import type { CitaCreada, EstadoListaEspera, ItemResponse, ListaEsperaItem } from "@/api/types";

// Lista de espera vista por el PERSONAL (requiere sesión de ADMIN u OPERADOR).
export const listaEsperaApi = {
  async list(params: { estado?: EstadoListaEspera }) {
    const { data } = await http.get<ItemResponse<ListaEsperaItem[]>>("/lista-espera", { params });
    return data.data;
  },

  // Le asigna una hora: crea la cita confirmada. Devuelve el código y el enlace para entregarlos.
  async asignar(id: string, inicio: string) {
    const { data } = await http.post<ItemResponse<CitaCreada>>(`/lista-espera/${id}/asignar`, {
      inicio,
    });
    return data.data;
  },

  async descartar(id: string) {
    await http.post(`/lista-espera/${id}/descartar`);
  },
};
