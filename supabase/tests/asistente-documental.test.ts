import { beforeAll, describe, expect, it } from "vitest";

import { crearBaseDePruebas } from "./entorno-supabase";

type Entorno = Awaited<ReturnType<typeof crearBaseDePruebas>>;
type ConId = { id: string };

let e: Entorno;
let adminId: string;
let abogadoId: string;
let anaId: string;
let luisId: string;
let clienteAnaId: string;
let clienteLuisId: string;

async function crearEquipo(email: string, rol: "admin" | "abogado") {
  const [usuario] = await e.consultar<ConId>(
    `insert into auth.users (email, email_confirmed_at, raw_app_meta_data)
     values ($1, now(), '{"provider":"email"}') returning id`,
    [email],
  );
  await e.consultar("update public.perfiles set rol = $2 where id = $1", [usuario!.id, rol]);
  return usuario!.id;
}

async function crearClienteGoogle(email: string, nombre: string) {
  const [usuario] = await e.consultar<ConId>(
    `insert into auth.users (email, email_confirmed_at, raw_user_meta_data, raw_app_meta_data)
     values ($1, now(), jsonb_build_object('full_name', $2::text, 'email_verified', true), '{"provider":"google"}')
     returning id`,
    [email, nombre],
  );
  const [cliente] = await e.consultar<ConId>(
    "select id from public.clientes where perfil_id = $1",
    [usuario!.id],
  );
  return { perfilId: usuario!.id, clienteId: cliente!.id };
}

async function documento(clienteId: string, tipo: string) {
  const [fila] = await e.consultar<ConId>(
    "select id from public.documentos_requeridos where cliente_id = $1 and tipo = $2",
    [clienteId, tipo],
  );
  return fila!.id;
}

async function estadoDe(documentoId: string) {
  const [fila] = await e.consultar<{ estado: string; respondido: boolean }>(
    `select estado::text, respondido_at is not null as respondido
     from public.documentos_requeridos where id = $1`,
    [documentoId],
  );
  return fila!;
}

function registrarArchivo(
  perfilId: string,
  clienteId: string,
  documentoId: string,
  archivo: string,
) {
  return e.como(perfilId, () =>
    e.consultar<ConId>(
      `insert into public.documentos_archivos (documento_id, cliente_id, ruta, nombre_original, tipo_mime, tamano)
       values ($1, $2, $3, $4, 'application/pdf', 1024) returning id`,
      [documentoId, clienteId, `${clienteId}/${documentoId}/${archivo}`, archivo],
    ),
  );
}

function responder(perfilId: string, documentoId: string, respuestas: unknown) {
  return e.como(perfilId, () =>
    e.consultar("select public.documento_guardar_respuestas($1, $2::jsonb)", [
      documentoId,
      JSON.stringify(respuestas),
    ]),
  );
}

async function avisosDelCliente(perfilId: string) {
  return e.como(perfilId, () =>
    e.consultar<{ titulo: string; cuerpo: string }>(
      "select titulo, cuerpo from public.portal_notificaciones order by id",
    ),
  );
}

async function avisosDelEquipo(perfilId: string) {
  return e.consultar<{ titulo: string; cuerpo: string }>(
    "select titulo, cuerpo from public.crm_notificaciones where perfil_id = $1 order by id",
    [perfilId],
  );
}

async function historial(documentoId: string) {
  return e.consultar<{ accion: string; detalle: string | null; autor_id: string | null }>(
    "select accion, detalle, autor_id from public.documentos_historial where documento_id = $1 order by id",
    [documentoId],
  );
}

beforeAll(async () => {
  e = await crearBaseDePruebas();
  adminId = await crearEquipo("equipo@ie.co", "admin");
  abogadoId = await crearEquipo("abogada@ie.co", "abogado");
  ({ perfilId: anaId, clienteId: clienteAnaId } = await crearClienteGoogle(
    "ana@gmail.com",
    "Ana Pérez",
  ));
  ({ perfilId: luisId, clienteId: clienteLuisId } = await crearClienteGoogle(
    "luis@gmail.com",
    "Luis Gómez",
  ));
});

describe("lista base", () => {
  it("todo expediente nuevo recibe los 10 documentos del proceso, una sola vez", async () => {
    const tipos = await e.consultar<{ tipo: string; origen: string }>(
      "select tipo, origen from public.documentos_requeridos where cliente_id = $1 order by orden",
      [clienteAnaId],
    );
    expect(tipos.map((t) => t.tipo)).toEqual([
      "cedula",
      "informe_causas",
      "datacredito",
      "relacion_bienes",
      "procesos_judiciales",
      "ingresos",
      "sociedad_conyugal",
      "obligaciones_alimentarias",
      "redam",
      "gastos_familiares",
    ]);
    expect(tipos.every((t) => t.origen === "automatico")).toBe(true);

    const [otra] = await e.como(adminId, () =>
      e.consultar<{ creados: number }>("select public.documentos_crear_lista_base($1) as creados", [
        clienteAnaId,
      ]),
    );
    expect(otra!.creados).toBe(0);
  });

  it("el cliente no puede crear la lista; el abogado sí", async () => {
    await expect(
      e.como(anaId, () =>
        e.consultar("select public.documentos_crear_lista_base($1)", [clienteAnaId]),
      ),
    ).rejects.toThrow(/Solo el equipo/);
    await e.como(abogadoId, () =>
      e.consultar("select public.documentos_crear_lista_base($1)", [clienteLuisId]),
    );
  });
});

describe("rol abogado", () => {
  it("ve expedientes y documentos, pero no el CRM ni las notas internas", async () => {
    const clientes = await e.como(abogadoId, () =>
      e.consultar<ConId>("select id from public.clientes"),
    );
    expect(clientes.length).toBeGreaterThanOrEqual(2);

    const documentos = await e.como(abogadoId, () =>
      e.consultar<ConId>("select id from public.documentos_requeridos"),
    );
    expect(documentos.length).toBeGreaterThanOrEqual(20);

    const ajustes = await e.como(abogadoId, () =>
      e.consultar("select clave from public.crm_ajustes"),
    );
    expect(ajustes).toHaveLength(0);
    const notas = await e.como(abogadoId, () =>
      e.consultar("select id from public.notas_internas"),
    );
    expect(notas).toHaveLength(0);
  });

  it("revisa (en revisión, aprobar) y pide documentos, pero no los borra ni edita expedientes", async () => {
    const cedula = await documento(clienteLuisId, "cedula");
    await registrarArchivo(luisId, clienteLuisId, cedula, "cedula.pdf");

    await e.como(abogadoId, () =>
      e.consultar("update public.documentos_requeridos set estado = 'en_revision' where id = $1", [
        cedula,
      ]),
    );
    expect((await estadoDe(cedula)).estado).toBe("en_revision");
    await e.como(abogadoId, () =>
      e.consultar("update public.documentos_requeridos set estado = 'aprobado' where id = $1", [
        cedula,
      ]),
    );
    const [revisado] = await e.consultar<{ revisado_por: string }>(
      "select revisado_por from public.documentos_requeridos where id = $1",
      [cedula],
    );
    expect(revisado!.revisado_por).toBe(abogadoId);

    const [extra] = await e.como(abogadoId, () =>
      e.consultar<ConId>(
        `insert into public.documentos_requeridos (cliente_id, tipo, nombre, instrucciones, origen, creado_por)
         values ($1, 'sociedad_liquidada', 'Escritura de liquidación', 'La de notaría', 'equipo', $2) returning id`,
        [clienteLuisId, abogadoId],
      ),
    );
    const borrados = await e.como(abogadoId, () =>
      e.consultar("delete from public.documentos_requeridos where id = $1 returning id", [
        extra!.id,
      ]),
    );
    expect(borrados).toHaveLength(0);

    const editados = await e.como(abogadoId, () =>
      e.consultar("update public.clientes set nombre_completo = 'X' where id = $1 returning id", [
        clienteLuisId,
      ]),
    );
    expect(editados).toHaveLength(0);

    const avisos = await avisosDelCliente(luisId);
    expect(avisos.map((a) => a.titulo)).toContain("Te pedimos un documento nuevo");
  });

  it("recibe en su campana los documentos por revisar", async () => {
    const ingresos = await documento(clienteAnaId, "ingresos");
    await registrarArchivo(anaId, clienteAnaId, ingresos, "nomina.pdf");
    const avisos = await e.como(abogadoId, () =>
      e.consultar<{ titulo: string }>("select titulo from public.crm_notificaciones"),
    );
    expect(avisos.map((a) => a.titulo)).toContain("Documento por revisar");
  });
});

describe("carga, revisión y avisos", () => {
  it("al cargar: historial, aviso al equipo y «Hemos recibido tu documento» al cliente", async () => {
    const redam = await documento(clienteAnaId, "redam");
    await registrarArchivo(anaId, clienteAnaId, redam, "redam.pdf");

    expect((await estadoDe(redam)).estado).toBe("cargado");
    const pasos = await historial(redam);
    expect(pasos.map((p) => p.accion)).toEqual(["archivo_cargado", "estado"]);
    expect(pasos[0]).toMatchObject({ detalle: "redam.pdf", autor_id: anaId });
    expect(pasos[1]!.detalle).toBe("Pendiente → Cargado");

    expect((await avisosDelCliente(anaId)).map((a) => a.titulo)).toContain(
      "Hemos recibido tu documento",
    );
    expect((await avisosDelEquipo(adminId)).at(-1)).toMatchObject({
      titulo: "Documento por revisar",
      cuerpo: "Ana Pérez cargó «Certificado REDAM».",
    });
  });

  it("si el equipo carga en nombre del cliente no se avisa a sí mismo ni al cliente", async () => {
    const datacredito = await documento(clienteLuisId, "datacredito");
    const antes = (await avisosDelCliente(luisId)).length;
    await registrarArchivo(adminId, clienteLuisId, datacredito, "datacredito.pdf");
    expect((await estadoDe(datacredito)).estado).toBe("cargado");
    expect(await avisosDelCliente(luisId)).toHaveLength(antes);
  });

  it("corrección con motivo y observación: el cliente las ve y queda en el historial", async () => {
    const redam = await documento(clienteAnaId, "redam");
    await e.como(adminId, () =>
      e.consultar(
        `update public.documentos_requeridos
         set estado = 'rechazado', motivo_rechazo = 'La imagen está borrosa.' where id = $1`,
        [redam],
      ),
    );
    await e.como(adminId, () =>
      e.consultar(
        "update public.documentos_requeridos set observacion = 'Puedes enviarlo en PDF.' where id = $1",
        [redam],
      ),
    );

    const avisos = await avisosDelCliente(anaId);
    expect(avisos).toContainEqual({
      titulo: "Necesitamos que revises uno de tus documentos",
      cuerpo: "«Certificado REDAM»: La imagen está borrosa.",
    });
    expect(avisos.map((a) => a.titulo)).toContain("Tienes una observación en un documento");

    const pasos = await historial(redam);
    expect(pasos.at(-2)).toMatchObject({
      accion: "estado",
      detalle: "Cargado → Requiere corrección: La imagen está borrosa.",
      autor_id: adminId,
    });
    expect(pasos.at(-1)).toMatchObject({
      accion: "observacion",
      detalle: "Puedes enviarlo en PDF.",
    });

    // Al volver a cargar pasa otra vez a «cargado».
    await registrarArchivo(anaId, clienteAnaId, redam, "redam-2.pdf");
    expect((await estadoDe(redam)).estado).toBe("cargado");
  });

  it("el cliente no cambia estados ni observaciones", async () => {
    const redam = await documento(clienteAnaId, "redam");
    const cambiados = await e.como(anaId, () =>
      e.consultar(
        "update public.documentos_requeridos set estado = 'aprobado', observacion = 'x' where id = $1 returning id",
        [redam],
      ),
    );
    expect(cambiados).toHaveLength(0);
  });

  it("el historial lo ve el equipo, no el cliente", async () => {
    const delCliente = await e.como(anaId, () =>
      e.consultar("select id from public.documentos_historial"),
    );
    expect(delCliente).toHaveLength(0);
    const delAbogado = await e.como(abogadoId, () =>
      e.consultar("select id from public.documentos_historial"),
    );
    expect(delAbogado.length).toBeGreaterThan(0);
  });

  it("al aprobar todo, el cliente recibe «Tu documentación está completa»", async () => {
    const { perfilId, clienteId } = await crearClienteGoogle("rosa@gmail.com", "Rosa Díaz");
    await e.como(adminId, () =>
      e.consultar(
        `update public.documentos_requeridos set estado = 'aprobado'
         where cliente_id = $1 and tipo <> 'cedula'`,
        [clienteId],
      ),
    );
    let titulos = (await avisosDelCliente(perfilId)).map((a) => a.titulo);
    expect(titulos).not.toContain("Tu documentación está completa");

    await e.como(adminId, () =>
      e.consultar(
        "update public.documentos_requeridos set estado = 'aprobado' where cliente_id = $1 and tipo = 'cedula'",
        [clienteId],
      ),
    );
    titulos = (await avisosDelCliente(perfilId)).map((a) => a.titulo);
    expect(titulos.filter((t) => t === "Tu documento fue aprobado")).toHaveLength(10);
    expect(titulos.at(-1)).toBe("Tu documentación está completa");
  });

  it("quitar un documento deja constancia en el historial del cliente", async () => {
    const [extra] = await e.como(adminId, () =>
      e.consultar<ConId>(
        `insert into public.documentos_requeridos (cliente_id, tipo, nombre, origen)
         values ($1, 'otro', 'Paz y salvo', 'equipo') returning id`,
        [clienteAnaId],
      ),
    );
    await e.como(adminId, () =>
      e.consultar("delete from public.documentos_requeridos where id = $1", [extra!.id]),
    );
    const [fila] = await e.consultar<{ documento_id: string | null; accion: string }>(
      `select documento_id, accion from public.documentos_historial
       where cliente_id = $1 and documento_nombre = 'Paz y salvo' order by id desc limit 1`,
      [clienteAnaId],
    );
    expect(fila).toEqual({ documento_id: null, accion: "quitado" });
  });
});

describe("documentos con preguntas", () => {
  it("procesos judiciales: «No» lo completa; «Sí» pide el formato", async () => {
    const procesos = await documento(clienteAnaId, "procesos_judiciales");
    await responder(anaId, procesos, { tiene: false });
    expect(await estadoDe(procesos)).toEqual({ estado: "aprobado", respondido: true });

    // Se equivocó: puede cambiar su propio «No» aunque haya quedado completo.

    await responder(anaId, procesos, { tiene: true });
    expect(await estadoDe(procesos)).toEqual({ estado: "pendiente", respondido: false });

    await registrarArchivo(anaId, clienteAnaId, procesos, "procesos.pdf");
    expect((await estadoDe(procesos)).estado).toBe("cargado");
  });

  it("sociedad conyugal y obligaciones alimentarias se responden con formulario", async () => {
    const sociedad = await documento(clienteAnaId, "sociedad_conyugal");
    await responder(anaId, sociedad, { actual: false, anterior: true });
    expect(await estadoDe(sociedad)).toEqual({ estado: "cargado", respondido: true });

    const alimentos = await documento(clienteAnaId, "obligaciones_alimentarias");
    await expect(responder(anaId, alimentos, { tiene: true, obligaciones: [] })).rejects.toThrow(
      /entre 1 y 10/,
    );
    await expect(
      responder(anaId, alimentos, {
        tiene: true,
        obligaciones: [{ beneficiario: "Sofía", relacion: "Hija", valor_mensual: "mucho" }],
      }),
    ).rejects.toThrow(/incompleta/);
    await responder(anaId, alimentos, {
      tiene: true,
      obligaciones: [
        { beneficiario: "Sofía Pérez", relacion: "Hija", valor_mensual: 450000, observaciones: "" },
      ],
    });
    expect(await estadoDe(alimentos)).toEqual({ estado: "cargado", respondido: true });

    const pasos = await historial(alimentos);
    expect(pasos[0]).toMatchObject({ accion: "respuestas", autor_id: anaId });
  });

  it("si respondió y luego borra un archivo, no vuelve a pendiente", async () => {
    const sociedad = await documento(clienteAnaId, "sociedad_conyugal");
    const [archivo] = await registrarArchivo(anaId, clienteAnaId, sociedad, "registro.pdf");
    await e.como(anaId, () =>
      e.consultar("delete from public.documentos_archivos where id = $1", [archivo!.id]),
    );
    expect((await estadoDe(sociedad)).estado).toBe("cargado");
  });

  it("nadie responde por otro cliente ni documentos sin preguntas o ya aprobados", async () => {
    const procesosLuis = await documento(clienteLuisId, "procesos_judiciales");
    await expect(responder(anaId, procesosLuis, { tiene: false })).rejects.toThrow(/Sin permiso/);

    const cedula = await documento(clienteAnaId, "cedula");
    await expect(responder(anaId, cedula, { tiene: false })).rejects.toThrow(/no tiene preguntas/);

    const sociedadLuis = await documento(clienteLuisId, "sociedad_conyugal");
    await e.como(adminId, () =>
      e.consultar("update public.documentos_requeridos set estado = 'aprobado' where id = $1", [
        sociedadLuis,
      ]),
    );
    await expect(
      responder(luisId, sociedadLuis, { actual: true, anterior: false }),
    ).rejects.toThrow(/ya fue aprobado/);
  });

  it("todo «No» queda completo sin «Hemos recibido tu documento»; con información, en revisión", async () => {
    const procesos = await documento(clienteLuisId, "procesos_judiciales");
    const alimentos = await documento(clienteLuisId, "obligaciones_alimentarias");
    const antes = (await avisosDelCliente(luisId)).length;

    await responder(luisId, procesos, { tiene: false });
    await responder(luisId, alimentos, { tiene: false });
    expect((await estadoDe(procesos)).estado).toBe("aprobado");
    expect((await estadoDe(alimentos)).estado).toBe("aprobado");
    const avisos = (await avisosDelCliente(luisId)).slice(antes);
    expect(avisos.map((aviso) => aviso.titulo)).not.toContain("Hemos recibido tu documento");
    expect(avisos.map((aviso) => aviso.titulo)).not.toContain("Tu documento fue aprobado");

    // Cambia a «Sí» con información: vuelve a revisión y se le confirma que llegó.
    await responder(luisId, alimentos, {
      tiene: true,
      obligaciones: [{ beneficiario: "Tomás Gómez", relacion: "Hijo", valor_mensual: 300000 }],
    });
    expect((await estadoDe(alimentos)).estado).toBe("cargado");
    const ultimo = (await avisosDelCliente(luisId)).at(-1);
    expect(ultimo).toMatchObject({ titulo: "Hemos recibido tus respuestas" });
    const [equipo] = (await avisosDelEquipo(adminId)).slice(-1);
    expect(equipo?.cuerpo).toContain("respondió «Obligaciones alimentarias»");
  });
});

describe("informe de causas con IA", () => {
  const RELATO =
    "Perdí el trabajo en marzo y empecé a pagar unas tarjetas con otras. Luego mi mamá se enfermó.";

  it("solo hay IA si está configurada y activa", async () => {
    const [antes] = await e.como(anaId, () =>
      e.consultar<{ ok: boolean }>("select public.ia_asistente_disponible() as ok"),
    );
    expect(antes!.ok).toBe(false);
    await e.consultar(
      `insert into public.crm_ajustes (clave, valor, secreto) values ('ia', '{"activo": true}', 'cifrado')
       on conflict (clave) do update set valor = excluded.valor, secreto = excluded.secreto`,
    );
    const [despues] = await e.como(anaId, () =>
      e.consultar<{ ok: boolean }>("select public.ia_asistente_disponible() as ok"),
    );
    expect(despues!.ok).toBe(true);
  });

  it("el cliente pide la redacción, el worker la deja lista y el cliente la aprueba", async () => {
    const informe = await documento(clienteAnaId, "informe_causas");
    const [{ id }] = (await e.como(anaId, () =>
      e.consultar<ConId>("select public.informe_solicitar_redaccion($1, $2) as id", [
        informe,
        RELATO,
      ]),
    )) as [ConId];

    // Mientras se redacta no se puede pedir otra.
    await expect(
      e.como(anaId, () =>
        e.consultar("select public.informe_solicitar_redaccion($1, $2)", [informe, RELATO]),
      ),
    ).rejects.toThrow(/Ya estamos redactando/);

    // No se aprueba antes de estar lista.
    await expect(
      e.como(anaId, () =>
        e.consultar("select public.informe_aprobar_redaccion($1, $2, true)", [id, "x".repeat(60)]),
      ),
    ).rejects.toThrow(/no está lista/);

    // El worker (service role) escribe el texto.
    await e.consultar(
      "update public.documentos_redacciones set estado = 'lista', texto = $2 where id = $1",
      [id, "Texto redactado. ".repeat(10)],
    );

    await expect(
      e.como(anaId, () =>
        e.consultar("select public.informe_aprobar_redaccion($1, $2, false)", [id, "y".repeat(60)]),
      ),
    ).rejects.toThrow(/confirmar/);
    await expect(
      e.como(luisId, () =>
        e.consultar("select public.informe_aprobar_redaccion($1, $2, true)", [id, "y".repeat(60)]),
      ),
    ).rejects.toThrow(/Sin permiso/);

    await e.como(anaId, () =>
      e.consultar("select public.informe_aprobar_redaccion($1, $2, true)", [
        id,
        "Texto final revisado por Ana. ".repeat(3),
      ]),
    );
    const [redaccion] = await e.consultar<{ estado: string; confirmada: boolean }>(
      `select estado, veracidad_confirmada_at is not null as confirmada
       from public.documentos_redacciones where id = $1`,
      [id],
    );
    expect(redaccion).toEqual({ estado: "aprobada", confirmada: true });
    expect((await estadoDe(informe)).estado).toBe("en_revision");
    expect((await historial(informe)).map((p) => p.accion)).toEqual(
      expect.arrayContaining(["redaccion_solicitada", "redaccion_aprobada"]),
    );
  });

  it("otro cliente no ve ni pide redacciones ajenas; hay límite diario", async () => {
    const informeLuis = await documento(clienteLuisId, "informe_causas");
    await expect(
      e.como(anaId, () =>
        e.consultar("select public.informe_solicitar_redaccion($1, $2)", [informeLuis, RELATO]),
      ),
    ).rejects.toThrow(/Sin permiso/);
    const ajenas = await e.como(luisId, () =>
      e.consultar("select id from public.documentos_redacciones where cliente_id = $1", [
        clienteAnaId,
      ]),
    );
    expect(ajenas).toHaveLength(0);

    for (let i = 0; i < 8; i++) {
      await e.consultar(
        `insert into public.documentos_redacciones (documento_id, cliente_id, relato, estado)
         values ($1, $2, $3, 'fallida')`,
        [informeLuis, clienteLuisId, RELATO],
      );
    }
    await expect(
      e.como(luisId, () =>
        e.consultar("select public.informe_solicitar_redaccion($1, $2)", [informeLuis, RELATO]),
      ),
    ).rejects.toThrow(/límite/);
  });

  it("el cliente no escribe en la tabla de redacciones directamente", async () => {
    const informe = await documento(clienteAnaId, "informe_causas");
    await expect(
      e.como(anaId, () =>
        e.consultar(
          "insert into public.documentos_redacciones (documento_id, cliente_id, relato) values ($1, $2, $3)",
          [informe, clienteAnaId, RELATO],
        ),
      ),
    ).rejects.toThrow();
  });
});

describe("notificaciones del portal y recursos", () => {
  it("el cliente ve y marca solo sus avisos; no los crea ni los edita", async () => {
    const propios = await avisosDelCliente(anaId);
    expect(propios.length).toBeGreaterThan(0);
    await e.como(anaId, () =>
      e.consultar(
        "update public.portal_notificaciones set leida_at = now() where leida_at is null",
      ),
    );
    const sinLeer = await e.consultar<{ n: number }>(
      "select count(*)::int as n from public.portal_notificaciones where perfil_id = $1 and leida_at is null",
      [anaId],
    );
    expect(sinLeer[0]!.n).toBe(0);
    const deLuisSinLeer = await e.consultar<{ n: number }>(
      "select count(*)::int as n from public.portal_notificaciones where perfil_id = $1 and leida_at is null",
      [luisId],
    );
    expect(deLuisSinLeer[0]!.n).toBeGreaterThan(0);

    await expect(
      e.como(anaId, () =>
        e.consultar(
          "insert into public.portal_notificaciones (perfil_id, titulo) values ($1, 'Falso')",
          [anaId],
        ),
      ),
    ).rejects.toThrow();
    await expect(
      e.como(anaId, () => e.consultar("update public.portal_notificaciones set titulo = 'Otro'")),
    ).rejects.toThrow();
  });

  it("los formatos y guías los lee cualquier usuario con sesión y solo los cambia un admin", async () => {
    await e.como(adminId, () =>
      e.consultar(
        `insert into public.documentos_recursos (tipo, enlace, guia)
         values ('redam', 'https://carpetaciudadana.and.gov.co/inicio-de-sesion', '["Paso 1", "Paso 2"]')`,
      ),
    );
    const leidos = await e.como(anaId, () =>
      e.consultar<{ enlace: string }>("select enlace from public.documentos_recursos"),
    );
    expect(leidos).toEqual([{ enlace: "https://carpetaciudadana.and.gov.co/inicio-de-sesion" }]);

    for (const quien of [anaId, abogadoId]) {
      const cambiados = await e.como(quien, () =>
        e.consultar(
          "update public.documentos_recursos set enlace = 'https://malo.co' where tipo = 'redam' returning tipo",
        ),
      );
      expect(cambiados).toHaveLength(0);
    }
    await expect(
      e.como(adminId, () =>
        e.consultar("update public.documentos_recursos set enlace = 'http://inseguro.co'"),
      ),
    ).rejects.toThrow();
  });

  it("acepta Word y Excel en los archivos de documentos", async () => {
    const bienes = await documento(clienteAnaId, "relacion_bienes");
    await e.como(anaId, () =>
      e.consultar(
        `insert into public.documentos_archivos (documento_id, cliente_id, ruta, nombre_original, tipo_mime, tamano)
         values ($1, $2, $3, 'bienes.xlsx',
                 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 2048)`,
        [bienes, clienteAnaId, `${clienteAnaId}/${bienes}/bienes.xlsx`],
      ),
    );
    expect((await estadoDe(bienes)).estado).toBe("cargado");
  });
});
