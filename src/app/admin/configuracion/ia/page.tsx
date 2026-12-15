import { Database, KeyRound } from "lucide-react";
import type { Metadata } from "next";

import { probarIa } from "@/app/admin/configuracion/acciones";
import {
  FormularioFirmaPropuesta,
  FormularioPromptPropuesta,
} from "@/components/configuracion/ajustes-propuesta";
import { BotonProbar } from "@/components/configuracion/boton-probar";
import { FormularioAjustesIa } from "@/components/configuracion/formulario-ajustes-ia";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { obtenerAjustes } from "@/lib/datos/crm";
import {
  MENSAJE_MIGRACION_IA,
  obtenerAjustesPropuesta,
  obtenerUrlFirma,
} from "@/lib/datos/propuesta-ia";
import { formatearFechaHora } from "@/lib/formato";
import { PROMPT_MAXIMO } from "@/lib/propuestas/ia";

export const metadata: Metadata = {
  title: "IA",
};

export default async function ConfiguracionIaPage() {
  const [ajustes, propuesta] = await Promise.all([obtenerAjustes(), obtenerAjustesPropuesta()]);
  const urlFirma = await obtenerUrlFirma(propuesta.firmaPath);

  return (
    <div className="grid max-w-3xl gap-6">
      {!ajustes.hayClaveCifrado ? (
        <Alert variant="destructive">
          <KeyRound />
          <AlertTitle>Falta la clave de cifrado del servidor</AlertTitle>
          <AlertDescription>
            <p>
              Las claves de API y contraseñas se guardan cifradas con la variable de entorno{" "}
              <code>CRM_CLAVE_CIFRADO</code>. Genera una con <code>openssl rand -hex 32</code> (o
              desde Node:{" "}
              <code>
                node -e
                &quot;console.log(require(&apos;crypto&apos;).randomBytes(32).toString(&apos;hex&apos;))&quot;
              </code>
              ), defínela en Railway para el servicio web y el worker, y vuelve a desplegar.
            </p>
          </AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div className="space-y-1.5">
            <CardTitle>Inteligencia artificial</CardTitle>
            <CardDescription>
              Elige el proveedor y el modelo con el que se analizan los casos. Última actualización:{" "}
              {formatearFechaHora(ajustes.ia.actualizadoAt)}.
            </CardDescription>
          </div>
          <BotonProbar accion={probarIa} />
        </CardHeader>
        <CardContent>
          <FormularioAjustesIa ajustes={ajustes.ia} />
        </CardContent>
      </Card>

      <Card id="propuestas">
        <CardHeader>
          <CardTitle>Propuestas</CardTitle>
          <CardDescription>
            La IA redacta los textos variables de la propuesta legal con el prompt oficial, usando
            el proveedor, el modelo y la clave de arriba (aunque el análisis del CRM esté apagado).
            El equipo la revisa antes de entregarla.
            {propuesta.actualizadoAt
              ? ` Última actualización: ${formatearFechaHora(propuesta.actualizadoAt)}.`
              : ""}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-8">
          {propuesta.pendienteMigracion ? (
            <Alert variant="destructive">
              <Database />
              <AlertTitle>Falta actualizar la base de datos</AlertTitle>
              <AlertDescription>{MENSAJE_MIGRACION_IA}</AlertDescription>
            </Alert>
          ) : (
            <>
              <FormularioPromptPropuesta
                activo={propuesta.activo}
                prompt={propuesta.prompt}
                maximo={PROMPT_MAXIMO}
              />
              <div className="grid gap-4 border-t pt-6">
                <div className="grid gap-1">
                  <h3 className="text-sm font-medium">Firma de la abogada</h3>
                  <p className="text-xs text-muted-foreground">
                    Se imprime sobre el nombre en el cierre del PDF. Se guarda en un espacio privado
                    al que solo accede el equipo. Sin firma, el PDF deja el espacio para firmar a
                    mano.
                  </p>
                </div>
                {urlFirma ? (
                  <div className="w-fit rounded-lg border bg-white p-3">
                    {/* eslint-disable-next-line @next/next/no-img-element -- enlace firmado y temporal */}
                    <img
                      src={urlFirma}
                      alt="Firma cargada"
                      className="h-16 w-auto object-contain"
                    />
                  </div>
                ) : null}
                <FormularioFirmaPropuesta hayFirma={Boolean(propuesta.firmaPath)} />
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Qué hace la IA</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-1.5 text-sm text-muted-foreground">
            <li>Lee la conversación del caso (WhatsApp y correo) y las notas del equipo.</li>
            <li>
              Devuelve un resumen, la prioridad, la etapa sugerida, la próxima acción y los
              documentos pendientes.
            </li>
            <li>
              Se ejecuta desde la ficha del caso o con «Analizar con IA» en el pipeline (casos con
              mensajes nuevos).
            </li>
            <li>
              Redacta la propuesta legal de cada cliente con el prompt oficial cuando cambia su
              matriz; el equipo la revisa y la entrega con «Entregar al cliente».
            </li>
            <li>No escribe ni envía mensajes: todas las respuestas las redacta el equipo.</li>
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
