import { http } from "@/api/http";
import type {
  CuposFicha,
  Ficha,
  FichaNuevaInput,
  ItemResponse,
  ResumenFichas,
  ServicioConFichas,
} from "@/api/types";

export const fichasApi = {
  // Servicios que entregan fichas (los elige el ADMIN en «Servicios y horarios»).
  async servicios() {
    const { data } = await http.get<{ data: ServicioConFichas[] }>("/fichas/servicios");
    return data.data;
  },

  // Próximas fechas con su cupo y cuál se sugiere.
  async cupos(servicioId: string) {
    const { data } = await http.get<ItemResponse<CuposFicha>>("/fichas/cupos", {
      params: { servicioId },
    });
    return data.data;
  },

  // Las fichas de un día (por defecto hoy) y el cupo que queda por servicio.
  async list(params: { fecha?: string; servicioId?: string }) {
    const { data } = await http.get<{
      data: Ficha[];
      meta: { fecha: string; resumen: ResumenFichas[] };
    }>("/fichas", { params });
    return data;
  },

  async crear(input: FichaNuevaInput) {
    const { data } = await http.post<ItemResponse<Ficha>>("/fichas", input);
    return data.data;
  },

  async cancelar(id: string) {
    const { data } = await http.post<ItemResponse<Ficha>>(`/fichas/${id}/cancelar`);
    return data.data;
  },
};
