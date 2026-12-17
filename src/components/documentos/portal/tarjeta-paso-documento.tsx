"use client";

import {
  BadgeCheck,
  Banknote,
  Car,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  CreditCard,
  File,
  FilePenLine,
  HeartHandshake,
  House,
  IdCard,
  Info,
  Landmark,
  Lightbulb,
  MessageSquareText,
  Receipt,
  Scale,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import {
  confirmarCargaCliente,
  eliminarArchivoCliente,
  prepararCargaCliente,
} from "@/app/portal/documentos/acciones";
import { Button } from "@/components/ui/button";
import type { DocumentoPortal } from "@/lib/datos/documentos";
import { infoDocumento, type IconoDocumento, type InfoDocumento } from "@/lib/documentos/catalogo";
import { cn } from "cn";

import { CargadorArchivos } from "../cargador-archivos";
import { EstadoDocumentoBadge } from "../estado-documento-badge";
import { ListaArchivos } from "../lista-archivos";
import { BotonesAyuda } from "./botones-ayuda";
import { FormularioAlimentos, FormularioSociedad, PreguntaProcesos } from "./formularios-preguntas";
import { InformeCausas } from "./informe-causas";

const ICONOS: Record<IconoDocumento, LucideIcon> = {
  identificacion: IdCard,
  informe: FilePenLine,
  credito: CreditCard,
  casa: House,
  juzgado: Scale,
  ingresos: Banknote,
  anillos: HeartHandshake,
  familia: Users,
  certificado: BadgeCheck,
  gastos: Receipt,
  documento: File,
  vehiculo: Car,
  banco: Landmark,
};

/** Color del cuadro del icono de cada documento, como en el mockup. */
const TONO_ICONO: Record<IconoDocumento, string> = {
  identificacion: "bg-info-soft text-primary",
  informe: "bg-info-soft text-primary",
  credito: "bg-success-soft text-success",
  casa: "bg-warning-soft text-warning",
  juzgado: "bg-secondary text-portal-titulo",
  ingresos: "bg-success-soft text-success",
  anillos: "bg-info-soft text-info",
  familia: "bg-success-soft text-success",
  certificado: "bg-info-soft text-primary",
  gastos: "bg-info-soft text-primary",
  documento: "bg-secondary text-portal-titulo",
  vehiculo: "bg-warning-soft text-warning",
  banco: "bg-secondary text-portal-titulo",
};

const MODOS_PREGUNTA = new Set<InfoDocumento["modo"]>([
  "pregunta_procesos",
  "formulario_sociedad",
  "formulario_alimentos",
]);

/** Texto del botón principal de la fila según el estado y el tipo de documento. */
function textoAccion(documento: DocumentoPortal, info: InfoDocumento): string {
  const esPregunta = MODOS_PREGUNTA.has(info.modo);
  switch (documento.estado) {
    case "rechazado":
      return "Corregir";
    case "aprobado":
    case "cargado":
    case "en_revision":
      return esPregunta && documento.archivos.length === 0 ? "Ver respuesta" : "Ver documento";
    default:
      if (esPregunta) return "Responder";
      if (info.modo === "informe") return "Hacer informe";
      return info.botonSubir ?? "Subir documento";
  }
}

function Aviso({
  tono,
  icono: Icono,
  titulo,
  children,
}: {
  tono: "info" | "success" | "danger";
  icono: LucideIcon;
  titulo: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex gap-3 rounded-xl border p-4",
        tono === "info" && "border-primary/20 bg-info-soft",
        tono === "success" && "border-success/25 bg-success-soft",
        tono === "danger" && "border-destructive/25 bg-danger-soft",
      )}
    >
      <Icono
        aria-hidden
        className={cn(
          "mt-0.5 size-6 shrink-0",
          tono === "info" && "text-info",
          tono === "success" && "text-success",
          tono === "danger" && "text-destructive",
        )}
      />
      <div className="space-y-1">
        <p className="text-base font-semibold text-foreground">{titulo}</p>
        {children ? <div className="text-base text-foreground/90">{children}</div> : null}
      </div>
    </div>
  );
}

/**
 * Un documento como un paso de la guía, en una fila compacta (mockup): icono, nombre, estado,
 * botón principal y flecha. Al abrirla muestra qué hacer, los botones de ayuda en línea y todo lo
 * necesario para completarlo (Word, secciones 4 y 5).
 */
export function TarjetaPasoDocumento({
  documento,
  paso,
  total,
  iaDisponible,
  abiertoInicial,
}: {
  documento: DocumentoPortal;
  paso: number;
  total: number;
  iaDisponible: boolean;
  abiertoInicial: boolean;
}) {
  const id = useId();
  const [abierto, setAbierto] = useState(abiertoInicial);
  const [enfocar, setEnfocar] = useState(false);
  const region = useRef<HTMLDivElement>(null);
  const info = infoDocumento(documento.tipo);
  const Icono = ICONOS[info.icono];
  const editable = documento.estado !== "aprobado";
  const completo = documento.estado === "aprobado";
  const conArchivos = documento.archivos.length > 0;
  const esPregunta = MODOS_PREGUNTA.has(info.modo);
  const pendiente = documento.estado === "pendiente" || documento.estado === "rechazado";

  // El botón principal abre la fila y lleva al contenido (cargador, preguntas o informe).
  useEffect(() => {
    if (!abierto || !enfocar || !region.current) return;
    region.current.focus({ preventScroll: true });
    region.current.scrollIntoView({ behavior: "smooth", block: "start" });
    setEnfocar(false);
  }, [abierto, enfocar]);
  const texto = documento.instrucciones?.trim() || info.texto;
  const respuestas = documento.respuestas;

  const cargador = editable ? (
    <CargadorArchivos
      documentoId={documento.id}
      preparar={prepararCargaCliente}
      confirmar={confirmarCargaCliente}
      conArchivos={conArchivos}
      textoBoton={info.botonSubir ?? "Subir documento"}
      camara={info.camara ?? false}
    />
  ) : null;

  const archivos = conArchivos ? (
    <div className="space-y-2">
      <p className="text-base font-semibold">
        {documento.archivos.length === 1 ? "Archivo que subiste" : "Archivos que subiste"}
      </p>
      <ListaArchivos
        archivos={documento.archivos}
        eliminar={editable ? eliminarArchivoCliente : undefined}
        grande
      />
    </div>
  ) : null;

  const consejos = info.ayuda?.length ? (
    <ul className="space-y-2">
      {info.ayuda.map((consejo) => (
        <li key={consejo} className="flex gap-2 text-base text-muted-foreground">
          <Lightbulb className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
          {consejo}
        </li>
      ))}
    </ul>
  ) : null;

  const ayuda = editable ? (
    <BotonesAyuda tipo={documento.tipo} nombre={documento.nombre} recursos={documento.recursos} />
  ) : null;

  // Sub-fila del mockup: qué hacer y, para los documentos de archivo, los botones de ayuda en línea.
  const ayudaEnLinea =
    editable && info.modo === "archivo" ? (
      <BotonesAyuda
        tipo={documento.tipo}
        nombre={documento.nombre}
        recursos={documento.recursos}
        enLinea
      />
    ) : null;
  const textoSitio = editable ? documento.recursos.sitio?.texto : undefined;

  let contenido: React.ReactNode;
  switch (info.modo) {
    case "informe":
      contenido = (
        <>
          {archivos}
          {editable ? (
            <InformeCausas
              documentoId={documento.id}
              recursos={documento.recursos}
              redaccion={documento.redaccion}
              iaDisponible={iaDisponible}
              cargador={cargador}
            />
          ) : null}
        </>
      );
      break;
    case "pregunta_procesos": {
      const tiene = respuestas?.tipo === "procesos_judiciales" ? respuestas.tiene : undefined;
      contenido = (
        <>
          <PreguntaProcesos
            documentoId={documento.id}
            pregunta={info.pregunta ?? "¿Actualmente tienes procesos judiciales?"}
            respuestas={respuestas}
            editable={documento.respuestaEditable}
          />
          {tiene === true || conArchivos ? (
            <>
              {tiene === true && editable ? (
                <p className="text-base">
                  Descarga el formato, anota cada proceso y súbelo. Si tienes copias de las demandas
                  o notificaciones, también puedes subirlas.
                </p>
              ) : null}
              {ayuda}
              {editable ? consejos : null}
              {archivos}
              {cargador}
            </>
          ) : null}
        </>
      );
      break;
    }
    case "formulario_sociedad":
      contenido = (
        <>
          <FormularioSociedad
            documentoId={documento.id}
            respuestas={respuestas}
            editable={documento.respuestaEditable}
          />
          {archivos}
        </>
      );
      break;
    case "formulario_alimentos":
      contenido = (
        <>
          <FormularioAlimentos
            documentoId={documento.id}
            pregunta={info.pregunta ?? "¿Actualmente tienes obligaciones alimentarias?"}
            respuestas={respuestas}
            editable={documento.respuestaEditable}
          />
          {archivos}
        </>
      );
      break;
    default:
      contenido = (
        <>
          {editable ? consejos : null}
          {archivos}
          {cargador}
        </>
      );
  }

  const alternar = () => setAbierto((actual) => !actual);

  return (
    <li
      id={`documento-${documento.id}`}
      className={cn(
        "scroll-mt-56 overflow-hidden rounded-2xl border bg-card shadow-xs transition-colors",
        abierto ? "border-primary/40" : "border-border",
        documento.estado === "rechazado" && "border-destructive/50",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 p-3 sm:p-4">
        <button
          type="button"
          id={`${id}-boton`}
          aria-expanded={abierto}
          aria-controls={`${id}-contenido`}
          onClick={alternar}
          className="flex min-w-0 flex-1 basis-72 items-center gap-4 rounded-lg text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <span
            className={cn(
              "flex size-12 shrink-0 items-center justify-center rounded-xl sm:size-13",
              completo ? "bg-success-soft text-success" : TONO_ICONO[info.icono],
            )}
            aria-hidden
          >
            {completo ? <CircleCheck className="size-7" /> : <Icono className="size-7" />}
          </span>
          <span className="min-w-0">
            <span className="sr-only">
              Paso {paso} de {total}:{" "}
            </span>
            <span className="block text-[17px] leading-snug font-semibold text-portal-titulo sm:text-lg">
              {documento.nombre}
              {documento.referencia ? (
                <span className="font-normal text-muted-foreground"> · {documento.referencia}</span>
              ) : null}
            </span>
            <span className="block text-[15px] leading-snug text-muted-foreground sm:text-base">
              {info.descripcion}
            </span>
          </span>
        </button>

        <div className="flex w-full items-center gap-3 sm:w-auto sm:shrink-0">
          <EstadoDocumentoBadge estado={documento.estado} grande />
          <Button
            type="button"
            variant={pendiente ? "default" : "outline"}
            className="h-12 flex-1 px-4 text-base sm:min-w-40 sm:flex-none"
            onClick={() => {
              setAbierto(true);
              setEnfocar(true);
            }}
          >
            {textoAccion(documento, info)}
          </Button>
          <button
            type="button"
            aria-expanded={abierto}
            aria-controls={`${id}-contenido`}
            onClick={alternar}
            className="flex size-12 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <ChevronDown
              aria-hidden
              className={cn("size-6 transition-transform", abierto && "rotate-180")}
            />
            <span className="sr-only">
              {abierto ? "Cerrar" : "Abrir"} {documento.nombre}
            </span>
          </button>
        </div>
      </div>

      {abierto ? (
        <div
          id={`${id}-contenido`}
          ref={region}
          role="region"
          tabIndex={-1}
          aria-labelledby={`${id}-boton`}
          className="scroll-mt-56 border-t outline-none"
        >
          <div className="flex flex-col gap-3 bg-surface-blue px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
            <div className="min-w-0 space-y-1 lg:flex-1">
              <p className="text-base leading-relaxed text-foreground sm:text-lg">{texto}</p>
              {textoSitio ? <p className="text-base text-muted-foreground">{textoSitio}</p> : null}
            </div>
            {ayudaEnLinea ? <div className="lg:shrink-0">{ayudaEnLinea}</div> : null}
          </div>

          <div className="space-y-5 px-4 pt-4 pb-5 sm:px-5">
            {documento.estado === "rechazado" ? (
              <Aviso tono="danger" icono={CircleAlert} titulo="Requiere corrección">
                {documento.motivoRechazo ?? "Revisa la observación de nuestro equipo."}
              </Aviso>
            ) : null}
            {documento.observacion ? (
              <Aviso tono="info" icono={MessageSquareText} titulo="Observación de nuestro equipo">
                {documento.observacion}
              </Aviso>
            ) : null}
            {completo ? (
              <Aviso tono="success" icono={CircleCheck} titulo="¡Listo! Este paso está completo">
                {esPregunta && documento.respuestaEditable
                  ? "Guardamos tu respuesta. Si te equivocaste, puedes cambiarla aquí abajo."
                  : "No tienes que hacer nada más con este documento."}
              </Aviso>
            ) : documento.estado === "cargado" || documento.estado === "en_revision" ? (
              <Aviso
                tono="info"
                icono={Info}
                titulo={
                  esPregunta && !conArchivos
                    ? "Hemos recibido tus respuestas"
                    : "Hemos recibido tu documento"
                }
              >
                Nuestro equipo lo está revisando. Te avisaremos si necesitamos algo más.
              </Aviso>
            ) : null}

            {contenido}
          </div>
        </div>
      ) : null}
    </li>
  );
}
