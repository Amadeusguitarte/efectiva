# Módulo de documentos: «Mis documentos»

El cliente sube desde su portal (`/portal/documentos`) los documentos del proceso de insolvencia,
como una guía paso a paso pensada para personas mayores: letra grande, botones claros, una
tarjeta por documento y todo lo de ese documento dentro de su tarjeta. El equipo (administradores
y abogados) los revisa en la ficha del cliente (sección «Documentos») o en la bandeja
`/admin/documentos`.

La especificación es el Word «MÓDULO DE DOCUMENTOS – PORTAL DEL CLIENTE» de la firma (no se
versiona; vive en `docs/`, que `.gitignore` excluye para los `.docx`).

## Cómo funciona

1. **Lista base.** Todo cliente recibe los mismos 10 documentos (`origen = automatico`), creados
   por un trigger al crear el cliente (`documentos_crear_lista_base`):

   | Paso | Documento                 | Cómo se completa                                                      |
   | ---- | ------------------------- | --------------------------------------------------------------------- |
   | 1    | Cédula de ciudadanía      | Un PDF o dos fotos (frente y reverso); «Tomar foto» en el celular     |
   | 2    | Informe de causas         | Plantilla Word, documento propio o redacción con ayuda de IA          |
   | 3    | Datacrédito               | «Ir al sitio», «Ver paso a paso» y «Subir Datacrédito»                |
   | 4    | Relación de bienes        | Formato, ejemplo y carga                                              |
   | 5    | Procesos judiciales       | «¿Tienes procesos?» Sí/No; con «Sí», formato, ejemplo y carga         |
   | 6    | Ingresos                  | Uno o varios archivos                                                 |
   | 7    | Sociedad conyugal         | Dos preguntas de sí o no                                              |
   | 8    | Obligaciones alimentarias | Sí/No; con «Sí», beneficiario, relación, valor mensual, observaciones |
   | 9    | Certificado REDAM         | «Ir al sitio», «Ver paso a paso» y «Subir certificado»                |
   | 10   | Gastos familiares         | Formato, ejemplo y carga                                              |

   Si el equipo quita alguno, «Restablecer lista base» en la ficha vuelve a crear los que falten
   (sin duplicar: índice único en la base).

2. **El equipo puede pedir más.** «Pedir documento» agrega un extra (certificado de deuda,
   tradición y libertad, vehículo, extractos u «otro») con nombre, referencia e indicaciones. El
   cliente recibe el aviso «Te pedimos un documento nuevo».
3. **El cliente completa cada paso.** Archivos de hasta 10 MB: PDF, Word, Excel, JPG o PNG (se
   valida en el navegador antes de subir y otra vez en el servidor). Las respuestas de los
   formularios se guardan con `documento_guardar_respuestas`, que las valida en la base. Si todas
   las respuestas son «No» (sin procesos, sin sociedad conyugal, sin obligaciones alimentarias) no
   hay nada que cargar: el paso queda **Completo** de inmediato. El cliente puede cambiar ese «No»
   mientras la aprobación venga de su propia respuesta; lo que aprobó el equipo ya no.
4. **La base cambia el estado y avisa.** Un trigger registra cada acción en
   `documentos_historial` (quién y cuándo) y envía los avisos:
   - al equipo: «Documento por revisar» (campana del panel, con enlace a la ficha);
   - al cliente (campana del portal): «Hemos recibido tu documento» (o «Hemos recibido tus
     respuestas» si solo respondió), «Tu documento fue aprobado» (cuando lo aprueba el equipo), «Necesitamos que revises uno de tus documentos», «Tienes una observación en un
     documento» y, cuando todos los obligatorios están aprobados, «Tu documentación está
     completa».
5. **El equipo revisa.** Ver, descargar, aprobar, solicitar corrección (con motivo), agregar
   observación, marcar en revisión, deshacer la revisión y cargar archivos en nombre del cliente.
   Solo el administrador quita documentos o borra archivos. El contador del menú «Documentos»
   cuenta los cargados y en revisión.

## Estados

| Estado        | Se ve como          | Qué significa                                                         |
| ------------- | ------------------- | --------------------------------------------------------------------- |
| `pendiente`   | Pendiente           | Falta que el cliente lo suba o responda.                              |
| `cargado`     | Cargado             | El cliente lo subió o respondió; espera al equipo.                    |
| `en_revision` | En revisión         | El equipo lo abrió (al ver un archivo pasa solo) o el informe con IA. |
| `aprobado`    | Completo            | Correcto, o respondió «No». Cuenta en la barra.                       |
| `rechazado`   | Requiere corrección | Tiene un motivo visible; al volver a subir pasa a «Cargado».          |

La barra «X de N completados» cuenta los documentos obligatorios aprobados. Si el cliente quita
todos los archivos de un documento que esperaba revisión (y sus respuestas no bastan por sí solas),
vuelve a «Pendiente».

## Informe de causas con ayuda de IA

El cliente escribe con sus palabras qué pasó (30 a 8000 caracteres) y pulsa «Redactar mi informe».
La solicitud queda en `documentos_redacciones` y la procesa el worker (`worker/redacciones.ts`),
con la misma clave de IA del CRM (Configuración → IA). La IA solo mejora la redacción, corrige la
ortografía, ordena los hechos y usa un tono profesional; no inventa ni agrega hechos, fechas,
valores, deudas ni personas (`src/lib/documentos/informe-ia.ts`).

Después el cliente ve el borrador con «Editar», «Volver a generar» y «Aprobar contenido»; debe
marcar «Confirmo que la información suministrada es verdadera y corresponde a mi situación real» y
pulsar «Confirmar y generar documento». La aplicación genera el Word y el PDF, los carga como
archivos del documento y este queda «En revisión». El equipo ve en la ficha el relato original al
lado del texto aprobado.

Sin clave de IA configurada, la opción no aparece: el cliente usa la plantilla Word o sube su
propio documento. Límite: 8 redacciones por documento cada 24 horas.

## Formatos y guías

En Configuración → Formatos y guías (solo administradores) el equipo ajusta lo que ve el cliente
en cada documento: el enlace del botón «Ir al sitio», la guía paso a paso (un paso por línea,
máximo 15) y, en los documentos que lo tienen, el formato para diligenciar y el ejemplo
diligenciado. La aplicación trae un borrador de todo: los formatos y ejemplos se generan en Word
con datos ficticios (`src/lib/documentos/plantillas.ts`) y las guías y enlaces salen del catálogo
(`src/lib/documentos/catalogo.ts`). Si el equipo sube su propio archivo (PDF, Word, Excel, JPG o
PNG, máximo 10 MB), se guarda en el bucket privado `documentos-formatos` y reemplaza al borrador;
«Volver al borrador» lo borra. Los clientes descargan todo por
`/documentos/formatos/{tipo}/{formato|ejemplo}`, con sesión iniciada. Dejar un campo vacío vuelve
al texto de la aplicación. En el portal, «Ver ejemplo» muestra el borrador en pantalla (sin abrir
Word) y ofrece descargarlo.

**Los borradores de formatos y guías deben revisarlos la firma antes de usarse con clientes.** La
guía de Datacrédito, en particular, se escribió sin poder abrir el sitio (bloquea las lecturas
automáticas).

## Rol abogado

El abogado entra al panel y solo ve «Documentos» y «Clientes» (ficha reducida: datos básicos,
documentos e historial). Revisa, aprueba, solicita corrección, agrega observaciones y carga
archivos; no ve el CRM, la matriz, la propuesta, los pagos ni la configuración, y no quita
documentos ni borra archivos. Recibe en su campana los avisos de documentos por revisar.

Para crear una cuenta de abogado:

1. En Supabase → Authentication → Users → «Add user», crea el usuario con correo y contraseña
   (marca «Auto Confirm User»).
2. En el SQL Editor:

   ```sql
   update public.perfiles set rol = 'abogado' where email = 'correo-del-abogado@ejemplo.com';
   ```

Las cuentas de correo y contraseña no crean expediente de cliente; las de Google sí, por eso al
abogado conviene crearlo con correo y contraseña.

## Seguridad

- Bucket privado `documentos-clientes` (10 MB por archivo). Ruta
  `{cliente}/{documento}/{archivo}.{ext}`, que decide siempre el servidor.
- Carga: la Server Action valida sesión, consentimiento de datos (Ley 1581), tipo y tamaño, y
  entrega una URL firmada de subida; el navegador sube directo a Storage; otra acción comprueba
  que el archivo llegó y lo registra. Si el registro falla, el archivo se borra.
- RLS: el cliente ve solo lo suyo, carga solo en sus documentos no aprobados y borra sus archivos
  mientras no estén aprobados. El equipo (`es_equipo()`: admin o abogado) ve, carga y revisa; solo
  el admin borra. Las mismas reglas aplican a `storage.objects`. El historial solo lo lee el
  equipo; las redacciones, el cliente dueño y el equipo, y nadie las escribe directo (solo las
  funciones de la base y el worker).
- Ver y descargar pasa por `/documentos/clientes/[archivoId]` (equipo o cliente dueño), que
  redirige a una URL firmada de 60 segundos. Nunca se entrega la ruta interna al navegador.
- Pruebas: `supabase/tests/documentos.test.ts` y `supabase/tests/asistente-documental.test.ts`
  (políticas, triggers, avisos, respuestas, IA y recursos) y `src/lib/documentos/*.test.ts`.

## Puesta en marcha

Aplica, en este orden y por separado (Postgres no deja usar un valor nuevo de un enum en la misma
transacción que lo crea):

1. `supabase/migrations/20261216100000_rol_abogado_y_estado_en_revision.sql`
2. `supabase/migrations/20261216110000_asistente_documental.sql`
3. `supabase/migrations/20261217100000_respuestas_no_completan.sql` (además deja Completos los
   documentos que ya se habían respondido con «No»)

La segunda crea la lista base de los 10 documentos para todos los clientes existentes y retira los
automáticos viejos (de la lista que salía de la matriz) que seguían pendientes y sin archivos.
Mientras no estén aplicadas, el panel muestra el aviso de migración, el portal indica que la
sección aún no está habilitada y el contador queda en 0.

En Railway, el servicio `worker` debe tener en _Watch Paths_ también `/src/lib/documentos/**`
(usa `informe-ia.ts`).

## Enlaces oficiales

| Documento            | Enlace                                                                    |
| -------------------- | ------------------------------------------------------------------------- |
| Datacrédito          | https://www.midatacredito.com                                             |
| REDAM                | https://carpetaciudadana.and.gov.co/inicio-de-sesion                      |
| Tradición y libertad | https://certificados.supernotariado.gov.co                                |
| Vehículo             | https://www.runt.gov.co/actores/ciudadano/consulta-de-vehiculos-por-placa |

Soporte de la Carpeta Ciudadana (REDAM): soporteccc@mintic.gov.co, línea gratuita 01 8000 914014.
Revisa los enlaces de vez en cuando; el equipo puede cambiarlos sin tocar el código desde
Formatos y guías.
