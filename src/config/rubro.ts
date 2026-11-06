// CONFIGURACIÓN POR RUBRO: el vocabulario que cambia entre un colegio, una clínica o una oficina.
// El código NUNCA escribe "estudiante" o "colegio" directo: lo pide aquí. Para adaptar el sistema
// a otra institución se elige el perfil con VITE_RUBRO (en el .env o como argumento del build)
// y, si hace falta, se agrega un perfil nuevo en este archivo.

export interface Rubro {
  id: string;
  /** Cómo se nombra a la institución en las frases: "el colegio" / "la clínica". */
  el: string;
  /** Lo mismo con "de": "del colegio" / "de la clínica" (el español contrae "de el" → "del"). */
  del: string;
  /**
   * La persona ATENDIDA, cuando es distinta de quien pide la cita (el hijo, el paciente...).
   * `null` = quien solicita es quien se atiende: no se pregunta nada más.
   */
  persona: {
    titulo: string; // "Estudiante"
    campoNombre: string; // etiqueta del campo: "Nombre del estudiante"
    errorNombre: string;
    /** Un dato extra de esa persona (el curso). `null` = no se pide. */
    detalle: { etiqueta: string; placeholder: string; error: string } | null;
  } | null;
}

const PERFILES: Record<string, Rubro> = {
  colegio: {
    id: "colegio",
    el: "el colegio",
    del: "del colegio",
    persona: {
      titulo: "Estudiante",
      campoNombre: "Nombre del estudiante",
      errorNombre: "Escribe el nombre del estudiante",
      detalle: {
        etiqueta: "Curso del estudiante",
        placeholder: "3ro B",
        error: "Escribe el curso",
      },
    },
  },
  clinica: {
    id: "clinica",
    el: "la clínica",
    del: "de la clínica",
    persona: {
      titulo: "Paciente",
      campoNombre: "Nombre del paciente",
      errorNombre: "Escribe el nombre del paciente",
      detalle: null,
    },
  },
  oficina: {
    id: "oficina",
    el: "la oficina",
    del: "de la oficina",
    persona: null,
  },
};

export const RUBRO: Rubro = PERFILES[import.meta.env.VITE_RUBRO ?? "colegio"] ?? PERFILES.colegio!;

/** "el colegio" → "El colegio" (para empezar una frase). */
export const capitalizar = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
