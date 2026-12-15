import { sumarColumna, type DefinicionPlantilla } from "@/lib/documentos/plantillas";
import { formatearPesos } from "@/lib/formato";

/**
 * El ejemplo diligenciado de un formato, dibujado en pantalla (para no obligar al cliente a abrir
 * un Word en el celular). Los datos son ficticios.
 */
export function VistaEjemplo({ plantilla }: { plantilla: DefinicionPlantilla }) {
  const { tabla, secciones } = plantilla;
  return (
    <div className="space-y-5 text-base">
      <p className="rounded-lg bg-info-soft p-3 text-sm text-info">
        Este es un ejemplo con datos inventados. Úsalo como guía para llenar el tuyo con tu
        información real.
      </p>

      <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr]">
        {plantilla.campos.map((campo) => (
          <div key={campo.etiqueta} className="contents">
            <dt className="font-medium text-muted-foreground">{campo.etiqueta}:</dt>
            <dd className="text-foreground">{campo.ejemplo}</dd>
          </div>
        ))}
      </dl>

      {tabla ? (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="bg-surface-soft">
              <tr>
                {tabla.columnas.map((columna) => (
                  <th key={columna} className="border-b px-3 py-2 font-semibold">
                    {columna}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tabla.ejemplo.map((fila, indice) => (
                <tr key={indice} className="border-b last:border-b-0">
                  {fila.map((celda, columna) => (
                    <td key={columna} className="px-3 py-2 align-top">
                      {celda}
                    </td>
                  ))}
                </tr>
              ))}
              {tabla.total ? (
                <tr className="bg-surface-soft font-semibold">
                  {tabla.columnas.map((columna, indice) => (
                    <td key={columna} className="px-3 py-2">
                      {indice === 0
                        ? tabla.total?.etiqueta
                        : indice === tabla.total?.columna
                          ? formatearPesos(sumarColumna(tabla.ejemplo, indice))
                          : null}
                    </td>
                  ))}
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      ) : null}

      {secciones?.map((seccion) => (
        <section key={seccion.titulo} className="space-y-1">
          <h3 className="font-semibold text-foreground">{seccion.titulo}</h3>
          <p className="text-sm text-muted-foreground">{seccion.ayuda}</p>
          <p className="rounded-lg border-l-4 border-primary/40 bg-surface-soft p-3">
            {seccion.ejemplo}
          </p>
        </section>
      ))}

      {plantilla.cierre.map((linea) => (
        <p key={linea} className="text-sm text-muted-foreground italic">
          {linea}
        </p>
      ))}
    </div>
  );
}
