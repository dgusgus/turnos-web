import { http } from "@/api/http";
import type { ItemResponse, Reporte, ReporteParams } from "@/api/types";

export const reportesApi = {
  async resumen(params: ReporteParams) {
    const { data } = await http.get<ItemResponse<Reporte>>("/reportes/resumen", { params });
    return data.data;
  },

  // El CSV está protegido con login: un simple <a href> no manda el token. Se descarga con axios
  // (que sí lo manda) como "blob" y se dispara la descarga desde el navegador.
  async descargarTurnosCsv(params: ReporteParams) {
    const res = await http.get<Blob>("/reportes/turnos.csv", { params, responseType: "blob" });
    const nombre =
      /filename="([^"]+)"/.exec(String(res.headers["content-disposition"] ?? ""))?.[1] ??
      "turnos.csv";
    const url = URL.createObjectURL(res.data);
    const a = document.createElement("a");
    a.href = url;
    a.download = nombre;
    a.click();
    URL.revokeObjectURL(url);
  },
};
