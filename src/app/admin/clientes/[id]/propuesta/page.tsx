import { ChevronLeft, CircleAlert, ClipboardList, FileDown, FileText } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import {
  entregarPropuesta,
  guardarRedaccion,
  redactarConIa,
} from "@/app/admin/clientes/[id]/propuesta/acciones";
import { EncabezadoPagina } from "@/components/plataforma/encabezado-pagina";
import { EntregaPropuesta } from "@/components/propuestas/entrega-propuesta";
import { FormularioRedaccion } from "@/components/propuestas/formulario-redaccion";
import { RedaccionIA, type ResumenRedaccionIA } from "@/components/propuestas/redaccion-ia";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { obtenerPropuestaCliente, type EstadoRedaccionIA } from "@/lib/datos/propuesta-ia";
import { formatearFechaHora } from "@/lib/formato";

export const metadata: Metadata = {
  title: "Propuesta legal",
};

/** Lo mínimo del estado de la IA que necesita la tarjeta (sin los textos). */
function resumirEstadoIA(estado: EstadoRedaccionIA): ResumenRedaccionIA {
  if (estado.tipo !== "lista") return estado;
  const { redaccion } = estado;
  return {
    tipo: "lista",
    requiereRevision: redaccion.estado !== "ok",
    observaciones: [...redaccion.inconsistencias, ...redaccion.advertencias],
    modelo: estado.modelo,
    redactadaAt: estado.redactadaAt,
  };
}

export default async function PropuestaPage({
  params,
}: PageProps<"/admin/clientes/[id]/propuesta">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const propuesta = await obtenerPropuestaCliente(id);
  if (!propuesta) notFound();

  const { diagnostico, guardada, redaccion, porTratamiento, estadoIA } = propuesta;
  const { cliente, datosPropuesta, existe } = diagnostico;
  const rutaCliente = `/admin/clientes/${cliente.id}` as Route;
  const rutaMatriz = `/admin/clientes/${cliente.id}/diagnostico` as Route;
  const rutaDatos = `/admin/clientes/${cliente.id}/diagnostico/datos-propuesta` as Route;
  const rutaPdf = `/admin/clientes/${cliente.id}/propuesta/pdf`;

  const errores = datosPropuesta.alertas.filter((a) => a.nivel === "error");
  const lista = existe && errores.length === 0;
  const iaTrabajando = estadoIA.tipo === "redactando" || estadoIA.tipo === "pendiente";
  const bloqueoEntrega = !lista
    ? "Corrige las alertas de la matriz para poder entregar la propuesta."
    : iaTrabajando
      ? "Espera a que la IA termine de redactar."
      : null;

  return (
    <>
      <Link
        href={rutaCliente}
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-4" />
        {cliente.nombre}
      </Link>

      <EncabezadoPagina
        titulo="Propuesta legal en PDF"
        descripcion={
          guardada?.actualizadoAt
            ? `Redacción editada el ${formatearFechaHora(guardada.actualizadoAt)}${guardada.actualizadoPor ? ` por ${guardada.actualizadoPor.nombre_completo ?? guardada.actualizadoPor.email}` : ""}.`
            : "Se redacta con IA a partir de la matriz de diagnóstico y el prompt oficial, y sale con el formato oficial."
        }
        acciones={
          <>
            <Button asChild variant="outline">
              <Link href={rutaDatos}>
                <FileText />
                Datos para la propuesta
              </Link>
            </Button>
            {lista ? (
              <Button asChild variant="outline">
                <a href={rutaPdf} target="_blank" rel="noopener">
                  <FileDown />
                  Ver PDF
                </a>
              </Button>
            ) : (
              <Button variant="outline" disabled>
                <FileDown />
                Ver PDF
              </Button>
            )}
          </>
        }
      />

      {!existe ? (
        <Card>
          <CardHeader>
            <CardTitle>Falta la matriz de diagnóstico</CardTitle>
            <CardDescription>
              La propuesta toma las obligaciones, la elegibilidad y los honorarios de la matriz.
              Regístrala primero.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href={rutaMatriz}>
                <ClipboardList />
                Registrar diagnóstico
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6">
          {errores.length > 0 ? (
            <Alert variant="destructive">
              <CircleAlert />
              <AlertTitle>Requiere revisión antes de generar la propuesta</AlertTitle>
              <AlertDescription>
                <ul className="list-disc pl-4">
                  {errores.map((alerta, indice) => (
                    <li key={indice}>{alerta.mensaje}</li>
                  ))}
                </ul>
                <Link href={rutaMatriz} className="mt-2 inline-block font-medium underline">
                  Corregir en la matriz
                </Link>
              </AlertDescription>
            </Alert>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Redacción de la propuesta</CardTitle>
              <CardDescription>
                La IA redacta los textos variables con el prompt oficial cada vez que cambia la
                matriz. Revísalos, ajústalos si hace falta y guarda: lo que edites se conserva
                aunque la IA vuelva a redactar.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6">
              <RedaccionIA
                estado={resumirEstadoIA(estadoIA)}
                redactar={redactarConIa.bind(null, cliente.id)}
              />
              <FormularioRedaccion
                key={`${guardada?.versionAt ?? "nueva"}-${estadoIA.tipo === "lista" ? estadoIA.redactadaAt : estadoIA.tipo}`}
                accion={guardarRedaccion.bind(null, cliente.id)}
                redaccion={redaccion}
                porTratamiento={porTratamiento}
                deshabilitado={iaTrabajando}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Entregar al cliente</CardTitle>
              <CardDescription>
                Genera el PDF final con la firma, lo publica en el portal del cliente y marca la
                propuesta como finalizada. Revisa antes el PDF con «Ver PDF».
              </CardDescription>
            </CardHeader>
            <CardContent>
              <EntregaPropuesta
                accion={entregarPropuesta.bind(null, cliente.id)}
                bloqueo={bloqueoEntrega}
                yaEntregada={cliente.propuesta?.estado === "finalizada"}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Lo que el PDF agrega por su cuenta</CardTitle>
              <CardDescription>Contenido fijo de la plantilla oficial.</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="grid gap-1.5 text-sm text-muted-foreground">
                <li>Encabezado y pie con la marca, el teléfono, el correo y la dirección.</li>
                <li>Fecha del día, tratamiento y nombre del cliente en mayúsculas.</li>
                <li>
                  Pasivo total y tabla de acreencias (clase, acreedor, concepto, valor, garantía y
                  mora).
                </li>
                <li>
                  Párrafo fijo del punto 3 sobre la designación de la abogada como liquidadora.
                </li>
                <li>
                  Puntos 5 (Gestión) y 6 (Idoneidad), cierre y firma (la imagen se carga en
                  Configuración → IA).
                </li>
              </ul>
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}
