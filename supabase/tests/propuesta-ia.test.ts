import { beforeAll, describe, expect, it } from "vitest";

import { crearBaseDePruebas } from "./entorno-supabase";

type Entorno = Awaited<ReturnType<typeof crearBaseDePruebas>>;
type ConId = { id: string };

let e: Entorno;
let adminId: string;
let anaId: string;
let clienteAnaId: string;

beforeAll(async () => {
  e = await crearBaseDePruebas();

  const [admin] = await e.consultar<ConId>(
    `insert into auth.users (email, email_confirmed_at, raw_app_meta_data)
     values ('equipo@ie.co', now(), '{"provider":"email"}') returning id`,
  );
  adminId = admin!.id;
  await e.consultar("update public.perfiles set rol = 'admin' where id = $1", [adminId]);

  const [ana] = await e.consultar<ConId>(
    `insert into auth.users (email, email_confirmed_at, raw_user_meta_data, raw_app_meta_data)
     values ('ana@gmail.com', now(), '{"full_name":"Ana Pérez","email_verified":true}', '{"provider":"google"}')
     returning id`,
  );
  anaId = ana!.id;
  const [cliente] = await e.consultar<ConId>(
    "select id from public.clientes where perfil_id = $1",
    [anaId],
  );
  clienteAnaId = cliente!.id;
});

describe("ajustes de la propuesta", () => {
  it("existe la fila 'propuesta', activa y sin prompt", async () => {
    const [fila] = await e.consultar<{ valor: Record<string, unknown> }>(
      "select valor from public.crm_ajustes where clave = 'propuesta'",
    );
    expect(fila?.valor).toEqual({ activo: true });
  });

  it("el equipo guarda el prompt; un cliente no lo ve", async () => {
    await e.como(adminId, () =>
      e.consultar(
        `update public.crm_ajustes set valor = '{"activo":true,"prompt":"Prompt de prueba"}'::jsonb
         where clave = 'propuesta'`,
      ),
    );
    await e.como(anaId, async () => {
      expect(
        await e.consultar("select clave from public.crm_ajustes where clave = 'propuesta'"),
      ).toHaveLength(0);
    });
  });

  it("no admite claves desconocidas", async () => {
    await expect(
      e.consultar("insert into public.crm_ajustes (clave) values ('otra')"),
    ).rejects.toThrow(/crm_ajustes_clave_check/);
  });
});

describe("cuotas del centro de conciliación", () => {
  const diagnostico = {
    tipo_servicio: "liquidacion_patrimonial",
    porcentaje_honorarios: 5,
    cuotas_honorarios: 10,
    requiere_centro_conciliacion: true,
    descuento_centro_conciliacion: 0,
  };
  const guardar = (datos: unknown) =>
    e.como(adminId, () =>
      e.consultar("select * from public.guardar_diagnostico($1, $2::jsonb, '[]'::jsonb, null)", [
        clienteAnaId,
        JSON.stringify(datos),
      ]),
    );
  const cuotasCentro = async () => {
    const [fila] = await e.consultar<{ cuotas_centro_conciliacion: number }>(
      "select cuotas_centro_conciliacion from public.diagnosticos where cliente_id = $1",
      [clienteAnaId],
    );
    return fila?.cuotas_centro_conciliacion;
  };

  it("guardar_diagnostico persiste el número de pagos del centro (1 por defecto)", async () => {
    await guardar(diagnostico);
    expect(await cuotasCentro()).toBe(1);
    await guardar({ ...diagnostico, cuotas_centro_conciliacion: 2 });
    expect(await cuotasCentro()).toBe(2);
  });

  it("rechaza valores fuera de 1 a 24", async () => {
    await expect(guardar({ ...diagnostico, cuotas_centro_conciliacion: 0 })).rejects.toThrow(
      /cuotas_centro_conciliacion/,
    );
    await expect(guardar({ ...diagnostico, cuotas_centro_conciliacion: 25 })).rejects.toThrow(
      /cuotas_centro_conciliacion/,
    );
  });
});

describe("reservar_redaccion_ia", () => {
  const reservar = (uid: string) =>
    e.como(uid, async () => {
      const [fila] = await e.consultar<{ reservada: boolean }>(
        "select public.reservar_redaccion_ia($1, 'h1') as reservada",
        [clienteAnaId],
      );
      return fila?.reservada;
    });

  it("crea la redacción si no existe y la marca como en curso", async () => {
    expect(await reservar(adminId)).toBe(true);
    const [fila] = await e.consultar<{
      ia_estado: string;
      ia_huella: string;
      tratamiento: string;
      reciente: boolean;
    }>(
      `select ia_estado, ia_huella, tratamiento,
              ia_solicitada_at > now() - interval '1 minute' as reciente
       from public.propuesta_redacciones where cliente_id = $1`,
      [clienteAnaId],
    );
    expect(fila).toEqual({
      ia_estado: "redactando",
      ia_huella: "h1",
      tratamiento: "senor",
      reciente: true,
    });
  });

  it("no permite dos redacciones simultáneas", async () => {
    expect(await reservar(adminId)).toBe(false);
  });

  it("libera la reserva cuando la redacción termina o cuando quedó colgada", async () => {
    await e.como(adminId, () =>
      e.consultar(
        `update public.propuesta_redacciones
         set ia_estado = 'lista', ia_textos = '{"estado":"ok"}'::jsonb, ia_huella = 'abc',
             ia_redactada_at = now()
         where cliente_id = $1`,
        [clienteAnaId],
      ),
    );
    expect(await reservar(adminId)).toBe(true);

    await e.consultar(
      `update public.propuesta_redacciones set ia_solicitada_at = now() - interval '5 minutes'
       where cliente_id = $1`,
      [clienteAnaId],
    );
    expect(await reservar(adminId)).toBe(true);
  });

  it("solo el equipo puede reservar", async () => {
    await expect(reservar(anaId)).rejects.toThrow(/Solo el equipo/);
    await expect(
      e.comoAnonimo(() =>
        e.consultar("select public.reservar_redaccion_ia($1, 'h1')", [clienteAnaId]),
      ),
    ).rejects.toThrow();
  });

  it("valida el estado y el tamaño de los textos de la IA", async () => {
    await expect(
      e.consultar(
        "update public.propuesta_redacciones set ia_estado = 'otro' where cliente_id = $1",
        [clienteAnaId],
      ),
    ).rejects.toThrow(/ia_estado/);
    await expect(
      e.consultar(
        "update public.propuesta_redacciones set ia_textos = '[]'::jsonb where cliente_id = $1",
        [clienteAnaId],
      ),
    ).rejects.toThrow(/ia_textos/);
    await expect(
      e.consultar(
        "update public.propuesta_redacciones set analisis_acreencias = repeat('a', 8001) where cliente_id = $1",
        [clienteAnaId],
      ),
    ).rejects.toThrow(/analisis_acreencias/);
  });
});

describe("bucket de configuración (firma)", () => {
  it("es privado, solo imágenes y de máximo 1 MB", async () => {
    const [bucket] = await e.consultar<{
      public: boolean;
      file_size_limit: number;
      allowed_mime_types: string[];
    }>(
      "select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'configuracion'",
    );
    expect(bucket).toEqual({
      public: false,
      file_size_limit: 1048576,
      allowed_mime_types: ["image/png", "image/jpeg"],
    });
  });

  it("solo el equipo sube y lee la firma", async () => {
    await e.como(adminId, () =>
      e.consultar(
        "insert into storage.objects (bucket_id, name) values ('configuracion', 'firma/1.png')",
      ),
    );
    await e.como(anaId, async () => {
      expect(
        await e.consultar("select name from storage.objects where bucket_id = 'configuracion'"),
      ).toHaveLength(0);
      await expect(
        e.consultar(
          "insert into storage.objects (bucket_id, name) values ('configuracion', 'firma/2.png')",
        ),
      ).rejects.toThrow();
    });
    await e.como(adminId, async () => {
      expect(
        await e.consultar("select name from storage.objects where bucket_id = 'configuracion'"),
      ).toEqual([{ name: "firma/1.png" }]);
    });
  });
});
