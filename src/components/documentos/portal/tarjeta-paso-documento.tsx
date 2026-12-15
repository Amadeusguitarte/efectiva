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
import { useId, useState } from "react";

import {
  confirmarCargaCliente,
  eliminarArchivoCliente,
  prepararCargaCliente,
} from "@/app/portal/documentos/acciones";
import type { DocumentoPortal } from "@/lib/datos/documentos";
import { infoDocumento, type IconoDocumento } from "@/lib/documentos/catalogo";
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
 * Un documento como un paso de la guía: todo lo que el cliente necesita para completarlo vive
 * dentro de su tarjeta (Word, secciones 4 y 5). Se abre y se cierra para no saturar la pantalla.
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
  const info = infoDocumento(documento.tipo);
  const Icono = ICONOS[info.icono];
  const editable = documento.estado !== "aprobado";
  const completo = documento.estado === "aprobado";
  const conArchivos = documento.archivos.length > 0;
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

  const textoSitio =
    editable && documento.recursos.sitio ? (
      <p className="text-base text-foreground">{documento.recursos.sitio.texto}</p>
    ) : null;

  const ayuda = editable ? (
    <BotonesAyuda tipo={documento.tipo} nombre={documento.nombre} recursos={documento.recursos} />
  ) : null;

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
            editable={editable}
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
            editable={editable}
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
            editable={editable}
          />
          {archivos}
        </>
      );
      break;
    default:
      contenido = (
        <>
          {textoSitio}
          {ayuda}
          {editable ? consejos : null}
          {archivos}
          {cargador}
        </>
      );
  }

  return (
    <li
      id={`documento-${documento.id}`}
      className={cn(
        "scroll-mt-24 overflow-hidden rounded-2xl border-2 bg-card shadow-xs transition-colors",
        abierto ? "border-primary/40" : "border-border",
        documento.estado === "rechazado" && "border-destructive/40",
      )}
    >
      <button
        type="button"
        id={`${id}-boton`}
        aria-expanded={abierto}
        aria-controls={`${id}-contenido`}
        onClick={() => setAbierto((actual) => !actual)}
        className="flex w-full items-start gap-3 p-4 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:gap-4 sm:p-5"
      >
        <span
          className={cn(
            "flex size-12 shrink-0 items-center justify-center rounded-xl sm:size-14",
            completo ? "bg-success-soft text-success" : "bg-info-soft text-primary",
          )}
          aria-hidden
        >
          {completo ? <CircleCheck className="size-7" /> : <Icono className="size-7" />}
        </span>
        <span className="min-w-0 flex-1 space-y-1">
          <span className="block text-sm font-medium text-muted-foreground">
            Paso {paso} de {total}
          </span>
          <span className="block text-lg leading-snug font-semibold text-foreground sm:text-xl">
            {documento.nombre}
            {documento.referencia ? (
              <span className="font-normal text-muted-foreground"> · {documento.referencia}</span>
            ) : null}
          </span>
          <span className="block text-base text-muted-foreground">{info.descripcion}</span>
          <span className="block pt-1 sm:hidden">
            <EstadoDocumentoBadge estado={documento.estado} grande />
          </span>
        </span>
        <span className="hidden shrink-0 sm:block">
          <EstadoDocumentoBadge estado={documento.estado} grande />
        </span>
        <ChevronDown
          aria-hidden
          className={cn(
            "mt-1 size-6 shrink-0 text-muted-foreground transition-transform",
            abierto && "rotate-180",
          )}
        />
        <span className="sr-only">{abierto ? "Cerrar" : "Abrir"}</span>
      </button>

      {abierto ? (
        <div
          id={`${id}-contenido`}
          role="region"
          aria-labelledby={`${id}-boton`}
          className="space-y-5 border-t px-4 pt-4 pb-5 sm:px-5"
        >
          <p className="text-base leading-relaxed text-foreground sm:text-lg">{texto}</p>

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
            <Aviso tono="success" icono={CircleCheck} titulo="¡Listo! Este documento está completo">
              No tienes que hacer nada más con este documento.
            </Aviso>
          ) : documento.estado === "cargado" || documento.estado === "en_revision" ? (
            <Aviso tono="info" icono={Info} titulo="Hemos recibido tu documento">
              Nuestro equipo lo está revisando. Te avisaremos si necesitamos algo más.
            </Aviso>
          ) : null}

          {contenido}
        </div>
      ) : null}
    </li>
  );
}
