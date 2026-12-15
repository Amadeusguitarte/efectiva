"use client";

import { Trash2, TriangleAlert } from "lucide-react";
import { useActionState, useState } from "react";

import { BotonEnviar } from "@/components/formularios/boton-enviar";
import { Campo } from "@/components/formularios/campo";
import { MensajeFormulario } from "@/components/formularios/mensaje-formulario";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ESTADO_INICIAL, type EstadoAccion } from "@/lib/acciones";
import { PALABRA_CONFIRMAR_BORRADO } from "@/lib/validaciones/cliente";

const SE_BORRA = [
  "La matriz de diagnóstico, la propuesta y su PDF",
  "Los documentos y archivos que cargó",
  "El plan de pagos, las cuotas y los pagos registrados con sus soportes",
  "Las notas internas y el historial del proceso",
  "Su cuenta del portal, si ingresó con Google",
];

const SE_CONSERVA = [
  "Los ingresos que ya entraron al flujo de caja",
  "Los casos del CRM (quedan sin cliente vinculado)",
  "El registro en el historial de borrados: quién, cuándo y por qué",
];

/** Zona de peligro de la ficha: elimina el cliente con motivo y confirmación escrita. */
export function EliminarCliente({
  nombre,
  accion,
}: {
  nombre: string;
  accion: (estado: EstadoAccion, formData: FormData) => Promise<EstadoAccion>;
}) {
  const [estado, enviar] = useActionState(accion, ESTADO_INICIAL);
  const [confirmacion, setConfirmacion] = useState("");
  const confirmado = confirmacion.trim().toUpperCase() === PALABRA_CONFIRMAR_BORRADO;

  return (
    <Card className="border-destructive/30">
      <CardHeader>
        <CardTitle className="text-destructive">Eliminar cliente</CardTitle>
        <CardDescription>
          Borra el expediente completo. No se puede deshacer; queda constancia en el historial de
          borrados.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <AlertDialog onOpenChange={(abierto) => !abierto && setConfirmacion("")}>
          <AlertDialogTrigger asChild>
            <Button
              type="button"
              variant="outline"
              className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 aria-hidden />
              Eliminar cliente
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent className="sm:max-w-lg">
            <form action={enviar} className="grid gap-4">
              <AlertDialogHeader>
                <AlertDialogTitle className="flex items-center gap-2">
                  <TriangleAlert className="size-5 text-destructive" aria-hidden />
                  ¿Eliminar a {nombre}?
                </AlertDialogTitle>
                <AlertDialogDescription asChild>
                  <div className="grid gap-3 text-sm">
                    <div>
                      <p className="font-medium text-foreground">Se borra:</p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-5">
                        {SE_BORRA.map((linea) => (
                          <li key={linea}>{linea}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="font-medium text-foreground">Se conserva:</p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-5">
                        {SE_CONSERVA.map((linea) => (
                          <li key={linea}>{linea}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </AlertDialogDescription>
              </AlertDialogHeader>

              <Campo etiqueta="Motivo del borrado" errores={estado.errores?.motivo}>
                {(control) => (
                  <Textarea
                    {...control}
                    name="motivo"
                    rows={3}
                    maxLength={500}
                    required
                    defaultValue={estado.valores?.motivo}
                    placeholder="Ej.: cliente duplicado, datos de prueba, el cliente pidió retirar su información…"
                  />
                )}
              </Campo>

              <Campo
                etiqueta={`Escribe ${PALABRA_CONFIRMAR_BORRADO} para confirmar`}
                errores={estado.errores?.confirmacion}
              >
                {(control) => (
                  <Input
                    {...control}
                    name="confirmacion"
                    autoComplete="off"
                    value={confirmacion}
                    onChange={(evento) => setConfirmacion(evento.target.value)}
                    placeholder={PALABRA_CONFIRMAR_BORRADO}
                  />
                )}
              </Campo>

              {!estado.ok && estado.mensaje && !estado.errores ? (
                <MensajeFormulario estado={estado} />
              ) : null}

              <AlertDialogFooter>
                <AlertDialogCancel type="button">Cancelar</AlertDialogCancel>
                <BotonEnviar
                  variant="destructive"
                  disabled={!confirmado}
                  textoPendiente="Eliminando…"
                >
                  <Trash2 aria-hidden />
                  Eliminar definitivamente
                </BotonEnviar>
              </AlertDialogFooter>
            </form>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  );
}
