// Sonido y voz de la pantalla pública, con las APIs del propio navegador (sin librerías).
//
// IMPORTANTE: los navegadores BLOQUEAN el audio hasta que la persona toca la página una vez
// (para que ninguna web te suene sola). Por eso la pantalla muestra un botón "Activar sonido":
// ese toque desbloquea el audio y desde entonces suena en cada llamado.

let ctx: AudioContext | null = null;

/** Llamar dentro de un clic: crea/reanuda el audio. */
export function activarAudio() {
  ctx ??= new AudioContext();
  void ctx.resume();
}

/** "Ding-dong" corto generado con osciladores (no hace falta un archivo de audio). */
export function campanilla() {
  if (!ctx) return;
  const nota = (frecuencia: number, inicio: number) => {
    const osc = ctx!.createOscillator();
    const volumen = ctx!.createGain();
    osc.frequency.value = frecuencia;
    osc.connect(volumen).connect(ctx!.destination);
    const t0 = ctx!.currentTime + inicio;
    volumen.gain.setValueAtTime(0.0001, t0);
    volumen.gain.exponentialRampToValueAtTime(0.35, t0 + 0.03);
    volumen.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.9);
    osc.start(t0);
    osc.stop(t0 + 0.95);
  };
  nota(880, 0);
  nota(660, 0.35);
}

/** "A-007" → "A, cero cero siete" para que la voz lo lea claro; luego "ventanilla X". */
export function anunciar(codigo: string, ventanilla: string) {
  if (!("speechSynthesis" in window)) return;
  const [letra = "", numero = ""] = codigo.split("-");
  const digitos = numero.split("").join(" ");
  const frase = `Turno ${letra} ${digitos}. ${ventanilla}.`;
  const voz = new SpeechSynthesisUtterance(frase);
  voz.lang = "es-ES";
  voz.rate = 0.9;
  window.speechSynthesis.cancel(); // si hay un anuncio a medias, se corta y habla el nuevo
  window.speechSynthesis.speak(voz);
}
