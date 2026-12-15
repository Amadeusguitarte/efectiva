"use client";

import { FilePlus2, Loader2, Wand2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import { generarDocumentosDesdeMatriz, pedirDocumento } from "@/app/admin/documentos/acciones";
import { BotonEnviar } from "@/components/formularios/boton-enviar";
import { Campo } from "@/components/formularios/campo";
import { MensajeFormulario } from "@/components/formularios/mensaje-formulario";
import { SelectNativo } from "@/components/formularios/select-nativo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ESTADO_INICIAL } from "@/lib/acciones";
import {
  INFO_DOCUMENTO,
  OPCIONES_TIPO_DOCUMENTO,
  esTipoDocumento,
} from "@/lib/documentos/catalogo";

function FormularioPedirDocumento({
  clienteId,
  alCerrar,
}: {
  clienteId: string;
  alCerrar: () => void;
}) {
  const router = useRouter();
  const [estado, accion] = useActionState(pedirDocumento.bind(null, clienteId), ESTADO_INICIAL);
  const [tipo, setTipo] = useState(estado.valores?.tipo ?? "otro");
  const [nombre, setNombre] = useState(estado.valores?.nombre ?? "");

  useEffect(() => {
    if (!estado.ok) return;
    toast.success(estado.mensaje ?? "Documento agregado.");
    alCerrar();
    router.refresh();
  }, [estado, alCerrar, router]);

  return (
    <form action={accion} className="grid gap-3 rounded-lg border bg-surface-soft p-4" noValidate>
      <p className="font-medium text-foreground">Pedir un documento adicional</p>
      {estado.ok ? null : <MensajeFormulario estado={estado} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Tipo" errores={estado.errores?.tipo}>
          {(control) => (
            <SelectNativo
              {...control}
              name="tipo"
              value={tipo}
              onChange={(evento) => {
                const nuevo = evento.target.value;
                // Propone el nombre del catálogo mientras el equipo no haya escrito otro.
                const nombreAnterior = esTipoDocumento(tipo) ? INFO_DOCUMENTO[tipo].nombre : "";
                if (
                  (!nombre || nombre === nombreAnterior) &&
                  esTipoDocumento(nuevo) &&
                  nuevo !== "otro"
                ) {
                  setNombre(INFO_DOCUMENTO[nuevo].nombre);
                }
                setTipo(nuevo);
              }}
            >
              {OPCIONES_TIPO_DOCUMENTO.map((opcion) => (
                <option key={opcion.valor} value={opcion.valor}>
                  {opcion.etiqueta}
                </option>
              ))}
            </SelectNativo>
          )}
        </Campo>
        <Campo etiqueta="Nombre que verá el cliente" errores={estado.errores?.nombre}>
          {(control) => (
            <Input
              {...control}
              name="nombre"
              maxLength={160}
              value={nombre}
              onChange={(evento) => setNombre(evento.target.value)}
              placeholder="Ej.: Paz y salvo del crédito de vivienda"
            />
          )}
        </Campo>
      </div>
      <Campo
        etiqueta="Referencia"
        opcional
        ayuda="Acreedor, inmueble o placa al que corresponde."
        errores={estado.errores?.referencia}
      >
        {(control) => (
          <Input
            {...control}
            name="referencia"
            maxLength={160}
            defaultValue={estado.valores?.referencia ?? ""}
          />
        )}
      </Campo>
      <Campo
        etiqueta="Indicaciones para el cliente"
        opcional
        ayuda="Qué debe cargar exactamente y dónde conseguirlo. Se suman a la guía del tipo elegido."
        errores={estado.errores?.instrucciones}
      >
        {(control) => (
          <Textarea
            {...control}
            name="instrucciones"
            rows={3}
            maxLength={2000}
            defaultValue={estado.valores?.instrucciones ?? ""}
          />
        )}
      </Campo>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="obligatorio"
          defaultChecked={estado.valores ? estado.valores.obligatorio === "on" : true}
          className="size-4 accent-primary"
        />
        Obligatorio
      </label>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={alCerrar}>
          Cancelar
        </Button>
        <BotonEnviar size="sm" textoPendiente="Agregando…">
          Pedir documento
        </BotonEnviar>
      </div>
    </form>
  );
}

/** Botones del panel para generar la lista desde la matriz y pedir documentos a mano. */
export function GestionListaDocumentos({
  clienteId,
  tieneMatriz,
  hayDocumentos,
}: {
  clienteId: string;
  tieneMatriz: boolean;
  hayDocumentos: boolean;
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [pidiendo, setPidiendo] = useState(false);

  function generar() {
    iniciar(async () => {
      const resultado = await generarDocumentosDesdeMatriz(clienteId);
      if (resultado.ok) {
        toast.success(resultado.mensaje ?? "Lista actualizada.");
        router.refresh();
      } else {
        toast.error(resultado.mensaje);
      }
    });
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          disabled={pendiente || !tieneMatriz}
          onClick={generar}
          title={tieneMatriz ? undefined : "Guarda primero la matriz de diagnóstico del cliente."}
        >
          {pendiente ? <Loader2 className="animate-spin" /> : <Wand2 />}
          {hayDocumentos ? "Actualizar desde la matriz" : "Generar lista desde la matriz"}
        </Button>
        {pidiendo ? null : (
          <Button type="button" size="sm" variant="outline" onClick={() => setPidiendo(true)}>
            <FilePlus2 />
            Pedir documento
          </Button>
        )}
      </div>
      {tieneMatriz ? null : (
        <p className="text-xs text-muted-foreground">
          La lista automática sale de la matriz de diagnóstico: guárdala primero.
        </p>
      )}
      {pidiendo ? (
        <FormularioPedirDocumento clienteId={clienteId} alCerrar={() => setPidiendo(false)} />
      ) : null}
    </div>
  );
}
