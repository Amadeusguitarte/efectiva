import { BookOpen, Camera, ChevronDown, FileCheck2, ScanLine } from "lucide-react";

import { ESTADOS_DOCUMENTO, INFO_ESTADO_DOCUMENTO } from "@/lib/documentos/estados";
import { cn } from "cn";

import { EstadoDocumentoBadge } from "./estado-documento-badge";

const PASOS: { titulo: string; texto: string }[] = [
  {
    titulo: "Revisa la lista de abajo.",
    texto:
      "Cada tarjeta es un documento que necesitamos. Empieza por los que dicen «Por cargar» o «Cárgalo de nuevo».",
  },
  {
    titulo: "Consigue el documento.",
    texto:
      "Si no sabes dónde sacarlo, toca «¿Cómo lo obtengo?» en su tarjeta: ahí están los pasos y los enlaces a las páginas oficiales.",
  },
  {
    titulo: "Tómale una foto o elige el archivo.",
    texto:
      "En el celular toca «Tomar foto». Si ya lo tienes en PDF o en la galería, toca «Elegir foto o PDF». Si tiene varias páginas o dos caras, carga todos los archivos en la misma tarjeta.",
  },
  {
    titulo: "Espera a que termine de cargar.",
    texto:
      "Verás una barra de avance. Al llegar al 100 % el archivo aparece en la tarjeta y el documento pasa a «En revisión». No cierres la página mientras carga.",
  },
  {
    titulo: "Consulta el resultado aquí mismo.",
    texto:
      "Nuestro equipo revisa cada documento. Si queda «Aprobado», terminaste con él. Si dice «Cárgalo de nuevo», lee el motivo, corrígelo y vuelve a cargarlo.",
  },
];

const CONSEJOS_FOTO = [
  "Busca buena luz, mejor de día y cerca de una ventana. No uses el flash.",
  "Pon el documento sobre una mesa de color oscuro y toma la foto desde arriba, derecha.",
  "Que se vean las cuatro esquinas y que nada tape el texto: ni dedos ni sombras.",
  "Antes de cargarla, amplía la foto y revisa que se lea. Si está borrosa, repítela.",
  "Toma una foto por cada página.",
];

const CONSEJOS_ESCANER = [
  "En iPhone: abre la app Notas, toca el ícono de la cámara y elige «Escanear documentos».",
  "En Android: abre la app Google Drive, toca el botón «+» y elige «Escanear».",
  "Guarda el resultado en PDF y cárgalo con «Elegir foto o PDF». Así varias páginas quedan en un solo archivo.",
];

const FORMATOS = [
  "PDF o fotos en JPG, PNG, WEBP o HEIC (las del iPhone).",
  "Máximo 15 MB por archivo. Puedes cargar varios archivos por documento.",
  "Los PDF no deben tener contraseña: si la tienen, no los podemos abrir.",
];

function Bloque({
  icono: Icono,
  titulo,
  items,
}: {
  icono: typeof Camera;
  titulo: string;
  items: string[];
}) {
  return (
    <section className="rounded-lg border bg-card p-3.5">
      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
        <Icono className="size-4 text-primary" aria-hidden />
        {titulo}
      </h3>
      <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground marker:text-primary/60">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

/** Instructivo del portal: pasos numerados, cómo tomar buenas fotos, formatos y estados. */
export function InstructivoDocumentos({
  abierto,
  className,
}: {
  abierto: boolean;
  className?: string;
}) {
  return (
    <details
      open={abierto}
      className={cn("group rounded-xl border border-primary/25 bg-info-soft/60", className)}
    >
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <BookOpen className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-foreground">Cómo cargar tus documentos</span>
          <span className="block text-sm text-muted-foreground">
            Instructivo paso a paso. Toma 2 minutos leerlo.
          </span>
        </span>
        <ChevronDown
          className="size-5 shrink-0 text-primary transition-transform group-open:rotate-180"
          aria-hidden
        />
      </summary>

      <div className="space-y-4 border-t border-primary/15 px-4 py-4">
        <ol className="space-y-3">
          {PASOS.map((paso, indice) => (
            <li key={paso.titulo} className="flex gap-3">
              <span
                aria-hidden
                className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground"
              >
                {indice + 1}
              </span>
              <p className="text-sm text-foreground">
                <span className="font-semibold">{paso.titulo}</span> {paso.texto}
              </p>
            </li>
          ))}
        </ol>

        <div className="grid gap-3">
          <Bloque icono={Camera} titulo="Para que la foto salga bien" items={CONSEJOS_FOTO} />
          <Bloque
            icono={ScanLine}
            titulo="Varias páginas: escanéalas con el celular"
            items={CONSEJOS_ESCANER}
          />
          <Bloque icono={FileCheck2} titulo="Formatos y tamaño" items={FORMATOS} />
        </div>

        <section className="rounded-lg border bg-card p-3.5">
          <h3 className="mb-2 text-sm font-semibold text-foreground">Qué significa cada estado</h3>
          <dl className="grid gap-2 sm:grid-cols-2">
            {ESTADOS_DOCUMENTO.map((estado) => (
              <div key={estado} className="flex flex-col gap-1 sm:flex-row sm:items-start sm:gap-2">
                <dt className="shrink-0">
                  <EstadoDocumentoBadge estado={estado} />
                </dt>
                <dd className="text-sm text-muted-foreground">
                  {INFO_ESTADO_DOCUMENTO[estado].descripcion}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </details>
  );
}
