import { http } from "@/api/http";
import { cabeceraCaptcha } from "@/lib/captcha";
import type {
  Agenda,
  CitaCreada,
  CitaConsulta,
  CitaSeguimiento,
  CrearCitaInput,
  Disponibilidad,
  ItemResponse,
  ListaEsperaUnida,
  PantallaDatos,
  TurnoSeguimiento,
  ServicioPublico,
  UnirseListaEsperaInput,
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

  // `captchaToken`: solo lo exige la API si tiene captcha activado (cabecera X-Captcha-Token).
  async crearCita(input: CrearCitaInput, captchaToken?: string) {
    const { data } = await http.post<ItemResponse<CitaCreada>>("/public/citas", input, {
      headers: cabeceraCaptcha(captchaToken),
    });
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

  // Cambiar el horario con el enlace secreto. Conserva el mismo código y enlace.
  async reprogramar(token: string, inicio: string) {
    const { data } = await http.post<ItemResponse<CitaSeguimiento>>(
      `/public/citas/${token}/reprogramar`,
      { inicio },
    );
    return data.data;
  },

  // Anotarse en la lista de espera de un día completo.
  async unirseListaEspera(input: UnirseListaEsperaInput, captchaToken?: string) {
    const { data } = await http.post<ItemResponse<ListaEsperaUnida>>(
      "/public/lista-espera",
      input,
      { headers: cabeceraCaptcha(captchaToken) },
    );
    return data.data;
  },
};
