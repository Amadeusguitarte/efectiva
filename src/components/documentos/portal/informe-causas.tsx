"use client";

import {
  ArrowLeft,
  CircleAlert,
  FilePenLine,
  FileText,
  FolderUp,
  Loader2,
  Pencil,
  RefreshCw,
  Sparkles,
  ThumbsUp,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";
import { toast } from "sonner";

import {
  aprobarInforme,
  consultarRedaccion,
  solicitarRedaccion,
} from "@/app/portal/documentos/acciones";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { RedaccionInforme } from "@/lib/datos/documentos";
import { bloquesInforme } from "@/lib/documentos/informe-texto";
import { PLANTILLAS } from "@/lib/documentos/plantillas";
import type { RecursosVisibles } from "@/lib/documentos/recursos";
import { cn } from "cn";

import { BotonDescargarFormato, BotonVerEjemplo } from "./botones-ayuda";

type Opcion = "plantilla" | "propio" | "ia";

const CADA_MS = 2500;
const TARDA_MS = 60_000;

/** Las tres formas de presentar el informe de causas (Word, sección 6). */
export function InformeCausas({
  documentoId,
  recursos,
  redaccion,
  iaDisponible,
  cargador,
}: {
  documentoId: string;
  recursos: RecursosVisibles;
  redaccion: RedaccionInforme | null;
  iaDisponible: boolean;
  /** El cargador de archivos del documento (lo arma la tarjeta). */
  cargador: React.ReactNode;
}) {
  const enCurso = redaccion !== null && redaccion.estado !== "aprobada";
  const [opcion, setOpcion] = useState<Opcion | null>(enCurso ? "ia" : null);
  const ofrecerIa = iaDisponible || enCurso;

  const opciones: { valor: Opcion; titulo: string; texto: string; icono: React.ElementType }[] = [
    {
      valor: "plantilla",
      titulo: "Usar la plantilla Word",
      texto: "Descárgala, llénala y súbela.",
      icono: FileText,
    },
    {
      valor: "propio",
      titulo: "Subir mi propio documento",
      texto: "Si ya lo tienes escrito.",
      icono: FolderUp,
    },
    ...(ofrecerIa
      ? [
          {
            valor: "ia" as const,
            titulo: "Te ayudamos a redactarlo",
            texto: "Escríbelo con tus palabras y lo ordenamos por ti.",
            icono: Sparkles,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      <p className="text-lg font-semibold text-foreground">¿Cómo quieres hacerlo?</p>
      <div className={cn("grid gap-3", ofrecerIa ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
        {opciones.map(({ valor, titulo, texto, icono: Icono }) => (
          <button
            key={valor}
            type="button"
            aria-pressed={opcion === valor}
            onClick={() => setOpcion(valor)}
            className={cn(
              "flex flex-col items-start gap-1 rounded-xl border-2 bg-card p-4 text-left transition-colors outline-none",
              "hover:border-primary/60 focus-visible:ring-[3px] focus-visible:ring-ring/50",
              opcion === valor && "border-primary bg-info-soft",
            )}
          >
            <Icono className="size-7 text-primary" aria-hidden />
            <span className="text-lg font-semibold text-foreground">{titulo}</span>
            <span className="text-base text-muted-foreground">{texto}</span>
          </button>
        ))}
      </div>

      {opcion === "plantilla" ? (
        <div className="space-y-3 rounded-xl border bg-surface-soft p-4">
          <ol className="list-decimal space-y-1 pl-6 text-base">
            <li>Descarga la plantilla.</li>
            <li>Llénala en el computador o imprímela y llénala a mano.</li>
            <li>Fírmala y súbela aquí (sirve una foto o un PDF).</li>
          </ol>
          <div className="grid gap-2 sm:grid-cols-2">
            {recursos.formatoUrl ? (
              <BotonDescargarFormato url={recursos.formatoUrl} texto="Descargar plantilla Word" />
            ) : null}
            <BotonVerEjemplo tipo="informe_causas" recursos={recursos} />
          </div>
          {cargador}
        </div>
      ) : null}

      {opcion === "propio" ? (
        <div className="space-y-3 rounded-xl border bg-surface-soft p-4">
          <p className="text-base">
            Sube tu informe ya escrito. Recuerda que debe explicar qué pasó, cuándo empezó y cómo
            afectó tus pagos.
          </p>
          {cargador}
        </div>
      ) : null}

      {opcion === "ia" ? <RedaccionConAyuda documentoId={documentoId} inicial={redaccion} /> : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Redacción con ayuda: relato → borrador → revisar → confirmar y generar.
// ---------------------------------------------------------------------------

type Fase = "escribir" | "esperando" | "revisar" | "confirmar";

function faseInicial(redaccion: RedaccionInforme | null): Fase {
  if (!redaccion) return "escribir";
  if (redaccion.estado === "pendiente" || redaccion.estado === "procesando") return "esperando";
  if (redaccion.estado === "lista") return "revisar";
  return "escribir";
}

function TextoInforme({ texto }: { texto: string }) {
  return (
    <div className="space-y-3 rounded-xl border bg-card p-4 text-base leading-relaxed sm:p-5 sm:text-lg">
      {bloquesInforme(texto).map((bloque, indice) => (
        <p key={indice} className={cn(bloque.titulo && "font-semibold")}>
          {bloque.lineas.map((linea, numero) => (
            <span key={numero} className="block">
              {linea.map((segmento, parte) =>
                segmento.negrita ? (
                  <strong key={parte}>{segmento.texto}</strong>
                ) : (
                  <span key={parte}>{segmento.texto}</span>
                ),
              )}
            </span>
          ))}
        </p>
      ))}
    </div>
  );
}

function RedaccionConAyuda({
  documentoId,
  inicial,
}: {
  documentoId: string;
  inicial: RedaccionInforme | null;
}) {
  const router = useRouter();
  const id = useId();
  const [fase, setFase] = useState<Fase>(faseInicial(inicial));
  const [relato, setRelato] = useState(inicial?.relato ?? "");
  const [redaccionId, setRedaccionId] = useState(inicial?.id ?? null);
  const [texto, setTexto] = useState(inicial?.estado === "lista" ? (inicial.texto ?? "") : "");
  const [error, setError] = useState<string | null>(
    inicial?.estado === "fallida" ? (inicial.error ?? "No pudimos redactar tu informe.") : null,
  );
  const [editando, setEditando] = useState(false);
  const [confirmo, setConfirmo] = useState(false);
  const [tarda, setTarda] = useState(false);
  const [pendiente, iniciar] = useTransition();

  // Mientras el worker redacta, se consulta el estado cada pocos segundos.
  useEffect(() => {
    if (fase !== "esperando" || !redaccionId) return;
    let activo = true;
    const inicio = Date.now();
    const intervalo = window.setInterval(async () => {
      if (Date.now() - inicio > TARDA_MS) setTarda(true);
      const estado = await consultarRedaccion(redaccionId).catch(() => null);
      if (!activo || !estado) return;
      if (estado.estado === "lista") {
        setTexto(estado.texto ?? "");
        setFase("revisar");
      } else if (estado.estado === "fallida") {
        setError(estado.error ?? "No pudimos redactar tu informe. Inténtalo de nuevo.");
        setFase("escribir");
      }
    }, CADA_MS);
    return () => {
      activo = false;
      window.clearInterval(intervalo);
    };
  }, [fase, redaccionId]);

  function redactar() {
    setError(null);
    iniciar(async () => {
      const resultado = await solicitarRedaccion(documentoId, relato);
      if (!resultado.ok) {
        setError(resultado.mensaje);
        return;
      }
      setRedaccionId(resultado.redaccionId);
      setTarda(false);
      setEditando(false);
      setConfirmo(false);
      setFase("esperando");
    });
  }

  function confirmarYGenerar() {
    if (!redaccionId) return;
    iniciar(async () => {
      const resultado = await aprobarInforme({ redaccionId, texto, confirmo });
      if (resultado.ok) {
        toast.success(resultado.mensaje);
        router.refresh();
      } else {
        toast.error(resultado.mensaje);
      }
    });
  }

  if (fase === "escribir") {
    const preguntas = PLANTILLAS.informe_causas.secciones ?? [];
    return (
      <div className="space-y-4 rounded-xl border bg-surface-soft p-4">
        <div className="space-y-2">
          <Label htmlFor={`${id}-relato`} className="text-lg font-semibold">
            Cuéntanos con tus palabras qué pasó
          </Label>
          <p className="text-base text-muted-foreground">Estas preguntas te pueden ayudar:</p>
          <ul className="list-disc space-y-1 pl-6 text-base text-muted-foreground">
            {preguntas.map((seccion) => (
              <li key={seccion.titulo}>{seccion.ayuda}</li>
            ))}
          </ul>
        </div>
        <Textarea
          id={`${id}-relato`}
          className="min-h-56 bg-card text-lg leading-relaxed"
          value={relato}
          maxLength={8000}
          disabled={pendiente}
          onChange={(evento) => setRelato(evento.target.value)}
          placeholder="Por ejemplo: En marzo de 2024 perdí mi empleo y…"
        />
        <p className="text-sm text-muted-foreground">
          Solo mejoramos la redacción, corregimos la ortografía y ordenamos los hechos. No agregamos
          ni cambiamos fechas, valores, deudas ni personas.
        </p>
        {error ? (
          <p className="flex items-start gap-2 rounded-lg bg-danger-soft p-3 text-base text-destructive">
            <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
            {error}
          </p>
        ) : null}
        <Button
          type="button"
          size="lg"
          className="h-14 w-full text-lg sm:w-auto"
          disabled={pendiente || relato.trim().length < 30}
          onClick={redactar}
        >
          {pendiente ? (
            <Loader2 className="size-5 animate-spin" />
          ) : (
            <Sparkles className="size-5" />
          )}
          Redactar mi informe
        </Button>
        {relato.trim().length < 30 ? (
          <p className="text-sm text-muted-foreground">Escribe al menos unas tres líneas.</p>
        ) : null}
      </div>
    );
  }

  if (fase === "esperando") {
    return (
      <div
        className="flex flex-col items-center gap-3 rounded-xl border bg-surface-soft p-6 text-center"
        role="status"
      >
        <Loader2 className="size-10 animate-spin text-primary" aria-hidden />
        <p className="text-lg font-semibold">Estamos redactando tu informe…</p>
        <p className="text-base text-muted-foreground">
          {tarda
            ? "Está tardando más de lo normal. Puedes esperar aquí o volver más tarde: tu relato quedó guardado."
            : "Esto puede tardar unos segundos. No cierres esta página."}
        </p>
      </div>
    );
  }

  if (fase === "revisar") {
    return (
      <div className="space-y-4 rounded-xl border bg-surface-soft p-4">
        <div className="space-y-1">
          <p className="text-lg font-semibold">Revisa tu informe</p>
          <p className="text-base text-muted-foreground">
            Léelo con calma. Si algo no es correcto, edítalo o vuelve a generarlo.
          </p>
        </div>
        {editando ? (
          <Textarea
            aria-label="Texto del informe"
            className="min-h-80 bg-card text-lg leading-relaxed"
            value={texto}
            maxLength={20000}
            onChange={(evento) => setTexto(evento.target.value)}
          />
        ) : (
          <TextoInforme texto={texto} />
        )}
        <div className="grid gap-2 sm:grid-cols-3">
          <Button
            type="button"
            variant="outline"
            className="h-12 text-base"
            onClick={() => setEditando((actual) => !actual)}
          >
            {editando ? <FilePenLine className="size-5" /> : <Pencil className="size-5" />}
            {editando ? "Terminar de editar" : "Editar"}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-12 text-base"
            onClick={() => {
              setError(null);
              setFase("escribir");
            }}
          >
            <RefreshCw className="size-5" />
            Volver a generar
          </Button>
          <Button
            type="button"
            className="h-12 text-base"
            disabled={texto.trim().length < 50}
            onClick={() => {
              setEditando(false);
              setFase("confirmar");
            }}
          >
            <ThumbsUp className="size-5" />
            Aprobar contenido
          </Button>
        </div>
      </div>
    );
  }

  // Confirmar: casilla de veracidad obligatoria antes de generar el Word y el PDF.
  return (
    <div className="space-y-4 rounded-xl border bg-surface-soft p-4">
      <p className="text-lg font-semibold">Último paso</p>
      <TextoInforme texto={texto} />
      <div className="flex items-start gap-3 rounded-xl border-2 border-primary/30 bg-card p-4">
        <Checkbox
          id={`${id}-confirmo`}
          className="mt-0.5 size-6"
          checked={confirmo}
          disabled={pendiente}
          onCheckedChange={(valor) => setConfirmo(valor === true)}
        />
        <Label htmlFor={`${id}-confirmo`} className="text-base leading-relaxed font-normal">
          Confirmo que la información suministrada es verdadera y corresponde a mi situación real.
        </Label>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          type="button"
          variant="outline"
          className="h-14 text-base"
          disabled={pendiente}
          onClick={() => setFase("revisar")}
        >
          <ArrowLeft className="size-5" />
          Volver
        </Button>
        <Button
          type="button"
          size="lg"
          className="h-14 text-lg sm:flex-1"
          disabled={!confirmo || pendiente}
          onClick={confirmarYGenerar}
        >
          {pendiente ? (
            <Loader2 className="size-5 animate-spin" />
          ) : (
            <FileText className="size-5" />
          )}
          {pendiente ? "Generando tu documento…" : "Confirmar y generar documento"}
        </Button>
      </div>
    </div>
  );
}
