import { beforeAll, describe, expect, it } from "vitest";

import { crearBaseDePruebas } from "./entorno-supabase";

type Entorno = Awaited<ReturnType<typeof crearBaseDePruebas>>;
type ConId = { id: string };

let e: Entorno;
let adminId: string;
let anaId: string;
let clienteAnaId: string;
let clienteBetoId: string;
let planAnaId: string;
let planBetoId: string;

const PLAN = {
  fecha_ingreso: "2026-03-10",
  valor_contrato: 3500000,
  cuota_inicial: 500000,
  numero_cuotas: 3,
  valor_cuota: 1000000,
  valor_ultima_cuota: null,
  primer_vencimiento: "2026-04-05",
  dia_pago: 5,
  notas: "Plan de prueba",
};

const CUOTAS = [
  { orden: 0, etiqueta: "Inicial", vencimiento: "2026-03-10", valor: 500000 },
  { orden: 1, etiqueta: "1/3", vencimiento: "2026-04-05", valor: 1000000 },
  { orden: 2, etiqueta: "2/3", vencimiento: "2026-05-05", valor: 1000000 },
  {
    orden: 3,
    etiqueta: "3/3",
    vencimiento: "2026-06-05",
    valor: 1000000,
    concepto: "honorarios",
    nota: "Se corre un mes por acuerdo",
  },
];

async function crearCliente(email: string, nombre: string): Promise<{ uid: string; id: string }> {
  const [usuario] = await e.consultar<ConId>(
    `insert into auth.users (email, email_confirmed_at, raw_user_meta_data, raw_app_meta_data)
     values ($1, now(), $2, '{"provider":"google"}') returning id`,
    [email, JSON.stringify({ full_name: nombre, email_verified: true })],
  );
  const [cliente] = await e.consultar<ConId>(
    "select id from public.clientes where perfil_id = $1",
    [usuario!.id],
  );
  return { uid: usuario!.id, id: cliente!.id };
}

async function guardarPlan(clienteId: string, plan: unknown, cuotas: unknown) {
  const [fila] = await e.como(adminId, () =>
    e.consultar<{ id: string }>("select public.guardar_plan_pagos($1, $2, $3) as id", [
      clienteId,
      plan === null ? null : JSON.stringify(plan),
      cuotas === null ? null : JSON.stringify(cuotas),
    ]),
  );
  return fila!.id;
}

beforeAll(async () => {
  e = await crearBaseDePruebas();

  const [admin] = await e.consultar<ConId>(
    `insert into auth.users (email, email_confirmed_at, raw_app_meta_data)
     values ('equipo@ie.co', now(), '{"provider":"email"}') returning id`,
  );
  adminId = admin!.id;
  await e.consultar("update public.perfiles set rol = 'admin' where id = $1", [adminId]);

  const ana = await crearCliente("ana@gmail.com", "Ana Prueba");
  anaId = ana.uid;
  clienteAnaId = ana.id;
  clienteBetoId = (await crearCliente("beto@gmail.com", "Beto Prueba")).id;
});

describe("guardar_plan_pagos", () => {
  it("el equipo crea el plan con su programación en una sola operación", async () => {
    planAnaId = await guardarPlan(clienteAnaId, PLAN, CUOTAS);
    const [plan] = await e.consultar<{ estado: string; actualizado_por: string; total: string }>(
      `select p.estado, p.actualizado_por,
         (select sum(valor) from public.pagos_cuotas where plan_id = p.id)::text as total
       from public.pagos_planes p where p.id = $1`,
      [planAnaId],
    );
    expect(plan).toEqual({ estado: "activo", actualizado_por: adminId, total: "3500000.00" });
    const [cuota] = await e.consultar<{ concepto: string; nota: string | null }>(
      "select concepto, nota from public.pagos_cuotas where plan_id = $1 and orden = 1",
      [planAnaId],
    );
    expect(cuota).toEqual({ concepto: "honorarios", nota: null });
  });

  it("actualiza el plan sin tocar las cuotas, y reemplaza las cuotas sin tocar el plan", async () => {
    const mismoId = await guardarPlan(clienteAnaId, { ...PLAN, notas: "Cambio" }, null);
    expect(mismoId).toBe(planAnaId);
    expect(
      await e.consultar("select id from public.pagos_cuotas where plan_id = $1", [planAnaId]),
    ).toHaveLength(4);

    await guardarPlan(clienteAnaId, null, [
      ...CUOTAS.slice(0, 3),
      { orden: 3, etiqueta: "Abono 1/2", vencimiento: "2026-06-05", valor: 500000 },
      { orden: 4, etiqueta: "Abono 2/2", vencimiento: "2026-07-05", valor: 500000 },
    ]);
    const [plan] = await e.consultar<{ notas: string; cuotas: number }>(
      `select notas, (select count(*)::int from public.pagos_cuotas where plan_id = $1) as cuotas
       from public.pagos_planes where id = $1`,
      [planAnaId],
    );
    expect(plan).toEqual({ notas: "Cambio", cuotas: 5 });
  });

  it("rechaza cuotas sin plan, órdenes repetidos y valores no positivos", async () => {
    await expect(guardarPlan(clienteBetoId, null, CUOTAS)).rejects.toThrow(/no tiene plan/);
    await expect(
      guardarPlan(clienteAnaId, null, [CUOTAS[0], { ...CUOTAS[1], orden: 0 }]),
    ).rejects.toThrow();
    await expect(guardarPlan(clienteAnaId, null, [{ ...CUOTAS[1], valor: 0 }])).rejects.toThrow();
    // La operación es atómica: la programación anterior sigue completa.
    expect(
      await e.consultar("select id from public.pagos_cuotas where plan_id = $1", [planAnaId]),
    ).toHaveLength(5);
  });

  it("un cliente no puede guardar planes", async () => {
    await expect(
      e.como(anaId, () =>
        e.consultar("select public.guardar_plan_pagos($1, $2, null)", [
          clienteAnaId,
          JSON.stringify(PLAN),
        ]),
      ),
    ).rejects.toThrow(/Solo el equipo/);
  });
});

describe("pagos recibidos y caja", () => {
  let pagoId: string;

  it("registrar un pago crea su ingreso en la caja", async () => {
    const [pago] = await e.como(adminId, () =>
      e.consultar<ConId>(
        `insert into public.pagos_recibidos (cliente_id, plan_id, fecha, valor, medio, registrado_por)
         values ($1, $2, '2026-03-10', 500000, 'nequi', $3) returning id`,
        [clienteAnaId, planAnaId, adminId],
      ),
    );
    pagoId = pago!.id;
    const [movimiento] = await e.consultar<{
      tipo: string;
      valor: string;
      fecha: string;
      concepto: string;
      categoria: string;
    }>(
      "select tipo, valor::text, fecha::text, concepto, categoria from public.caja_movimientos where pago_id = $1",
      [pagoId],
    );
    expect(movimiento).toEqual({
      tipo: "ingreso",
      valor: "500000.00",
      fecha: "2026-03-10",
      concepto: "Pago de honorarios · Ana Prueba",
      categoria: "Cuota",
    });
  });

  it("corregir el pago corrige su ingreso", async () => {
    await e.como(adminId, () =>
      e.consultar(
        "update public.pagos_recibidos set valor = 600000, fecha = '2026-03-11' where id = $1",
        [pagoId],
      ),
    );
    const [movimiento] = await e.consultar<{ valor: string; fecha: string }>(
      "select valor::text, fecha::text from public.caja_movimientos where pago_id = $1",
      [pagoId],
    );
    expect(movimiento).toEqual({ valor: "600000.00", fecha: "2026-03-11" });
  });

  it("borrar el pago borra su ingreso", async () => {
    await e.como(adminId, () =>
      e.consultar("delete from public.pagos_recibidos where id = $1", [pagoId]),
    );
    expect(
      await e.consultar("select id from public.caja_movimientos where pago_id = $1", [pagoId]),
    ).toHaveLength(0);
  });

  it("un pago no puede apuntar al plan de otro cliente", async () => {
    planBetoId = await guardarPlan(clienteBetoId, PLAN, CUOTAS);
    await expect(
      e.como(adminId, () =>
        e.consultar(
          `insert into public.pagos_recibidos (cliente_id, plan_id, fecha, valor)
           values ($1, $2, '2026-04-01', 100000)`,
          [clienteAnaId, planBetoId],
        ),
      ),
    ).rejects.toThrow();
  });

  it("un plan con pagos no se puede borrar", async () => {
    await e.como(adminId, () =>
      e.consultar(
        `insert into public.pagos_recibidos (cliente_id, plan_id, fecha, valor)
         values ($1, $2, '2026-04-05', 1000000)`,
        [clienteAnaId, planAnaId],
      ),
    );
    await expect(
      e.como(adminId, () =>
        e.consultar("delete from public.pagos_planes where id = $1", [planAnaId]),
      ),
    ).rejects.toThrow();
  });

  it("el equipo registra gastos e ingresos manuales; el valor siempre es positivo", async () => {
    await e.como(adminId, async () => {
      await e.consultar(
        `insert into public.caja_movimientos (fecha, concepto, categoria, tipo, valor)
         values ('2026-04-08', 'Pauta del mes', 'Pauta', 'gasto', 640000)`,
      );
      await expect(
        e.consultar(
          `insert into public.caja_movimientos (fecha, concepto, tipo, valor)
           values ('2026-04-08', 'Negativo', 'gasto', -10)`,
        ),
      ).rejects.toThrow();
    });
  });
});

describe("acceso del cliente", () => {
  it("lee su plan, sus cuotas, sus pagos y los medios de pago", async () => {
    await e.como(anaId, async () => {
      expect(await e.consultar("select id from public.pagos_planes")).toEqual([{ id: planAnaId }]);
      expect(await e.consultar("select id from public.pagos_cuotas")).toHaveLength(5);
      expect(await e.consultar("select id from public.pagos_recibidos")).toHaveLength(1);
      expect(await e.consultar("select dias_aviso from public.pagos_ajustes")).toEqual([
        { dias_aviso: 5 },
      ]);
    });
  });

  it("no ve la caja ni los datos de otros clientes", async () => {
    await e.como(anaId, async () => {
      expect(await e.consultar("select id from public.caja_movimientos")).toHaveLength(0);
      expect(
        await e.consultar("select id from public.pagos_planes where id = $1", [planBetoId]),
      ).toHaveLength(0);
      expect(
        await e.consultar("select id from public.pagos_cuotas where plan_id = $1", [planBetoId]),
      ).toHaveLength(0);
    });
  });

  it("no puede escribir pagos, cuotas, caja ni ajustes", async () => {
    await e.como(anaId, async () => {
      await expect(
        e.consultar(
          `insert into public.pagos_recibidos (cliente_id, plan_id, fecha, valor)
           values ($1, $2, '2026-04-05', 1)`,
          [clienteAnaId, planAnaId],
        ),
      ).rejects.toThrow();
      expect(
        await e.consultar("update public.pagos_cuotas set valor = 1 returning id"),
      ).toHaveLength(0);
      expect(
        await e.consultar("update public.pagos_ajustes set medios_pago = 'x' returning id"),
      ).toHaveLength(0);
      await expect(
        e.consultar(
          `insert into public.caja_movimientos (fecha, concepto, tipo, valor)
           values ('2026-04-08', 'x', 'ingreso', 1)`,
        ),
      ).rejects.toThrow();
      await expect(
        e.consultar("insert into storage.objects (bucket_id, name) values ('soportes-pago', $1)", [
          `${clienteAnaId}/soporte.pdf`,
        ]),
      ).rejects.toThrow();
    });
  });

  it("el equipo edita los medios de pago y sube soportes", async () => {
    await e.como(adminId, async () => {
      expect(
        await e.consultar(
          "update public.pagos_ajustes set medios_pago = 'Nequi del equipo' returning medios_pago",
        ),
      ).toEqual([{ medios_pago: "Nequi del equipo" }]);
      await expect(
        e.consultar("insert into public.pagos_ajustes (id) values (true)"),
      ).rejects.toThrow();
      await e.consultar(
        "insert into storage.objects (bucket_id, name) values ('soportes-pago', $1)",
        [`${clienteAnaId}/soporte.pdf`],
      );
    });
  });

  it("el rol anónimo no tiene acceso", async () => {
    await e.comoAnonimo(async () => {
      await expect(e.consultar("select id from public.pagos_planes")).rejects.toThrow();
      await expect(e.consultar("select id from public.caja_movimientos")).rejects.toThrow();
      await expect(e.consultar("select id from public.pagos_ajustes")).rejects.toThrow();
    });
  });
});

describe("borrado del cliente", () => {
  it("se lleva el plan, las cuotas y los pagos, pero el ingreso queda en la caja", async () => {
    const antes = await e.consultar<ConId>(
      `select m.id from public.caja_movimientos m
       join public.pagos_recibidos p on p.id = m.pago_id where p.cliente_id = $1`,
      [clienteAnaId],
    );
    expect(antes).toHaveLength(1);

    await e.consultar("delete from public.clientes where id = $1", [clienteAnaId]);

    expect(
      await e.consultar("select id from public.pagos_planes where id = $1", [planAnaId]),
    ).toHaveLength(0);
    expect(
      await e.consultar("select id from public.pagos_cuotas where plan_id = $1", [planAnaId]),
    ).toHaveLength(0);
    expect(
      await e.consultar("select id from public.pagos_recibidos where cliente_id = $1", [
        clienteAnaId,
      ]),
    ).toHaveLength(0);
    expect(
      await e.consultar<{ pago_id: string | null }>(
        "select pago_id from public.caja_movimientos where id = $1",
        [antes[0]!.id],
      ),
    ).toEqual([{ pago_id: null }]);
  });
});

describe("nombres de las llaves foráneas", () => {
  it("coinciden con las pistas de relación que usa la capa de datos", async () => {
    // src/lib/datos/pagos.ts embebe con `tabla!nombre_fkey(...)`: si cambian, PostgREST falla.
    const filas = await e.consultar<{ conname: string }>(
      `select conname from pg_constraint
       where contype = 'f' and conrelid in (
         'public.pagos_planes'::regclass, 'public.pagos_recibidos'::regclass,
         'public.caja_movimientos'::regclass
       )`,
    );
    expect(filas.map((fila) => fila.conname)).toEqual(
      expect.arrayContaining([
        "pagos_planes_cliente_id_fkey",
        "pagos_planes_actualizado_por_fkey",
        "pagos_recibidos_plan_id_cliente_id_fkey",
        "pagos_recibidos_registrado_por_fkey",
        "caja_movimientos_pago_id_fkey",
      ]),
    );
  });
});
