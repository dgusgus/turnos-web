import { http } from "@/api/http";
import type {
  Agenda,
  CitaCreada,
  CitaConsulta,
  CitaSeguimiento,
  CrearCitaInput,
  Disponibilidad,
  ItemResponse,
  PantallaDatos,
  TurnoSeguimiento,
  ServicioPublico,
} from "@/api/types";

// API PÚBLICA: no necesita sesión. Es lo que usa la gente que viene a pedir una cita.
export const publicApi = {
  async pantalla() {
    const { data } = await http.get<ItemResponse<PantallaDatos>>("/public/pantalla");
    return data.data;
  },

  // Seguimiento de un turno de HOY por su código ("A-007").
  async seguimientoTurno(codigo: string) {
    const { data } = await http.get<ItemResponse<TurnoSeguimiento>>(
      `/public/turnos/${encodeURIComponent(codigo)}`,
    );
    return data.data;
  },

  // Dirección del canal SSE (lo abre `new EventSource(...)`, que NO pasa por axios).
  urlEventosPantalla() {
    return `${http.defaults.baseURL}/public/pantalla/eventos`;
  },

  async servicios() {
    const { data } = await http.get<ItemResponse<ServicioPublico[]>>("/public/servicios");
    return data.data;
  },

  async disponibilidad(servicioId: string, fecha: string) {
    const { data } = await http.get<ItemResponse<Disponibilidad>>("/public/disponibilidad", {
      params: { servicioId, fecha },
    });
    return data.data;
  },

  async agenda(params: { fecha?: string; servicioId?: string }) {
    const { data } = await http.get<ItemResponse<Agenda>>("/public/agenda", { params });
    return data.data;
  },

  async crearCita(input: CrearCitaInput) {
    const { data } = await http.post<ItemResponse<CitaCreada>>("/public/citas", input);
    return data.data;
  },

  async consultar(codigo: string, documento: string) {
    const { data } = await http.post<ItemResponse<CitaConsulta>>("/public/citas/consulta", {
      codigo,
      documento,
    });
    return data.data;
  },

  async citaPorToken(token: string) {
    const { data } = await http.get<ItemResponse<CitaSeguimiento>>(`/public/citas/${token}`);
    return data.data;
  },

  async cancelar(token: string) {
    const { data } = await http.post<ItemResponse<CitaSeguimiento>>(
      `/public/citas/${token}/cancelar`,
    );
    return data.data;
  },
};
