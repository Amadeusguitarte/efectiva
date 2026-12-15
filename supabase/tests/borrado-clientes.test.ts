import { beforeAll, describe, expect, it } from "vitest";

import { crearBaseDePruebas } from "./entorno-supabase";

type Entorno = Awaited<ReturnType<typeof crearBaseDePruebas>>;
type ConId = { id: string };

/** Primera fila de una consulta (falla la prueba si no hay ninguna). */
function primera<T>(filas: T[]): T {
  expect(filas.length).toBeGreaterThan(0);
  return filas[0]!;
}

let e: Entorno;
let adminId: string;

async function crearUsuario(email: string, proveedor: "google" | "email", nombre: string) {
  const [usuario] = await e.consultar<ConId>(
    `insert into auth.users (email, email_confirmed_at, raw_user_meta_data, raw_app_meta_data)
     values ($1, now(), $2, $3) returning id`,
    [
      email,
      JSON.stringify({ full_name: nombre, email_verified: true }),
      JSON.stringify({ provider: proveedor }),
    ],
  );
  return usuario!.id;
}

/** Cliente que entró con Google (tiene cuenta del portal) y un expediente con datos. */
async function crearClienteConDatos(email: string, nombre: string) {
  const uid = await crearUsuario(email, "google", nombre);
  const [cliente] = await e.consultar<ConId>(
    "select id from public.clientes where perfil_id = $1",
    [uid],
  );
  const clienteId = cliente!.id;

  await e.consultar(
    `insert into public.documentos_requeridos (cliente_id, tipo, nombre) values
       ($1, 'cedula', 'Cédula'), ($1, 'redam', 'Certificado del REDAM')`,
    [clienteId],
  );
  const [plan] = await e.como(adminId, () =>
    e.consultar<ConId>("select public.guardar_plan_pagos($1, $2, $3) as id", [
      clienteId,
      JSON.stringify({
        fecha_ingreso: "2026-12-01",
        valor_contrato: 1000000,
        cuota_inicial: null,
        numero_cuotas: 2,
        valor_cuota: 500000,
        valor_ultima_cuota: null,
        primer_vencimiento: "2027-01-01",
        dia_pago: 1,
        notas: null,
      }),
      JSON.stringify([
        { orden: 1, etiqueta: "1/2", vencimiento: "2027-01-01", valor: 500000 },
        { orden: 2, etiqueta: "2/2", vencimiento: "2027-02-01", valor: 500000 },
      ]),
    ]),
  );
  await e.como(adminId, () =>
    e.consultar(
      `insert into public.pagos_recibidos (cliente_id, plan_id, fecha, valor, registrado_por)
       values ($1, $2, '2026-12-10', 500000, $3)`,
      [clienteId, plan!.id, adminId],
    ),
  );
  await e.consultar(
    "insert into public.crm_notificaciones (perfil_id, titulo, enlace) values ($1, 'Aviso', $2)",
    [adminId, `/admin/clientes/${clienteId}`],
  );
  return { uid, clienteId };
}

const borrar = (uid: string, clienteId: string, motivo: string | null) =>
  e.como(uid, () =>
    e.consultar<{ id: string }>("select public.borrar_cliente($1, $2) as id", [clienteId, motivo]),
  );

beforeAll(async () => {
  e = await crearBaseDePruebas();
  adminId = await crearUsuario("equipo@ie.co", "email", "Laura Equipo");
  await e.consultar("update public.perfiles set rol = 'admin' where id = $1", [adminId]);
});

describe("borrar_cliente", () => {
  it("solo el equipo puede borrar, y no queda rastro en el historial si se niega", async () => {
    const { uid, clienteId } = await crearClienteConDatos("ana@gmail.com", "Ana Prueba");
    await expect(borrar(uid, clienteId, "Me quiero borrar")).rejects.toThrow(/Solo el equipo/);
    await expect(
      e.comoAnonimo(() =>
        e.consultar("select public.borrar_cliente($1, 'Motivo largo')", [clienteId]),
      ),
    ).rejects.toThrow();
    const { total } = primera(
      await e.consultar<{ total: number }>(
        "select count(*)::int as total from public.clientes_borrados",
      ),
    );
    expect(total).toBe(0);
  });

  it("exige un motivo y un cliente que exista", async () => {
    const { id } = primera(
      await e.consultar<ConId>(
        "insert into public.clientes (nombre_completo, email) values ('Sin Motivo', 'sm@x.co') returning id",
      ),
    );
    await expect(borrar(adminId, id, "  ")).rejects.toThrow(/motivo/);
    await expect(borrar(adminId, id, null)).rejects.toThrow(/motivo/);
    await expect(
      borrar(adminId, "00000000-0000-4000-8000-000000000000", "Cliente duplicado"),
    ).rejects.toThrow(/no existe/);
  });

  it("borra el expediente y la cuenta del portal, conserva la caja y deja el historial", async () => {
    const { uid, clienteId } = await crearClienteConDatos("beto@gmail.com", "Beto Prueba");

    const { id: historialId } = primera(
      await borrar(adminId, clienteId, "Cliente duplicado por error"),
    );
    expect(historialId).toMatch(/^[0-9a-f-]{36}$/);

    for (const tabla of [
      "clientes",
      "propuestas",
      "documentos_requeridos",
      "pagos_planes",
      "pagos_recibidos",
    ]) {
      const columna = tabla === "clientes" ? "id" : "cliente_id";
      const filas = await e.consultar(`select 1 from public.${tabla} where ${columna} = $1`, [
        clienteId,
      ]);
      expect(filas, tabla).toHaveLength(0);
    }
    expect(await e.consultar("select 1 from auth.users where id = $1", [uid])).toHaveLength(0);
    expect(await e.consultar("select 1 from public.perfiles where id = $1", [uid])).toHaveLength(0);
    expect(
      await e.consultar("select 1 from public.crm_notificaciones where enlace like $1", [
        `%${clienteId}%`,
      ]),
    ).toHaveLength(0);

    // El dinero que entró sigue en el flujo de caja, sin vínculo con el pago borrado.
    const caja = await e.consultar<{ valor: string; pago_id: string | null }>(
      "select valor, pago_id from public.caja_movimientos where concepto like '%Beto Prueba%'",
    );
    expect(caja).toHaveLength(1);
    expect(Number(caja[0]!.valor)).toBe(500000);
    expect(caja[0]!.pago_id).toBeNull();

    const [historial] = await e.consultar<{
      cliente_id: string;
      nombre_completo: string;
      email: string;
      motivo: string;
      borrado_por: string;
      borrado_por_nombre: string;
      resumen: Record<string, unknown>;
    }>("select * from public.clientes_borrados where id = $1", [historialId]);
    expect(historial).toMatchObject({
      cliente_id: clienteId,
      nombre_completo: "Beto Prueba",
      email: "beto@gmail.com",
      motivo: "Cliente duplicado por error",
      borrado_por: adminId,
      borrado_por_nombre: "Laura Equipo",
    });
    expect(historial!.resumen).toMatchObject({
      estado_propuesta: "pendiente",
      // Los 10 de la lista base (se crean con el expediente) más los 2 pedidos en la prueba.
      documentos: 12,
      pagos: 1,
      total_pagado: 500000,
      tenia_cuenta: true,
      cuenta_eliminada: true,
    });
  });

  it("nunca borra la cuenta de alguien del equipo vinculada a un expediente", async () => {
    const colegaId = await crearUsuario("colega@ie.co", "email", "Colega");
    await e.consultar("update public.perfiles set rol = 'admin' where id = $1", [colegaId]);
    const { id } = primera(
      await e.consultar<ConId>(
        `insert into public.clientes (nombre_completo, email, perfil_id)
       values ('Colega como cliente', 'colega@ie.co', $1) returning id`,
        [colegaId],
      ),
    );
    const { id: historialId } = primera(await borrar(adminId, id, "Prueba interna del equipo"));
    expect(await e.consultar("select 1 from auth.users where id = $1", [colegaId])).toHaveLength(1);
    const { resumen } = primera(
      await e.consultar<{ resumen: Record<string, unknown> }>(
        "select resumen from public.clientes_borrados where id = $1",
        [historialId],
      ),
    );
    expect(resumen).toMatchObject({ tenia_cuenta: true, cuenta_eliminada: false });
  });

  it("el historial solo lo lee el equipo y nadie lo escribe directamente", async () => {
    const uid = await crearUsuario("carla@gmail.com", "google", "Carla Prueba");
    const comoAdmin = await e.como(adminId, () =>
      e.consultar("select id from public.clientes_borrados"),
    );
    expect(comoAdmin.length).toBeGreaterThan(0);
    expect(
      await e.como(uid, () => e.consultar("select id from public.clientes_borrados")),
    ).toHaveLength(0);
    await expect(
      e.como(adminId, () =>
        e.consultar(
          `insert into public.clientes_borrados (cliente_id, nombre_completo, motivo)
           values (gen_random_uuid(), 'Falso', 'Inventado')`,
        ),
      ),
    ).rejects.toThrow();
    await expect(
      e.como(adminId, () => e.consultar("delete from public.clientes_borrados")),
    ).rejects.toThrow();
  });
});
