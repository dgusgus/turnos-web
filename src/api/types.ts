// Tipos de la API (espejo de los DTOs de turnos-api).
// Si cambias un DTO allá, actualiza el tipo aquí. (Nivel 2: generarlos desde OpenAPI.)

// Solo el PERSONAL inicia sesión. El público (padres, tutores) no tiene cuenta.
export type Rol = "ADMIN" | "OPERADOR";

export interface Usuario {
  id: string;
  email: string;
  nombre: string;
  rol: Rol;
  activo: boolean;
  sedeId: string | null;
  creadoEn: string;
  actualizadoEn: string;
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ItemResponse<T> {
  data: T;
}

export interface ListResponse<T> {
  data: T[];
  meta: PageMeta;
}

export interface ListParams {
  page?: number;
  limit?: number;
  search?: string;
}

// ---------------------------------------------------------------------------
// Citas
// ---------------------------------------------------------------------------

export type EstadoCita =
  "PENDIENTE" | "CONFIRMADA" | "EN_COLA" | "ATENDIDA" | "RECHAZADA" | "CANCELADA" | "NO_ASISTIO";

export interface ServicioResumen {
  nombre: string;
  prefijo: string;
}

// ---- API pública (sin login) ----

export interface ServicioPublico {
  id: string;
  nombre: string;
  descripcion: string | null;
  prefijo: string;
  duracionMin: number;
  permiteCita: boolean;
  requiereAprobacion: boolean;
  sede: { id: string; nombre: string };
}

export interface Franja {
  hora: string; // "08:00" (hora local de la sede)
  inicio: string; // ISO UTC: se envía tal cual al reservar
  fin: string;
  libre: boolean;
}

export interface Disponibilidad {
  servicio: { id: string; nombre: string; duracionMin: number; requiereAprobacion: boolean };
  fecha: string; // "2030-01-08"
  cerrado: string | null; // motivo si ese día no hay atención
  franjas: Franja[];
}

// Lo que ve CUALQUIERA en la agenda: sin CI, teléfono ni datos del estudiante.
export interface CitaAgendaItem {
  codigo: string; // "R-K7M2Q"
  servicio: ServicioResumen;
  inicio: string;
  fin: string;
  estado: EstadoCita;
  nombre: string; // "J. Mamani"
}

export interface Agenda {
  fecha: string;
  sede: { id: string; nombre: string };
  activas: CitaAgendaItem[];
  rechazadas: CitaAgendaItem[];
}

// Quien conoce código + CI.
export interface CitaConsulta {
  codigo: string;
  servicio: ServicioResumen;
  inicio: string;
  fin: string;
  estado: EstadoCita;
  motivoRechazo: string | null;
}

// Quien tiene el enlace secreto.
export interface CitaSeguimiento extends CitaConsulta {
  servicioId: string;
  nombres: string;
  apellidos: string;
  estudianteNombre: string;
  estudianteCurso: string;
  motivo: string;
  puedeCancelar: boolean;
  puedeReprogramar: boolean;
  reprogramacionesRestantes: number;
}

export interface CrearCitaInput {
  servicioId: string;
  inicio: string;
  nombres: string;
  apellidos: string;
  documento: string;
  telefono: string;
  estudianteNombre: string;
  estudianteCurso?: string; // solo si el rubro lo pide (colegio: el curso)
  motivo: string;
}

export interface CitaCreada {
  token: string; // el enlace secreto: se entrega UNA sola vez
  cita: CitaSeguimiento;
}

// ---- Bandeja del personal ----

export interface CitaStaff {
  id: string;
  codigo: string;
  servicio: { id: string; nombre: string; prefijo: string };
  inicio: string;
  fin: string;
  estado: EstadoCita;
  nombres: string;
  apellidos: string;
  documento: string;
  telefono: string;
  estudianteNombre: string;
  estudianteCurso: string;
  motivo: string;
  motivoRechazo: string | null;
  decididaEn: string | null;
  creadoEn: string;
}

// ---------------------------------------------------------------------------
// Servicios, horarios y días no laborables (Paso 2, solo ADMIN)
// ---------------------------------------------------------------------------

/** Una ventana de atención: "de 08:00 a 12:00" un día de la semana (1 = lunes ... 7 = domingo). */
export interface Horario {
  id: string;
  diaSemana: number;
  desde: string; // "08:00"
  hasta: string;
}

export interface Servicio {
  id: string;
  nombre: string;
  descripcion: string | null;
  prefijo: string; // letra del turno: "A" → A-001
  duracionMin: number;
  permiteCita: boolean;
  requiereAprobacion: boolean;
  fichasPorDia: number | null; // null = no entrega fichas
  activo: boolean;
  horarios: Horario[];
  creadoEn: string;
  actualizadoEn: string;
}

/** Lo que se manda al crear o editar un servicio. */
export interface ServicioInput {
  nombre: string;
  descripcion: string | null;
  prefijo: string;
  duracionMin: number;
  permiteCita: boolean;
  requiereAprobacion: boolean;
  fichasPorDia: number | null;
  activo: boolean;
}

export type VentanaInput = Pick<Horario, "diaSemana" | "desde" | "hasta">;

/** Algunas operaciones guardan, pero avisan de un efecto (ej. "hay 3 citas vigentes afectadas"). */
export interface ConAdvertencias<T> {
  data: T;
  advertencias: string[];
}

export interface DiaNoLaborable {
  id: string;
  fecha: string; // "2030-11-02"
  motivo: string;
}

// ---------------------------------------------------------------------------
// Turnos y cola (Paso 4, personal)
// ---------------------------------------------------------------------------

export type EstadoTurno =
  "ESPERANDO" | "LLAMADO" | "ATENDIENDO" | "FINALIZADO" | "NO_SE_PRESENTO" | "CANCELADO";

export type PrioridadTurno = "PREFERENCIAL" | "CITA" | "NORMAL";

export interface Turno {
  id: string;
  codigo: string; // "A-007"
  estado: EstadoTurno;
  prioridad: PrioridadTurno;
  origen: "MOSTRADOR" | "WEB" | "CITA" | "FICHA";
  servicio: ServicioResumen & { id: string };
  ventanilla: { id: string; nombre: string } | null;
  nombre: string | null;
  estudiante: string | null;
  observacion: string | null;
  cita: { codigo: string; inicio: string } | null;
  ficha: { codigo: string } | null;
  creadoEn: string;
  llamadoEn: string | null;
  inicioAtencionEn: string | null;
  finAtencionEn: string | null;
}

export interface TurnoNuevoInput {
  servicioId: string;
  prioridad: "NORMAL" | "PREFERENCIAL";
  nombreVisitante: string | null;
  estudianteReferencia: string | null;
}

export interface Ventanilla {
  id: string;
  nombre: string;
  activa: boolean;
  servicios: (ServicioResumen & { id: string })[];
}

// ---------------------------------------------------------------------------
// Pantalla pública de turnos (Paso 5). Solo datos que ya son públicos en la sala.
// ---------------------------------------------------------------------------

export interface PantallaVentanilla {
  id: string;
  nombre: string;
  turno: {
    codigo: string;
    estado: "LLAMADO" | "ATENDIENDO";
    servicio: string;
    llamadoEn: string | null;
  } | null;
}

export interface PantallaDatos {
  sede: { id: string; nombre: string };
  ahora: string;
  ventanillas: PantallaVentanilla[];
  proximos: { codigo: string; servicio: string }[];
  esperando: number;
}

// ---------------------------------------------------------------------------
// Fichas: números con cupo limitado por día, sin hora (se entregan en persona)
// ---------------------------------------------------------------------------

export type EstadoFicha = "ACTIVA" | "EN_COLA" | "ATENDIDA" | "NO_ASISTIO" | "CANCELADA";

export interface Ficha {
  id: string;
  codigo: string; // "P-F012"
  estado: EstadoFicha;
  fecha: string; // "AAAA-MM-DD": el día para el que vale
  numero: number;
  nombre: string;
  documento: string | null;
  telefono: string | null;
  referencia: string | null;
  servicio: { id: string; nombre: string; prefijo: string };
  creadoEn: string;
}

export interface ServicioConFichas {
  id: string;
  nombre: string;
  prefijo: string;
  fichasPorDia: number;
}

export interface FechaCupo {
  fecha: string;
  cupo: number;
  usadas: number;
  libres: number;
}

export interface CuposFicha {
  servicio: ServicioConFichas;
  fechas: FechaCupo[];
  sugerida: string | null; // la primera fecha con cupo libre
}

export interface ResumenFichas {
  servicioId: string;
  nombre: string;
  prefijo: string;
  cupo: number;
  usadas: number;
  libres: number;
}

export interface FichaNuevaInput {
  servicioId: string;
  fecha?: string;
  nombre: string;
  documento?: string | null;
  telefono?: string | null;
  referencia?: string | null;
}

// ---------------------------------------------------------------------------
// Seguir mi turno desde el celular (público). Solo posición y estado: nunca datos de personas.
// ---------------------------------------------------------------------------

export interface TurnoSeguimiento {
  codigo: string; // "A-007"
  estado: EstadoTurno;
  servicio: string;
  ventanilla: string | null; // a dónde ir (solo si ya lo llamaron o lo atienden)
  delante: number | null; // personas esperando antes que tú (null si ya no esperas)
  esperaMin: number | null; // estimación aproximada en minutos
  enAtencion: { codigo: string; ventanilla: string | null }[]; // lo que se atiende ahora en este servicio
  llamadoEn: string | null;
}

// ---------------------------------------------------------------------------
// Reportes (solo ADMIN)
// ---------------------------------------------------------------------------

export interface ReporteTurnos {
  total: number;
  finalizados: number;
  noSePresento: number;
  cancelados: number;
  esperaPromedioMin: number | null;
  esperaP90Min: number | null;
  atencionPromedioMin: number | null;
}

export interface Reporte {
  rango: { desde: string; hasta: string };
  turnos: ReporteTurnos;
  citas: {
    total: number;
    atendidas: number;
    noAsistio: number;
    canceladas: number;
    rechazadas: number;
    tasaAusenciaPct: number | null;
  };
  fichas: { total: number; atendidas: number; noAsistio: number };
  porDia: { fecha: string; turnos: number; finalizados: number; noSePresento: number }[];
  porHora: { hora: number; turnos: number }[];
  porServicio: (ReporteTurnos & { servicioId: string; nombre: string })[];
  porVentanilla: {
    ventanillaId: string;
    nombre: string;
    atendidos: number;
    atencionPromedioMin: number | null;
  }[];
}

export interface ReporteParams {
  desde?: string;
  hasta?: string;
  servicioId?: string;
}

// ---------------------------------------------------------------------------
// Lista de espera
// ---------------------------------------------------------------------------

export type EstadoListaEspera = "ESPERANDO" | "ASIGNADA" | "CANCELADA" | "VENCIDA";

// Anotarse: los datos de una cita, pero con el DÍA que quería en vez de una hora.
export type UnirseListaEsperaInput = Omit<CrearCitaInput, "inicio"> & { fecha: string };

export interface ListaEsperaUnida {
  posicion: number; // 1 = el primero en recibir una hora que se libere
  fecha: string;
  servicio: { nombre: string };
}

// Vista del PERSONAL (incluye CI y teléfono para poder llamar a la persona).
export interface ListaEsperaItem {
  id: string;
  estado: EstadoListaEspera;
  fecha: string;
  servicio: { id: string; nombre: string };
  nombres: string;
  apellidos: string;
  documento: string;
  telefono: string;
  estudianteNombre: string;
  estudianteCurso: string;
  motivo: string;
  creadoEn: string;
  horariosLibres: number; // horas libres ese día: si es > 0, ya se le puede ofrecer una
}
