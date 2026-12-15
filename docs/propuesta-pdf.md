# Propuesta legal en PDF

La plataforma redacta con IA la propuesta legal de cada cliente usando el **prompt oficial** («Prompt propuesta clientes») y los datos de la matriz de diagnóstico. Después la genera con el formato de la plantilla oficial: encabezado y pie con la marca, tabla de acreencias, las seis secciones y la firma. El equipo la revisa y la entrega al cliente en un clic.

## Flujo

1. El equipo guarda la matriz del cliente. Si la redacción automática está activa y la matriz no tiene errores, la IA redacta la propuesta en segundo plano (`after()` en las acciones de la matriz).
2. En la ficha del cliente, **Revisar y entregar** lleva a `/admin/clientes/<id>/propuesta`:
   - Si los datos cambiaron y la IA aún no ha redactado, la página lo pide sola y muestra «Redactando la propuesta con IA…».
   - Si la IA ya está trabajando (por ejemplo, desde el guardado de la matriz), la página consulta cada 5 segundos hasta que termine.
   - Mientras la IA redacta, el formulario queda bloqueado.
3. El equipo revisa los textos y puede editarlos. **Ver PDF** abre `/admin/clientes/<id>/propuesta/pdf` en otra pestaña.
4. **Entregar al cliente** genera el PDF final con la firma y lo guarda en el bucket privado `propuestas`. Luego marca la propuesta como `finalizada` con un mensaje para el cliente (opcional; si se deja vacío se usa uno estándar). El cliente la descarga en su portal. Si se entrega de nuevo, el PDF anterior se reemplaza y se borra.

«Redactar de nuevo con IA» repite la redacción aunque los datos no hayan cambiado.

## Configuración (Configuración → IA → Propuestas)

- **Prompt oficial.** Se guarda en la base de datos, en `crm_ajustes`, clave `propuesta`, `valor.prompt`. **No está en el repositorio, que es público.** Se pega en el editor, o se carga con el script `cargar-prompt.mjs`, que lo extrae de `docs/PROMPT PROPUESTA CLIENTES.docx`.
- **Redactar automáticamente** (`valor.activo`). Si está apagado, la IA solo redacta con el botón «Redactar con IA».
- **Proveedor, modelo y clave.** Son los mismos de la tarjeta «Inteligencia artificial». Se usan aunque el análisis del CRM esté desactivado. Con Claude se recomienda `claude-opus-5-5`.
- **Firma de la abogada.** Imagen PNG o JPG de hasta 800 KB. Se guarda en el bucket privado `configuracion`, en `firma/<marca>.png|jpg`; solo el equipo tiene acceso. Sin firma, el PDF deja el espacio para firmar a mano.

## Qué hace la IA y qué es fijo

La plataforma le envía a la IA dos cosas:

- el prompt oficial, más un bloque de integración (`INTEGRACION` en `src/lib/propuestas/ia.ts`);
- los datos de la hoja «Datos para la propuesta», que es el mismo texto de «Copiar como texto» (`datosPropuestaComoTexto()`), más el tratamiento.

El bloque de integración le dice a la IA lo siguiente:

- que la plantilla ya pone el encabezado, la tabla, los textos fijos y la firma;
- que responda solo un JSON con los cinco textos variables, `estado` e `inconsistencias`;
- que no repita los textos fijos;
- que no use markdown, salvo `**negrita**` en las cifras del punto 4.

| Parte                                        | Origen                                                                                                                  |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Fecha, tratamiento (Señor/Señora), nombre    | Fecha del día, `propuesta_redacciones.tratamiento`, nombre del cliente en mayúsculas                                    |
| 1. Situación económica (antes de la tabla)   | IA (o texto automático); editable                                                                                       |
| Frase del pasivo total y tabla de acreencias | Siempre automáticas, con las cifras de la matriz                                                                        |
| 1. Después de la tabla: mora y elegibilidad  | IA (o texto automático); editable                                                                                       |
| 2. Situación legal                           | IA (o texto automático); editable                                                                                       |
| 3. Recomendación jurídica                    | IA (o texto automático según el tipo de servicio); editable                                                             |
| Párrafo fijo del punto 3                     | Fijo (designación de la abogada como liquidadora)                                                                       |
| 4. Honorarios                                | IA (o texto automático) con honorarios, cuotas, centro de conciliación y sus pagos, costo total y primer pago; editable |
| 5. Gestión, 6. Idoneidad, cierre             | Fijos (`src/lib/propuestas/textos-fijos.ts`)                                                                            |
| Firma                                        | Imagen cargada en Configuración (opcional) sobre el nombre de la abogada                                                |
| Membrete y abogada                           | `siteConfig.letterhead` y `siteConfig.lawyer` en `src/config/site.ts`                                                   |

### Controles sobre la respuesta de la IA

`interpretarRedaccionIA()` aplica estos controles a la respuesta:

1. Acepta el JSON aunque venga dentro de un bloque de código.
2. Quita los títulos, las viñetas y los textos fijos que la IA haya repetido: la frase «Sus deudas reportadas…», la frase del pasivo y el párrafo fijo del punto 3.
3. Descarta el texto que mencione la denominación interna del servicio («bilateral»).
4. Señala el campo vacío.
5. Señala las cifras en pesos que no estén en la matriz.
6. Señala los avisos de revisión.

Los textos de la IA reemplazan a los sugeridos solo si la IA respondió `estado: "ok"`, sin inconsistencias ni advertencias. Si no, la página muestra las observaciones, se sigue sugiriendo el texto automático y cada campo ofrece «Usar el texto de la IA».

### Vigencia (huella)

Cada redacción guarda una huella del prompt, de los datos que se envían a la IA y del tratamiento. Los textos de la IA solo se sugieren mientras la huella coincida. Si cambian la matriz, el prompt o el tratamiento, la IA vuelve a redactar. Un mismo intento no se lanza dos veces: la función `reservar_redaccion_ia` lo impide y da por perdido un intento que pase de 4 minutos.

## Redacción del equipo

Cada campo parte del texto sugerido: el de la IA o el automático.

- Si el equipo lo edita, se guarda en `propuesta_redacciones` y **prevalece siempre sobre la IA**.
- Si lo vuelve a dejar igual al sugerido, se guarda como `null` y sigue al texto sugerido.

El tratamiento cambia "El señor" / "La señora" en los textos sugeridos.

## Bloqueos

El PDF no se genera, ni se puede entregar, en estos casos:

- Falta la matriz o tiene alertas de nivel error (respuesta 409 y botones deshabilitados). Es la regla «REQUIERE REVISIÓN ANTES DE GENERAR PROPUESTA» del prompt.
- La IA está redactando. Esto solo bloquea la entrega.

## Técnica

- `supabase/migrations/20261215100000_propuesta_ia.sql`:
  - ajuste `propuesta` en `crm_ajustes`;
  - columnas `analisis_acreencias` e `ia_*` en `propuesta_redacciones`;
  - `cuotas_centro_conciliacion` en `diagnosticos`;
  - función `reservar_redaccion_ia`;
  - bucket `configuracion`.

  Pruebas en `supabase/tests/propuesta-ia.test.ts`.

- `src/lib/propuestas/ia.ts`: mensajes, huella e interpretación de la respuesta (funciones puras, con pruebas).
- `src/lib/datos/propuesta-ia.ts`: ajustes, firma, estado de la redacción, `redactarPropuestaConIA()` y `generarPdfPropuesta()`.
- `src/lib/propuestas/contenido.ts`: texto automático (respaldo cuando no hay IA) y contenido completo.
- `src/lib/propuestas/pdf/documento.tsx`: documento con `@react-pdf/renderer`.
  - Usa Helvetica incorporada, con las medidas de la propuesta de ejemplo: márgenes, tamaños de letra, tabla con cabecera `#4472C4` y pie.
  - El encabezado y el pie están incrustados en `recursos.ts`.
  - `**texto**` sale en negrita.
- `src/app/admin/clientes/[id]/propuesta/acciones.ts`: guardar la redacción, redactar con IA y entregar. Todas validan con `requerirAdmin()`.
- Las llamadas a Claude omiten `temperature`, porque los modelos actuales la rechazan.
