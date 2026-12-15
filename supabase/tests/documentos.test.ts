import { beforeAll, describe, expect, it } from "vitest";

import { crearBaseDePruebas } from "./entorno-supabase";

type Entorno = Awaited<ReturnType<typeof crearBaseDePruebas>>;
type ConId = { id: string };

let e: Entorno;
let adminId: string;
let anaId: string;
let luisId: string;
let clienteAnaId: string;
let clienteLuisId: string;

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

/** Crea un documento requerido como equipo y devuelve su id. */
async function pedirDocumento(
  clienteId: string,
  tipo = "cedula",
  referencia: string | null = null,
) {
  const [fila] = await e.como(adminId, () =>
    e.consultar<ConId>(
      `insert into public.documentos_requeridos (cliente_id, tipo, nombre, referencia, creado_por)
       values ($1, $2, $3, $4, $5) returning id`,
      [clienteId, tipo, `Documento ${tipo}`, referencia, adminId],
    ),
  );
  return fila!.id;
}

function ruta(clienteId: string, documentoId: string, archivo = "a.pdf") {
  return `${clienteId}/${documentoId}/${archivo}`;
}

/** El cliente registra un archivo (como hace la aplicación tras subirlo al bucket). */
function registrarArchivo(
  perfilId: string,
  clienteId: string,
  documentoId: string,
  archivo: string,
) {
  return e.como(perfilId, () =>
    e.consultar<ConId>(
      `insert into public.documentos_archivos (documento_id, cliente_id, ruta, nombre_original, tipo_mime, tamano)
       values ($1, $2, $3, 'cedula.pdf', 'application/pdf', 1024) returning id`,
      [documentoId, clienteId, ruta(clienteId, documentoId, archivo)],
    ),
  );
}

async function estadoDe(documentoId: string) {
  const [fila] = await e.consultar<{
    estado: string;
    motivo_rechazo: string | null;
    cargado: boolean;
    revisado_por: string | null;
    revisado: boolean;
  }>(
    `select estado, motivo_rechazo, cargado_at is not null as cargado, revisado_por,
            revisado_at is not null as revisado
     from public.documentos_requeridos where id = $1`,
    [documentoId],
  );
  return fila!;
}

beforeAll(async () => {
  e = await crearBaseDePruebas();

  const [admin] = await e.consultar<ConId>(
    `insert into auth.users (email, email_confirmed_at, raw_app_meta_data)
     values ('equipo@ie.co', now(), '{"provider":"email"}') returning id`,
  );
  adminId = admin!.id;
  await e.consultar("update public.perfiles set rol = 'admin' where id = $1", [adminId]);

  ({ perfilId: anaId, clienteId: clienteAnaId } = await crearClienteGoogle(
    "ana@gmail.com",
    "Ana Pérez",
  ));
  ({ perfilId: luisId, clienteId: clienteLuisId } = await crearClienteGoogle(
    "luis@gmail.com",
    "Luis Gómez",
  ));
});

describe("documentos_requeridos", () => {
  it("cada cliente ve solo sus documentos y el anónimo nada", async () => {
    await pedirDocumento(clienteAnaId, "redam");
    await pedirDocumento(clienteLuisId, "redam");

    const deAna = await e.como(anaId, () =>
      e.consultar<{ cliente_id: string }>("select cliente_id from public.documentos_requeridos"),
    );
    expect(deAna.length).toBeGreaterThan(0);
    expect(deAna.every((d) => d.cliente_id === clienteAnaId)).toBe(true);

    await expect(
      e.comoAnonimo(() => e.consultar("select id from public.documentos_requeridos")),
    ).rejects.toThrow();
  });

  it("el cliente no puede crear, cambiar ni borrar documentos requeridos", async () => {
    const documentoId = await pedirDocumento(clienteAnaId, "soportes_ingresos");

    await expect(
      e.como(anaId, () =>
        e.consultar(
          "insert into public.documentos_requeridos (cliente_id, tipo, nombre) values ($1, 'otro', 'Otro')",
          [clienteAnaId],
        ),
      ),
    ).rejects.toThrow();

    const actualizados = await e.como(anaId, () =>
      e.consultar(
        "update public.documentos_requeridos set estado = 'aprobado' where id = $1 returning id",
        [documentoId],
      ),
    );
    expect(actualizados).toHaveLength(0);

    const borrados = await e.como(anaId, () =>
      e.consultar("delete from public.documentos_requeridos where id = $1 returning id", [
        documentoId,
      ]),
    );
    expect(borrados).toHaveLength(0);
    expect((await estadoDe(documentoId)).estado).toBe("pendiente");
  });

  it("la lista automática no admite el mismo documento dos veces", async () => {
    const insertar = () =>
      e.como(adminId, () =>
        e.consultar(
          `insert into public.documentos_requeridos (cliente_id, tipo, nombre, referencia, origen)
           values ($1, 'certificado_deuda', 'Certificado de deuda', $2, 'automatico')`,
          [clienteAnaId, "Banco Uno"],
        ),
      );
    await insertar();
    await expect(insertar()).rejects.toThrow();
    // El equipo sí puede pedir a mano otro igual.
    await e.como(adminId, () =>
      e.consultar(
        `insert into public.documentos_requeridos (cliente_id, tipo, nombre, referencia)
         values ($1, 'certificado_deuda', 'Certificado de deuda', 'BANCO UNO')`,
        [clienteAnaId],
      ),
    );
  });

  it("rechazar exige un motivo y aprobar registra quién y cuándo", async () => {
    const documentoId = await pedirDocumento(clienteAnaId, "certificado_tradicion");

    await expect(
      e.como(adminId, () =>
        e.consultar("update public.documentos_requeridos set estado = 'rechazado' where id = $1", [
          documentoId,
        ]),
      ),
    ).rejects.toThrow();

    await e.como(adminId, () =>
      e.consultar("update public.documentos_requeridos set estado = 'aprobado' where id = $1", [
        documentoId,
      ]),
    );
    expect(await estadoDe(documentoId)).toMatchObject({
      estado: "aprobado",
      revisado_por: adminId,
      revisado: true,
    });
  });
});

describe("documentos_archivos", () => {
  it("al cargar, el documento pasa a «cargado» y se avisa al equipo una sola vez", async () => {
    const documentoId = await pedirDocumento(clienteAnaId, "cedula");

    await registrarArchivo(anaId, clienteAnaId, documentoId, "frente.jpg");
    await registrarArchivo(anaId, clienteAnaId, documentoId, "reverso.jpg");

    expect(await estadoDe(documentoId)).toMatchObject({ estado: "cargado", cargado: true });

    const avisos = await e.consultar<{ cuerpo: string; enlace: string }>(
      "select cuerpo, enlace from public.crm_notificaciones where perfil_id = $1 and cuerpo like '%Documento cedula%'",
      [adminId],
    );
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toMatchObject({
      cuerpo: "Ana Pérez cargó «Documento cedula».",
      enlace: `/admin/clientes/${clienteAnaId}#documentos`,
    });

    const [archivo] = await e.consultar<{ cliente_id: string; subido_por: string }>(
      "select cliente_id, subido_por from public.documentos_archivos where documento_id = $1 limit 1",
      [documentoId],
    );
    expect(archivo).toEqual({ cliente_id: clienteAnaId, subido_por: anaId });
  });

  it("el cliente no carga archivos en documentos ajenos ni con una ruta de otro documento", async () => {
    const deLuis = await pedirDocumento(clienteLuisId, "cedula");
    const deAna = await pedirDocumento(clienteAnaId, "otro");

    await expect(registrarArchivo(anaId, clienteLuisId, deLuis, "x.pdf")).rejects.toThrow();

    await expect(
      e.como(anaId, () =>
        e.consultar(
          `insert into public.documentos_archivos (documento_id, cliente_id, ruta, nombre_original, tipo_mime, tamano)
           values ($1, $2, $3, 'x.pdf', 'application/pdf', 10)`,
          [deAna, clienteAnaId, ruta(clienteLuisId, deLuis)],
        ),
      ),
    ).rejects.toThrow();
  });

  it("valida el tipo y el tamaño del archivo", async () => {
    const documentoId = await pedirDocumento(clienteAnaId, "soportes_ingresos", "validacion");
    const insertar = (tipo: string, tamano: number) =>
      e.como(anaId, () =>
        e.consultar(
          `insert into public.documentos_archivos (documento_id, ruta, nombre_original, tipo_mime, tamano)
           values ($1, $2, 'x', $3, $4)`,
          [documentoId, ruta(clienteAnaId, documentoId, `${tipo.length}-${tamano}`), tipo, tamano],
        ),
      );
    await expect(insertar("application/zip", 10)).rejects.toThrow();
    await expect(insertar("application/pdf", 16 * 1024 * 1024)).rejects.toThrow();
    await insertar("image/heic", 15 * 1024 * 1024);
  });

  it("si se borran todos los archivos, el documento vuelve a «pendiente»", async () => {
    const documentoId = await pedirDocumento(clienteAnaId, "extractos_bancarios");
    const [archivo] = await registrarArchivo(anaId, clienteAnaId, documentoId, "x.pdf");

    const borrados = await e.como(anaId, () =>
      e.consultar("delete from public.documentos_archivos where id = $1 returning id", [
        archivo!.id,
      ]),
    );
    expect(borrados).toHaveLength(1);
    expect(await estadoDe(documentoId)).toMatchObject({ estado: "pendiente", cargado: false });
  });

  it("aprobado, el cliente ya no carga ni borra archivos; rechazado, puede volver a cargar", async () => {
    const documentoId = await pedirDocumento(clienteAnaId, "certificado_vehiculo");
    const [archivo] = await registrarArchivo(anaId, clienteAnaId, documentoId, "1.pdf");

    await e.como(adminId, () =>
      e.consultar("update public.documentos_requeridos set estado = 'aprobado' where id = $1", [
        documentoId,
      ]),
    );
    await expect(registrarArchivo(anaId, clienteAnaId, documentoId, "2.pdf")).rejects.toThrow();
    const borrados = await e.como(anaId, () =>
      e.consultar("delete from public.documentos_archivos where id = $1 returning id", [
        archivo!.id,
      ]),
    );
    expect(borrados).toHaveLength(0);

    await e.como(adminId, () =>
      e.consultar(
        "update public.documentos_requeridos set estado = 'rechazado', motivo_rechazo = 'Ilegible' where id = $1",
        [documentoId],
      ),
    );
    expect(await estadoDe(documentoId)).toMatchObject({
      estado: "rechazado",
      motivo_rechazo: "Ilegible",
    });

    await registrarArchivo(anaId, clienteAnaId, documentoId, "3.pdf");
    expect(await estadoDe(documentoId)).toMatchObject({ estado: "cargado", motivo_rechazo: null });
  });

  it("el cliente solo ve sus archivos", async () => {
    const deLuis = await pedirDocumento(clienteLuisId, "otro", "luis");
    await registrarArchivo(luisId, clienteLuisId, deLuis, "l.pdf");

    const vistos = await e.como(anaId, () =>
      e.consultar<{ cliente_id: string }>("select cliente_id from public.documentos_archivos"),
    );
    expect(vistos.every((a) => a.cliente_id === clienteAnaId)).toBe(true);
  });

  it("el equipo quita un documento con archivos y se borran sus registros", async () => {
    const documentoId = await pedirDocumento(clienteAnaId, "otro", "quitar");
    await registrarArchivo(anaId, clienteAnaId, documentoId, "q1.pdf");
    await registrarArchivo(anaId, clienteAnaId, documentoId, "q2.pdf");

    await e.como(adminId, () =>
      e.consultar("delete from public.documentos_requeridos where id = $1", [documentoId]),
    );
    const restantes = await e.consultar(
      "select id from public.documentos_archivos where documento_id = $1",
      [documentoId],
    );
    expect(restantes).toHaveLength(0);
  });
});

describe("storage: documentos-clientes", () => {
  const subir = (perfilId: string, nombre: string) =>
    e.como(perfilId, () =>
      e.consultar(
        "insert into storage.objects (bucket_id, name) values ('documentos-clientes', $1) returning id",
        [nombre],
      ),
    );

  it("el bucket es privado y limita tipo y tamaño", async () => {
    const [bucket] = await e.consultar<{
      public: boolean;
      file_size_limit: number;
      allowed_mime_types: string[];
    }>(
      "select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'documentos-clientes'",
    );
    expect(bucket).toMatchObject({ public: false, file_size_limit: 10485760 });
    expect(bucket!.allowed_mime_types).toContain("application/pdf");
    expect(bucket!.allowed_mime_types).toContain("image/heic");
    expect(bucket!.allowed_mime_types).toContain(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
    expect(bucket!.allowed_mime_types).toContain(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
  });

  it("el cliente sube solo a sus documentos no aprobados y lee solo su carpeta", async () => {
    const propio = await pedirDocumento(clienteAnaId, "otro", "storage");
    const ajeno = await pedirDocumento(clienteLuisId, "otro", "storage");

    await subir(anaId, ruta(clienteAnaId, propio, "s.pdf"));
    await expect(subir(anaId, ruta(clienteLuisId, ajeno, "s.pdf"))).rejects.toThrow();
    // Un documento ajeno dentro de la carpeta propia tampoco sirve.
    await expect(subir(anaId, ruta(clienteAnaId, ajeno, "s.pdf"))).rejects.toThrow();

    await subir(luisId, ruta(clienteLuisId, ajeno, "s.pdf"));
    const vistos = await e.como(anaId, () =>
      e.consultar<{ name: string }>(
        "select name from storage.objects where bucket_id = 'documentos-clientes'",
      ),
    );
    expect(vistos.every((o) => o.name.startsWith(`${clienteAnaId}/`))).toBe(true);

    const deTodos = await e.como(adminId, () =>
      e.consultar("select name from storage.objects where bucket_id = 'documentos-clientes'"),
    );
    expect(deTodos.length).toBeGreaterThan(vistos.length);
  });

  it("aprobado el documento, el cliente ya no sube ni borra en su carpeta", async () => {
    const documentoId = await pedirDocumento(clienteAnaId, "otro", "storage-aprobado");
    await subir(anaId, ruta(clienteAnaId, documentoId, "a.pdf"));
    await e.como(adminId, () =>
      e.consultar("update public.documentos_requeridos set estado = 'aprobado' where id = $1", [
        documentoId,
      ]),
    );

    await expect(subir(anaId, ruta(clienteAnaId, documentoId, "b.pdf"))).rejects.toThrow();
    const borrados = await e.como(anaId, () =>
      e.consultar("delete from storage.objects where name = $1 returning id", [
        ruta(clienteAnaId, documentoId, "a.pdf"),
      ]),
    );
    expect(borrados).toHaveLength(0);
  });
});
