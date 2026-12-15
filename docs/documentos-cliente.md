# Documentos requeridos del cliente

El cliente carga desde su portal (`/portal/documentos`) los documentos que pide el proceso de
insolvencia. El equipo los revisa en la ficha del cliente (sección «Documentos») o en la bandeja
`/admin/documentos`.

## Cómo funciona

1. **La lista sale de la matriz.** En la ficha del cliente, «Generar lista desde la matriz» lee la
   matriz de diagnóstico guardada y crea los requisitos (`origen = automatico`):
   - siempre: cédula (ambas caras), certificado del REDAM y soportes de ingresos según la
     ocupación (empleado, pensionado, independiente o sin ingresos);
   - un certificado de deuda o extracto por cada acreedor de la matriz (referencia = acreedor);
   - certificado de tradición y libertad si los bienes mencionan un inmueble o hay una obligación
     con hipoteca;
   - documentos del vehículo si los bienes u obligaciones mencionan uno;
   - documentos de cobros, procesos o embargos si las observaciones o la urgencia los mencionan.

   «Actualizar desde la matriz» se puede pulsar cuantas veces se quiera: agrega lo que falte y
   retira solo los automáticos que ya no aplican, siguen pendientes y no tienen archivos. Nunca
   duplica (índice único en la base). La lógica está en `src/lib/documentos/requisitos.ts`.

2. **El equipo puede pedir más.** «Pedir documento» agrega un requisito a mano con nombre,
   referencia, indicaciones para el cliente y si es obligatorio.
3. **El cliente carga.** En cada tarjeta ve para qué sirve el documento, «¿Cómo lo obtengo?»
   (pasos, enlaces oficiales y consejos del catálogo `src/lib/documentos/catalogo.ts`) y un botón
   grande para tomar una foto o elegir archivos (varios a la vez, con barra de avance).
4. **La base cambia el estado.** Al registrar un archivo, un trigger pasa el documento a
   «cargado» y crea una notificación para cada administrador (campana del panel, con enlace a la
   ficha). El cliente nunca cambia estados.
5. **El equipo revisa.** Aprobar, rechazar con motivo (el cliente lo ve en su tarjeta), deshacer la
   revisión, cargar archivos en nombre del cliente o quitar el requisito. El contador rojo
   «Documentos» del menú muestra los documentos cargados sin revisar.

## Estados

| Estado      | El cliente ve    | El equipo ve | Qué significa                                         |
| ----------- | ---------------- | ------------ | ----------------------------------------------------- |
| `pendiente` | Por cargar       | Pendiente    | Aún no hay archivos.                                  |
| `cargado`   | En revisión      | Por revisar  | Hay archivos y el equipo debe revisarlos.             |
| `aprobado`  | Aprobado         | Aprobado     | Correcto. El cliente ya no puede cambiarlo.           |
| `rechazado` | Cárgalo de nuevo | Rechazado    | Tiene un motivo; al volver a cargar pasa a «cargado». |

Si el cliente borra todos los archivos de un documento «cargado», vuelve a «pendiente».

## Seguridad

- Bucket privado `documentos-clientes` (PDF, JPG, PNG, WEBP y HEIC; 15 MB por archivo). Ruta
  `{cliente}/{documento}/{archivo}.{ext}`, que decide siempre el servidor.
- Carga: la Server Action valida sesión, consentimiento de datos (Ley 1581), tipo y tamaño, y
  entrega una URL firmada de subida; el navegador sube directo a Storage; otra acción comprueba
  que el archivo llegó y lo registra. Si el registro falla, el archivo se borra.
- RLS: el cliente ve solo lo suyo, carga solo en sus documentos no aprobados y borra sus archivos
  mientras no estén aprobados. El equipo (rol `admin`) ve y gestiona todo. Las mismas reglas
  aplican a `storage.objects`.
- Ver y descargar pasa por `/documentos/clientes/[archivoId]` (equipo o cliente dueño), que
  redirige a una URL firmada de 60 segundos. Nunca se entrega la ruta interna al navegador.
- Pruebas: `supabase/tests/documentos.test.ts` (tablas, triggers, notificación y Storage) y
  `src/lib/documentos/*.test.ts` (lista automática, archivos, estados y catálogo).

## Puesta en marcha

Aplica la migración `supabase/migrations/20261215110000_documentos_cliente.sql` (crea las tablas,
los triggers, el bucket y las políticas). Mientras no esté aplicada, el panel muestra «Falta
aplicar la migración…», el portal indica que la carga aún no está habilitada y el contador queda
en 0.

## Instructivo para el cliente (lo que ve en el portal)

1. **Revisa la lista.** Cada tarjeta es un documento. Empieza por los que dicen «Por cargar» o
   «Cárgalo de nuevo».
2. **Consigue el documento.** Toca «¿Cómo lo obtengo?»: ahí están los pasos y los enlaces a las
   páginas oficiales.
3. **Tómale una foto o elige el archivo.** «Tomar foto» abre la cámara del celular; «Elegir foto o
   PDF» abre la galería o los archivos. Si tiene varias páginas o dos caras, carga todo en la misma
   tarjeta.
4. **Espera a que termine.** La barra llega al 100 %, el archivo aparece en la tarjeta y el
   documento pasa a «En revisión».
5. **Consulta el resultado.** «Aprobado»: listo. «Cárgalo de nuevo»: lee el motivo, corrige y
   vuelve a cargarlo.

Consejos de foto: buena luz y sin flash, documento sobre una superficie oscura, foto desde arriba,
las cuatro esquinas visibles, una foto por página y revisar que se lea. Para varias páginas:
«Escanear documentos» en la app Notas (iPhone) o «Escanear» en Google Drive (Android), y cargar el
PDF. Los PDF no deben tener contraseña.

## Enlaces oficiales del catálogo

| Documento            | Enlace                                                                    |
| -------------------- | ------------------------------------------------------------------------- |
| REDAM                | https://carpetaciudadana.and.gov.co y https://www.redam.gov.co            |
| Tradición y libertad | https://certificados.supernotariado.gov.co                                |
| Vehículo             | https://www.runt.gov.co/actores/ciudadano/consulta-de-vehiculos-por-placa |
| Procesos judiciales  | https://consultaprocesos.ramajudicial.gov.co                              |

Las centrales de riesgo (DataCrédito Experian, TransUnion) se nombran sin enlace. Revisa los
enlaces de vez en cuando: si una entidad cambia su sitio, actualiza `catalogo.ts` (la prueba exige
que todos sean `https://…gov.co`).

## Pendiente

- Avisar al cliente (correo o WhatsApp) cuando se le pide un documento o se le rechaza uno. Hoy lo
  ve al entrar al portal.
- Generar la lista automáticamente al guardar la matriz (hoy es un botón en la ficha).
