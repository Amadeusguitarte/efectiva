"use client";

import { Trash2, Upload } from "lucide-react";
import { useActionState, useState, useTransition } from "react";

import {
  guardarAjustesPropuesta,
  quitarFirmaPropuesta,
  subirFirmaPropuesta,
} from "@/app/admin/configuracion/ia/acciones";
import { BotonEnviar } from "@/components/formularios/boton-enviar";
import { Campo } from "@/components/formularios/campo";
import { MensajeFormulario } from "@/components/formularios/mensaje-formulario";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ESTADO_INICIAL, type EstadoAccion } from "@/lib/acciones";

type FormularioPromptProps = {
  activo: boolean;
  prompt: string;
  /** Longitud máxima del prompt (la misma que valida el servidor). */
  maximo: number;
};

/** Prompt oficial de la propuesta y redacción automática. */
export function FormularioPromptPropuesta({ activo, prompt, maximo }: FormularioPromptProps) {
  const [estado, accion] = useActionState(guardarAjustesPropuesta, ESTADO_INICIAL);
  const [texto, setTexto] = useState(estado.valores?.prompt ?? prompt);

  return (
    <form action={accion} className="grid gap-5" noValidate>
      <MensajeFormulario estado={estado} />

      <label className="flex items-center gap-3 text-sm">
        <input
          type="checkbox"
          name="activo"
          className="size-4 accent-primary"
          defaultChecked={estado.valores ? estado.valores.activo === "on" : activo}
        />
        <span>
          <span className="font-medium">Redactar automáticamente las propuestas con IA</span>
          <span className="block text-xs text-muted-foreground">
            Cada vez que se guarda la matriz de un cliente (sin errores), la IA redacta su propuesta
            con este prompt. Si está apagado, se redacta con el botón «Redactar con IA» de la
            propuesta.
          </span>
        </span>
      </label>

      <Campo
        etiqueta="Prompt oficial de la propuesta"
        errores={estado.errores?.prompt}
        ayuda={`${texto.length.toLocaleString("es-CO")} de ${maximo.toLocaleString("es-CO")} caracteres. Pega aquí el texto completo del documento «Prompt propuesta clientes». La plataforma le agrega al final las instrucciones técnicas (formato de respuesta y textos que ya pone la plantilla); no hace falta incluirlas.`}
      >
        {(control) => (
          <Textarea
            {...control}
            name="prompt"
            rows={16}
            maxLength={maximo}
            value={texto}
            onChange={(evento) => setTexto(evento.target.value)}
            className="font-mono text-xs leading-relaxed"
            spellCheck={false}
          />
        )}
      </Campo>

      <div className="flex justify-end">
        <BotonEnviar textoPendiente="Guardando…">Guardar prompt</BotonEnviar>
      </div>
    </form>
  );
}

/** Carga o reemplazo de la firma escaneada de la abogada. */
export function FormularioFirmaPropuesta({ hayFirma }: { hayFirma: boolean }) {
  const [estado, accion] = useActionState(subirFirmaPropuesta, ESTADO_INICIAL);
  const [resultadoQuitar, setResultadoQuitar] = useState<EstadoAccion | null>(null);
  const [quitando, iniciarQuitar] = useTransition();

  return (
    <div className="grid gap-4">
      <MensajeFormulario estado={resultadoQuitar ?? estado} />
      <form
        action={accion}
        onSubmit={() => setResultadoQuitar(null)}
        className="grid gap-3"
        noValidate
      >
        <Campo
          etiqueta={hayFirma ? "Reemplazar la firma" : "Imagen de la firma"}
          errores={estado.errores?.firma}
          ayuda="PNG (ideal con fondo transparente) o JPG, máximo 800 KB."
          className="max-w-md"
        >
          {(control) => (
            <Input {...control} type="file" name="firma" accept="image/png,image/jpeg" required />
          )}
        </Campo>
        <div className="flex flex-wrap gap-2">
          <BotonEnviar textoPendiente="Subiendo…">
            <Upload />
            Subir firma
          </BotonEnviar>
          {hayFirma ? (
            <Button
              type="button"
              variant="ghost"
              disabled={quitando}
              onClick={() =>
                iniciarQuitar(async () => setResultadoQuitar(await quitarFirmaPropuesta()))
              }
            >
              <Trash2 />
              Quitar firma
            </Button>
          ) : null}
        </div>
      </form>
    </div>
  );
}
