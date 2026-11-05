import { http } from "@/api/http";
import type { ItemResponse, Ventanilla } from "@/api/types";

export interface VentanillaInput {
  nombre: string;
  activa: boolean;
  servicioIds: string[];
}

export const ventanillasApi = {
  // Para el ADMIN: incluye las desactivadas (para poder reactivarlas).
  async listAdmin() {
    const { data } = await http.get<{ data: Ventanilla[] }>("/ventanillas", {
      params: { incluirInactivas: true },
    });
    return data.data;
  },

  async create(input: VentanillaInput) {
    const { data } = await http.post<ItemResponse<Ventanilla>>("/ventanillas", input);
    return data.data;
  },

  async update(id: string, input: Partial<VentanillaInput>) {
    const { data } = await http.patch<ItemResponse<Ventanilla>>(`/ventanillas/${id}`, input);
    return data.data;
  },

  async remove(id: string) {
    await http.delete(`/ventanillas/${id}`);
  },
};
