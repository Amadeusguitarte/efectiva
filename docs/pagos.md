# Pagos de honorarios y flujo de caja

Reemplaza el libro de Excel «PROGRAMACIÓN PAGOS DE HONORARIOS». El equipo trabaja en el panel, en `/admin/pagos`, y el cliente ve su estado de cuenta en el portal, en `/portal/pagos`.

## Hojas del panel (pestañas)

Cada hoja tiene el diseño de dashboard de la matriz de diagnóstico:

- pestañas de carpeta;
- una franja azul oscura con los totales;
- tarjetas con cabecera azul;
- filas TOTAL en amarillo.

| Pestaña               | Ruta                         | Hoja del Excel                                        |
| --------------------- | ---------------------------- | ----------------------------------------------------- |
| Control de clientes   | `/admin/pagos`               | Control de clientes                                   |
| Programación de pagos | `/admin/pagos/programacion`  | Hoja1 (programación mensual con notas)                |
| Flujo de caja         | `/admin/pagos/caja`          | Flujo de Caja (con el selector de MES y AÑO)          |
| Detalle del cliente   | `/admin/pagos/clientes/<id>` | (no existía: plan, cuotas y pagos de un cliente)      |
| Medios de pago        | `/admin/pagos/ajustes`       | (no existía: texto que ve el cliente y días de aviso) |

### Control de clientes

- **Franja:** clientes activos, valor de los contratos (suma del total a pagar), total pagado y saldo pendiente, más los clientes en mora y lo vencido.
- **Tabla, una fila por plan:**
  - ingreso;
  - valor del contrato;
  - cuota inicial;
  - cuotas × valor, con la última cuota si es diferente;
  - total a pagar;
  - cuota actual (cuotas completas de las programadas);
  - total pagado;
  - saldo pendiente;
  - próximo pago, con los días para vencer;
  - estado.
- **Filtros:** por estado y búsqueda por nombre.
- **«Nuevo plan»** muestra los clientes que aún no tienen plan.

### Programación de pagos

Cuotas que vencen en el mes, de todos los clientes, con lo abonado, el saldo, el estado y la nota de cada una. La franja muestra lo programado, lo recaudado, lo que falta por cobrar y lo vencido del mes.

### Flujo de caja

Movimientos del mes con su saldo acumulado: fecha, concepto, detalle, tipo, ingreso, gasto, saldo y comprobante.

- La primera fila muestra el saldo que viene de los meses anteriores.
- La franja muestra INGRESOS, GASTOS y UTILIDAD DEL MES, y el saldo en caja al cierre.
- Debajo va el resumen de los doce meses del año, como tabla; cada mes abre su detalle.
- El formulario «Registrar ingreso o gasto» admite un comprobante en PDF o imagen.

### Detalle del cliente

- **Franja:** el estado de cuenta.
- **Programación de cuotas:** se lee y se edita como una hoja. Se puede cambiar fechas, valores y notas, agregar abonos o cuotas del centro de conciliación y eliminar cuotas, para reprogramar o pactar un acuerdo de pago.
- **Pagos recibidos:** con su soporte y la opción de eliminarlos.
- **«Registrar pago»:** sugiere el saldo de la próxima cuota.
- **«Plan de pagos»:** los datos del plan.
- **Plan nuevo:** si el cliente tiene matriz con honorarios, el formulario se prellena con ellos (valor, número de cuotas y valor de la cuota). La matriz solo se lee; no se modifica.

La ficha del cliente (`/admin/clientes/<id>`) muestra un resumen de los pagos con enlace a este detalle. En el menú lateral, el contador rojo de **Pagos** cuenta las cuotas vencidas sin pagar de los planes activos.

## Portal del cliente

- **`/portal/pagos`** muestra:
  - el estado (Al día, Próximo a vencer, En mora o Pagado);
  - el total, lo pagado, el saldo y el avance;
  - el próximo pago;
  - las cuotas: tarjetas en el celular y tabla en pantallas anchas;
  - los pagos recibidos;
  - los medios de pago, con un botón para enviar el soporte por WhatsApp.
- **«Mi proceso»** (`/portal`) muestra la tarjeta «Próximo pago» si el cliente tiene plan.
- El cliente no ve las notas internas, los soportes ni el flujo de caja.
- Sin la autorización de datos vigente, `/portal/pagos` vuelve a «Mi proceso».

## Reglas de cálculo

Funciones puras con pruebas en `src/lib/pagos/`. Las fechas son «AAAA-MM-DD» y «hoy» se calcula en Bogotá.

- **Programación** (`generarCuotas`):
  - La cuota inicial, si la hay, vence el día de ingreso.
  - Las demás cuotas vencen una por mes desde la primera fecha, el día de pago. En los meses más cortos vencen el último día.
  - La «última cuota diferente» reemplaza el valor de la última cuota.
- **Aplicación de pagos** (`aplicarPagos`): cada pago completa primero la cuota más antigua pendiente. Lo pagado de más queda como saldo a favor.
- **Estado de cada cuota:** pagada, abono parcial, pendiente o vencida (vence antes de hoy sin estar pagada).
- **Estado de cuenta** (`resumirCuenta`):
  - Cancelado, si el plan está cancelado.
  - Pagado, si el plan está marcado como pagado o su saldo es cero.
  - En mora, si alguna cuota está vencida.
  - Próximo a vencer, si a la próxima cuota le faltan los días de aviso o menos (5 por defecto; se cambia en «Medios de pago y avisos»).
  - Al día, en los demás casos.
- **Flujo de caja** (`flujoDeCaja`): el saldo acumulado recorre todos los movimientos en orden de fecha y de registro. Utilidad = ingresos − gastos.

## Datos y seguridad

Todo está en la migración `supabase/migrations/20261215120000_pagos_honorarios.sql`, con pruebas en `supabase/tests/pagos.test.ts`.

- `pagos_planes`: un plan por cliente.
- `pagos_cuotas`: la programación.
- `pagos_recibidos`: los pagos, con su soporte en el bucket privado `soportes-pago`.
- `caja_movimientos`: el flujo de caja.
- `pagos_ajustes`: una sola fila, con los medios de pago y los días de aviso.
- `guardar_plan_pagos(cliente, plan, cuotas)`: guarda el plan y reemplaza la programación en una sola operación. Solo la puede usar el equipo.

Comportamiento con la caja y los borrados:

- **Ingreso automático:** cada pago registrado crea su ingreso en la caja en la misma operación (por un trigger), con la categoría «Cuota». Si se edita la fecha o el valor del pago, el ingreso se actualiza.
- **Borrar un pago** borra también su ingreso y su soporte. Ese ingreso no se puede borrar desde la caja.
- **Borrar un cliente** borra su plan, sus cuotas y sus pagos. Los ingresos que ya entraron a la caja se conservan, sin el vínculo al pago.
- **Un plan con pagos no se puede eliminar:** se marca como «Cancelado».

Permisos (RLS):

- El cliente lee solo su plan, sus cuotas, sus pagos y el texto de medios de pago.
- El equipo lee y escribe todo.
- La caja y los soportes son solo del equipo.
- Los soportes se abren con URLs firmadas de 60 segundos, en `/documentos/pagos/<id>` y `/documentos/caja/<id>`.

Si la migración no está aplicada, el panel y el portal muestran un aviso («Falta aplicar la migración…») en lugar de fallar, y el contador del menú queda en 0.

## Puesta en marcha

1. Aplica la migración en Supabase, con el SQL Editor o con `supabase db push`.
2. En «Pagos → Medios de pago y avisos», escribe los medios de pago tal como debe leerlos el cliente: cuentas, a nombre de quién y a dónde enviar el soporte. El sistema no trae cuentas precargadas.
3. Crea los planes, desde «Nuevo plan» o desde la ficha de cada cliente.
4. Opcional: importa el Excel (ver abajo).

## Importar el Excel

Existe un borrador de script, `importar-pagos.py`, que se dejó fuera del repositorio. Lee las hojas «Control de clientes» y «Flujo de Caja» y genera un SQL para revisar antes de ejecutarlo. Por cada fila del Excel:

- busca al cliente por nombre;
- crea su plan con `guardar_plan_pagos`;
- registra como pagos las «cuotas actuales» ya pagadas;
- pasa a la caja los movimientos que no son cuotas.

No se ejecutó. Antes de usarlo, revisa que los nombres del Excel coincidan con los clientes de la plataforma.

## Diferencias con el Excel (decisiones)

- **Total pagado:** en el Excel es «cuota actual × valor de la cuota (+ cuota inicial)», escrito a mano. Aquí es la suma de los pagos registrados, y la cuota actual es el número de cuotas completas.
- **Estado y próximo pago:** en el Excel se escribían a mano. Aquí se calculan con las fechas y los pagos.
- **Clientes activos:** el Excel contaba todas las filas. Aquí no se cuentan los planes cancelados.
- **Utilidad:** el Excel sumaba los ingresos y los gastos (con los gastos en negativo). Aquí es ingresos − gastos, con los valores siempre positivos.
- **Última cuota diferente:** el Excel no la incluía en el total a pagar. Aquí sí, y el panel avisa si la programación no cuadra con el valor del contrato.
- **Resumen anual:** va en tabla, no en gráfico. Son pocas cifras y se leen exactas.

## Archivos

- **Lógica:**
  - `src/lib/pagos/` (`calculo.ts`, `fechas.ts`, `catalogos.ts`, `descarga-soporte.ts`);
  - `src/lib/validaciones/pagos.ts`;
  - `src/lib/datos/pagos.ts`.
- **Acciones:** `src/app/admin/pagos/acciones.ts`.
- **Páginas:** `src/app/admin/pagos/**`, `src/app/portal/pagos/page.tsx`, `src/app/documentos/{pagos,caja}/**`.
- **Componentes:** `src/components/pagos/` (el portal en `portal/`).
