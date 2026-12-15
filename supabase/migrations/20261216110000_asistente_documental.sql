-- ============================================================================
-- Asistente documental del portal (Word «MÓDULO DE DOCUMENTOS – PORTAL DEL CLIENTE»)
--
--   * Rol «abogado»: ve expedientes y documentos, los revisa y aprueba; sin CRM, pagos ni
--     configuración. es_equipo() = admin o abogado.
--   * Lista base: todo cliente recibe los 10 documentos del Word; el equipo puede pedir más.
--   * Documentos con preguntas (procesos judiciales, sociedad conyugal, obligaciones
--     alimentarias): el cliente responde con documento_guardar_respuestas().
--   * Estado «en_revision» (el equipo abrió el documento) y observaciones visibles al cliente.
--   * Notificaciones al cliente (portal_notificaciones) y al equipo (crm_notificaciones).
--   * Historial de acciones por documento (quién cargó, revisó o aprobó y cuándo).
--   * Informe de causas con ayuda de IA: el cliente pide la redacción, el worker la genera,
--     el cliente la aprueba con la casilla de veracidad y el documento pasa a «en revisión».
--   * Formatos, ejemplos, guías y enlaces editables por el equipo (documentos_recursos).
--   * Archivos Word y Excel además de PDF e imágenes; 10 MB por archivo.
--
-- Requiere 20261216100000_rol_abogado_y_estado_en_revision.sql aplicada antes.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Roles del equipo
-- ---------------------------------------------------------------------------
create function public.es_abogado()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.perfiles
    where id = (select auth.uid()) and rol = 'abogado'
  );
$$;

-- Equipo = administradores y abogados.
create function public.es_equipo()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.perfiles
    where id = (select auth.uid()) and rol in ('admin', 'abogado')
  );
$$;

revoke execute on function public.es_abogado(), public.es_equipo() from public, anon;
grant execute on function public.es_abogado(), public.es_equipo() to authenticated;

-- El abogado consulta expedientes y perfiles (solo lectura).
create policy "Clientes: lectura del abogado"
on public.clientes for select to authenticated
using ((select public.es_abogado()));

create policy "Perfiles: lectura del abogado"
on public.perfiles for select to authenticated
using ((select public.es_abogado()));

-- Las notificaciones del panel (campana) llegan también a los abogados.
drop policy "CRM notificaciones: propias del equipo" on public.crm_notificaciones;
create policy "CRM notificaciones: propias del equipo"
on public.crm_notificaciones for all to authenticated
using (perfil_id = (select auth.uid()) and (select public.es_equipo()))
with check ((select public.es_equipo()));

-- ---------------------------------------------------------------------------
-- documentos_requeridos: respuestas, observación y permisos del equipo
-- ---------------------------------------------------------------------------
alter table public.documentos_requeridos
  add column respuestas jsonb check (
    respuestas is null
    or (jsonb_typeof(respuestas) = 'object' and octet_length(respuestas::text) <= 20000)
  ),
  -- El cliente respondió lo suficiente y este documento no necesita archivo.
  add column respondido_at timestamptz,
  -- Nota del equipo que el cliente ve en su tarjeta (distinta del motivo de corrección).
  add column observacion text check (char_length(observacion) between 1 and 1000),
  add column observacion_at timestamptz;

comment on column public.documentos_requeridos.respuestas is 'Respuestas del cliente (procesos judiciales, sociedad conyugal, obligaciones alimentarias).';
comment on column public.documentos_requeridos.respondido_at is 'Las respuestas bastan para revisar el documento sin archivos.';
comment on column public.documentos_requeridos.observacion is 'Observación del equipo visible para el cliente.';

drop policy "Documentos requeridos: lectura propia o admin" on public.documentos_requeridos;
drop policy "Documentos requeridos: alta por admin" on public.documentos_requeridos;
drop policy "Documentos requeridos: edición por admin" on public.documentos_requeridos;

create policy "Documentos requeridos: lectura propia o del equipo"
on public.documentos_requeridos for select to authenticated
using (
  (select public.es_equipo())
  or exists (
    select 1 from public.clientes c
    where c.id = documentos_requeridos.cliente_id and c.perfil_id = (select auth.uid())
  )
);

create policy "Documentos requeridos: alta por el equipo"
on public.documentos_requeridos for insert to authenticated
with check ((select public.es_equipo()));

create policy "Documentos requeridos: edición por el equipo"
on public.documentos_requeridos for update to authenticated
using ((select public.es_equipo()))
with check ((select public.es_equipo()));
-- El borrado sigue siendo solo de administradores («Documentos requeridos: borrado por admin»).

-- Archivos: el abogado ve y carga (p. ej. una versión corregida); solo el admin borra los ajenos.
drop policy "Documentos archivos: lectura propia o admin" on public.documentos_archivos;
drop policy "Documentos archivos: carga propia o admin" on public.documentos_archivos;

create policy "Documentos archivos: lectura propia o del equipo"
on public.documentos_archivos for select to authenticated
using (
  (select public.es_equipo())
  or exists (
    select 1 from public.clientes c
    where c.id = documentos_archivos.cliente_id and c.perfil_id = (select auth.uid())
  )
);

create policy "Documentos archivos: carga propia o del equipo"
on public.documentos_archivos for insert to authenticated
with check (
  (select public.es_equipo())
  or exists (
    select 1
    from public.documentos_requeridos d
    join public.clientes c on c.id = d.cliente_id
    where d.id = documentos_archivos.documento_id
      and d.estado <> 'aprobado'
      and c.perfil_id = (select auth.uid())
  )
);

create policy "Documentos clientes (storage): lectura del abogado"
on storage.objects for select to authenticated
using (bucket_id = 'documentos-clientes' and (select public.es_abogado()));

create policy "Documentos clientes (storage): carga del abogado"
on storage.objects for insert to authenticated
with check (bucket_id = 'documentos-clientes' and (select public.es_abogado()));

-- ---------------------------------------------------------------------------
-- Word y Excel además de PDF e imágenes; 10 MB por archivo nuevo
-- ---------------------------------------------------------------------------
alter table public.documentos_archivos drop constraint documentos_archivos_tipo_mime_check;
alter table public.documentos_archivos add constraint documentos_archivos_tipo_mime_check check (
  tipo_mime in (
    'application/pdf',
    'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  )
);

update storage.buckets
set file_size_limit = 10485760,
    allowed_mime_types = array[
      'application/pdf',
      'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ]
where id = 'documentos-clientes';

-- ---------------------------------------------------------------------------
-- Notificaciones del portal (para el cliente)
-- ---------------------------------------------------------------------------
create table public.portal_notificaciones (
  id bigint generated always as identity primary key,
  perfil_id uuid not null references public.perfiles (id) on delete cascade,
  titulo text not null check (char_length(titulo) between 1 and 200),
  cuerpo text check (char_length(cuerpo) <= 1000),
  enlace text check (char_length(enlace) <= 300),
  leida_at timestamptz,
  created_at timestamptz not null default now()
);

comment on table public.portal_notificaciones is 'Avisos para el cliente en su portal (documento recibido, aprobado, por corregir…).';

create index portal_notificaciones_perfil_idx on public.portal_notificaciones (perfil_id, created_at desc);

alter table public.portal_notificaciones enable row level security;
revoke all on public.portal_notificaciones from anon;
revoke insert, update, delete on public.portal_notificaciones from authenticated;
-- El cliente solo puede marcarlas como leídas.
grant update (leida_at) on public.portal_notificaciones to authenticated;

create policy "Portal notificaciones: lectura propia"
on public.portal_notificaciones for select to authenticated
using (perfil_id = (select auth.uid()));

create policy "Portal notificaciones: marcar propias"
on public.portal_notificaciones for update to authenticated
using (perfil_id = (select auth.uid()))
with check (perfil_id = (select auth.uid()));

-- Avisa al cliente dueño del expediente (si ya tiene cuenta en el portal).
create function public.notificar_cliente(
  p_cliente uuid,
  p_titulo text,
  p_cuerpo text,
  p_enlace text default '/portal/documentos'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_perfil uuid;
begin
  select perfil_id into v_perfil from public.clientes where id = p_cliente;
  if v_perfil is null then
    return;
  end if;
  insert into public.portal_notificaciones (perfil_id, titulo, cuerpo, enlace)
  values (v_perfil, left(p_titulo, 200), left(p_cuerpo, 1000), left(p_enlace, 300));
end;
$$;

-- Avisa a todo el equipo (admins y abogados) salvo a quien hizo la acción.
create function public.notificar_equipo_documentos(p_titulo text, p_cuerpo text, p_enlace text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_perfil uuid;
begin
  for v_perfil in
    select id from public.perfiles
    where rol in ('admin', 'abogado') and id is distinct from (select auth.uid())
  loop
    insert into public.crm_notificaciones (perfil_id, titulo, cuerpo, enlace)
    values (v_perfil, left(p_titulo, 200), left(p_cuerpo, 1000), left(p_enlace, 300));
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Historial de acciones por documento
-- ---------------------------------------------------------------------------
create table public.documentos_historial (
  id bigint generated always as identity primary key,
  -- Si se quita el documento, el historial se conserva con su nombre.
  documento_id uuid references public.documentos_requeridos (id) on delete set null,
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  documento_nombre text not null,
  accion text not null check (accion in (
    'solicitado', 'archivo_cargado', 'archivo_eliminado', 'estado', 'respuestas',
    'observacion', 'redaccion_solicitada', 'redaccion_aprobada', 'quitado'
  )),
  detalle text check (char_length(detalle) <= 1000),
  autor_id uuid references public.perfiles (id) on delete set null,
  created_at timestamptz not null default now()
);

comment on table public.documentos_historial is 'Quién hizo qué con cada documento y cuándo (solo lo escriben los triggers).';

create index documentos_historial_cliente_idx on public.documentos_historial (cliente_id, created_at desc);
create index documentos_historial_documento_idx on public.documentos_historial (documento_id, created_at desc);

alter table public.documentos_historial enable row level security;
revoke all on public.documentos_historial from anon;
revoke insert, update, delete on public.documentos_historial from authenticated;

create policy "Documentos historial: lectura del equipo"
on public.documentos_historial for select to authenticated
using ((select public.es_equipo()));

create function public.etiqueta_estado_documento(p_estado public.estado_documento)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_estado::text
    when 'pendiente' then 'Pendiente'
    when 'cargado' then 'Cargado'
    when 'en_revision' then 'En revisión'
    when 'aprobado' then 'Completo'
    when 'rechazado' then 'Requiere corrección'
    else p_estado::text
  end;
$$;

create function public.registrar_historial_documento(
  p_documento uuid,
  p_cliente uuid,
  p_nombre text,
  p_accion text,
  p_detalle text
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.documentos_historial (documento_id, cliente_id, documento_nombre, accion, detalle, autor_id)
  values (p_documento, p_cliente, left(p_nombre, 160), p_accion, left(p_detalle, 1000), (select auth.uid()));
$$;

-- ---------------------------------------------------------------------------
-- Cambios de estado: historial y avisos
-- ---------------------------------------------------------------------------
-- Al cargar un archivo el documento pasa a «cargado» (si estaba pendiente o por corregir).
-- Los avisos salen del trigger de cambios de estado.
create or replace function public.documentos_archivos_al_insertar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_documento public.documentos_requeridos%rowtype;
begin
  select * into v_documento from public.documentos_requeridos where id = new.documento_id;
  if not found then
    return new;
  end if;

  perform public.registrar_historial_documento(
    v_documento.id, v_documento.cliente_id, v_documento.nombre, 'archivo_cargado', new.nombre_original
  );

  if v_documento.estado in ('pendiente', 'rechazado') then
    update public.documentos_requeridos
    set estado = 'cargado', cargado_at = now()
    where id = new.documento_id;
  end if;
  return new;
end;
$$;

-- Si se quitan todos los archivos de un documento que esperaba revisión y sus respuestas no
-- bastan por sí solas, vuelve a «pendiente».
create or replace function public.documentos_archivos_al_borrar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_documento public.documentos_requeridos%rowtype;
begin
  select * into v_documento from public.documentos_requeridos where id = old.documento_id;
  -- Borrado en cascada del documento: no hay nada que registrar.
  if not found then
    return old;
  end if;

  perform public.registrar_historial_documento(
    v_documento.id, v_documento.cliente_id, v_documento.nombre, 'archivo_eliminado', old.nombre_original
  );

  update public.documentos_requeridos d
  set estado = 'pendiente', cargado_at = null
  where d.id = old.documento_id
    and d.estado in ('cargado', 'en_revision')
    and d.respondido_at is null
    and not exists (select 1 from public.documentos_archivos a where a.documento_id = d.id);
  return old;
end;
$$;

create function public.documentos_requeridos_tras_insertar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.origen = 'equipo' then
    perform public.registrar_historial_documento(
      new.id, new.cliente_id, new.nombre, 'solicitado', new.instrucciones
    );
    perform public.notificar_cliente(
      new.cliente_id,
      'Te pedimos un documento nuevo',
      'Necesitamos «' || new.nombre || '». Entra a Mis documentos para ver cómo conseguirlo.'
    );
  end if;
  return new;
end;
$$;

create trigger documentos_requeridos_tras_insertar
after insert on public.documentos_requeridos
for each row execute function public.documentos_requeridos_tras_insertar();

create function public.documentos_requeridos_tras_borrar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Si se borra el expediente completo, el historial se va con él.
  if exists (select 1 from public.clientes where id = old.cliente_id) then
    perform public.registrar_historial_documento(
      null, old.cliente_id, old.nombre, 'quitado', null
    );
  end if;
  return old;
end;
$$;

create trigger documentos_requeridos_tras_borrar
after delete on public.documentos_requeridos
for each row execute function public.documentos_requeridos_tras_borrar();

create function public.documentos_requeridos_tras_actualizar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cliente text;
  v_enlace text := '/admin/clientes/' || new.cliente_id || '#documentos';
  v_por_el_equipo boolean := (select public.es_equipo());
  v_obligatorios integer;
  v_aprobados integer;
begin
  if new.observacion is distinct from old.observacion and new.observacion is not null then
    perform public.registrar_historial_documento(
      new.id, new.cliente_id, new.nombre, 'observacion', new.observacion
    );
    perform public.notificar_cliente(
      new.cliente_id,
      'Tienes una observación en un documento',
      '«' || new.nombre || '»: ' || new.observacion
    );
  end if;

  if new.estado is not distinct from old.estado then
    return new;
  end if;

  perform public.registrar_historial_documento(
    new.id,
    new.cliente_id,
    new.nombre,
    'estado',
    public.etiqueta_estado_documento(old.estado) || ' → ' || public.etiqueta_estado_documento(new.estado)
      || case when new.estado = 'rechazado' then ': ' || coalesce(new.motivo_rechazo, '') else '' end
  );

  -- Lo cargó el cliente (archivo, respuestas o informe aprobado): avisa al equipo y al cliente.
  if new.estado in ('cargado', 'en_revision') and old.estado in ('pendiente', 'rechazado')
     and not v_por_el_equipo then
    select nombre_completo into v_cliente from public.clientes where id = new.cliente_id;
    perform public.notificar_equipo_documentos(
      'Documento por revisar',
      coalesce(v_cliente, 'Un cliente') || ' cargó «' || new.nombre || '».',
      v_enlace
    );
    perform public.notificar_cliente(
      new.cliente_id,
      'Hemos recibido tu documento',
      '«' || new.nombre || '» quedó cargado. Lo revisaremos pronto.'
    );
  elsif new.estado = 'aprobado' then
    perform public.notificar_cliente(
      new.cliente_id,
      'Tu documento fue aprobado',
      '«' || new.nombre || '» está completo.'
    );
    select count(*) filter (where obligatorio),
           count(*) filter (where obligatorio and estado = 'aprobado')
    into v_obligatorios, v_aprobados
    from public.documentos_requeridos
    where cliente_id = new.cliente_id;
    if v_obligatorios > 0 and v_obligatorios = v_aprobados then
      perform public.notificar_cliente(
        new.cliente_id,
        'Tu documentación está completa',
        'Podemos continuar con la siguiente etapa de tu proceso.'
      );
    end if;
  elsif new.estado = 'rechazado' then
    perform public.notificar_cliente(
      new.cliente_id,
      'Necesitamos que revises uno de tus documentos',
      '«' || new.nombre || '»: ' || coalesce(new.motivo_rechazo, 'revisa la observación.')
    );
  end if;
  return new;
end;
$$;

create trigger documentos_requeridos_tras_actualizar
after update on public.documentos_requeridos
for each row execute function public.documentos_requeridos_tras_actualizar();

-- Marca la fecha de la observación.
create or replace function public.documentos_requeridos_antes_de_guardar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  if tg_op = 'UPDATE' and new.estado is distinct from old.estado then
    if new.estado in ('aprobado', 'rechazado') then
      new.revisado_at = now();
      new.revisado_por = coalesce((select auth.uid()), new.revisado_por);
    end if;
  end if;
  if new.estado <> 'rechazado' then
    new.motivo_rechazo = null;
  end if;
  if tg_op = 'INSERT' then
    new.observacion_at = case when new.observacion is null then null else now() end;
  elsif new.observacion is distinct from old.observacion then
    new.observacion_at = case when new.observacion is null then null else now() end;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Lista base: los 10 documentos del proceso de insolvencia
-- ---------------------------------------------------------------------------
create function public.documentos_crear_lista_base(p_cliente uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_creados integer;
begin
  -- Desde la aplicación solo el equipo; los triggers (sin sesión) también pueden.
  if (select auth.uid()) is not null and not (select public.es_equipo()) then
    raise exception 'Solo el equipo puede crear la lista de documentos' using errcode = '42501';
  end if;

  insert into public.documentos_requeridos (cliente_id, tipo, nombre, orden, origen, obligatorio)
  select p_cliente, b.tipo, b.nombre, b.orden, 'automatico', true
  from (values
    ('cedula', 'Cédula de ciudadanía', 10),
    ('informe_causas', 'Informe de causas de cesación de pagos', 20),
    ('datacredito', 'Datacrédito', 30),
    ('relacion_bienes', 'Relación de bienes del deudor', 40),
    ('procesos_judiciales', 'Procesos judiciales', 50),
    ('ingresos', 'Ingresos', 60),
    ('sociedad_conyugal', 'Sociedad conyugal', 70),
    ('obligaciones_alimentarias', 'Obligaciones alimentarias', 80),
    ('redam', 'Certificado REDAM', 90),
    ('gastos_familiares', 'Gastos familiares', 100)
  ) as b (tipo, nombre, orden)
  where exists (select 1 from public.clientes where id = p_cliente)
  on conflict (cliente_id, tipo, (lower(coalesce(referencia, '')))) where origen = 'automatico'
  do nothing;

  get diagnostics v_creados = row_count;
  return v_creados;
end;
$$;

create function public.clientes_crear_lista_documentos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.documentos_crear_lista_base(new.id);
  return new;
end;
$$;

create trigger clientes_crear_lista_documentos
after insert on public.clientes
for each row execute function public.clientes_crear_lista_documentos();

-- La lista calculada desde la matriz deja de usarse: se retiran sus documentos automáticos que
-- siguen pendientes y sin archivos, y todos los clientes actuales reciben la lista base.
delete from public.documentos_requeridos d
where d.origen = 'automatico'
  and d.estado = 'pendiente'
  and d.tipo not in (
    'cedula', 'informe_causas', 'datacredito', 'relacion_bienes', 'procesos_judiciales',
    'ingresos', 'sociedad_conyugal', 'obligaciones_alimentarias', 'redam', 'gastos_familiares'
  )
  and not exists (select 1 from public.documentos_archivos a where a.documento_id = d.id);

select public.documentos_crear_lista_base(id) from public.clientes;

-- ---------------------------------------------------------------------------
-- Respuestas del cliente (documentos con preguntas)
-- ---------------------------------------------------------------------------
create function public.documento_guardar_respuestas(p_documento uuid, p_respuestas jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_documento public.documentos_requeridos%rowtype;
  v_es_dueno boolean;
  v_basta boolean;
  v_item jsonb;
  v_resumen text;
begin
  select * into v_documento from public.documentos_requeridos where id = p_documento for update;
  if not found then
    raise exception 'Documento no encontrado' using errcode = 'P0002';
  end if;

  select exists (
    select 1 from public.clientes c
    where c.id = v_documento.cliente_id and c.perfil_id = (select auth.uid())
  ) into v_es_dueno;
  if not v_es_dueno and not (select public.es_equipo()) then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;
  if v_documento.estado = 'aprobado' then
    raise exception 'El documento ya fue aprobado' using errcode = '22023';
  end if;
  if p_respuestas is null or jsonb_typeof(p_respuestas) <> 'object'
     or octet_length(p_respuestas::text) > 20000 then
    raise exception 'Respuestas inválidas' using errcode = '22023';
  end if;

  if v_documento.tipo = 'procesos_judiciales' then
    if jsonb_typeof(p_respuestas -> 'tiene') <> 'boolean' then
      raise exception 'Respuestas inválidas' using errcode = '22023';
    end if;
    -- «No» basta; «Sí» exige cargar el formato diligenciado.
    v_basta := not (p_respuestas ->> 'tiene')::boolean;
    v_resumen := case when v_basta then 'No tiene procesos judiciales' else 'Tiene procesos judiciales' end;
  elsif v_documento.tipo = 'sociedad_conyugal' then
    if jsonb_typeof(p_respuestas -> 'actual') <> 'boolean'
       or jsonb_typeof(p_respuestas -> 'anterior') <> 'boolean' then
      raise exception 'Respuestas inválidas' using errcode = '22023';
    end if;
    v_basta := true;
    v_resumen := 'Sociedad conyugal actual: '
      || case when (p_respuestas ->> 'actual')::boolean then 'sí' else 'no' end
      || '; anterior: '
      || case when (p_respuestas ->> 'anterior')::boolean then 'sí' else 'no' end;
  elsif v_documento.tipo = 'obligaciones_alimentarias' then
    if jsonb_typeof(p_respuestas -> 'tiene') <> 'boolean' then
      raise exception 'Respuestas inválidas' using errcode = '22023';
    end if;
    if (p_respuestas ->> 'tiene')::boolean then
      if jsonb_typeof(p_respuestas -> 'obligaciones') <> 'array'
         or jsonb_array_length(p_respuestas -> 'obligaciones') not between 1 and 10 then
        raise exception 'Agrega entre 1 y 10 obligaciones' using errcode = '22023';
      end if;
      for v_item in select * from jsonb_array_elements(p_respuestas -> 'obligaciones') loop
        if jsonb_typeof(v_item) <> 'object'
           or coalesce(char_length(trim(v_item ->> 'beneficiario')), 0) not between 2 and 120
           or coalesce(char_length(trim(v_item ->> 'relacion')), 0) not between 2 and 60
           or jsonb_typeof(v_item -> 'valor_mensual') <> 'number'
           or (v_item ->> 'valor_mensual')::numeric not between 0 and 1000000000 then
          raise exception 'Obligación incompleta' using errcode = '22023';
        end if;
      end loop;
      v_resumen := jsonb_array_length(p_respuestas -> 'obligaciones') || ' obligación(es) alimentaria(s)';
    else
      v_resumen := 'No tiene obligaciones alimentarias';
    end if;
    v_basta := true;
  else
    raise exception 'Este documento no tiene preguntas' using errcode = '22023';
  end if;

  update public.documentos_requeridos
  set respuestas = p_respuestas,
      respondido_at = case when v_basta then now() else null end
  where id = p_documento;

  perform public.registrar_historial_documento(
    v_documento.id, v_documento.cliente_id, v_documento.nombre, 'respuestas', v_resumen
  );

  if v_basta and v_documento.estado in ('pendiente', 'rechazado') then
    update public.documentos_requeridos set estado = 'cargado', cargado_at = now() where id = p_documento;
  elsif not v_basta and v_documento.estado in ('cargado', 'en_revision')
        and not exists (select 1 from public.documentos_archivos a where a.documento_id = p_documento) then
    -- Cambió a «Sí»: ahora falta cargar el formato.
    update public.documentos_requeridos set estado = 'pendiente', cargado_at = null where id = p_documento;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Informe de causas con ayuda de IA
-- ---------------------------------------------------------------------------
create table public.documentos_redacciones (
  id uuid primary key default gen_random_uuid(),
  documento_id uuid not null references public.documentos_requeridos (id) on delete cascade,
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  -- Lo que el cliente escribió con sus palabras.
  relato text not null check (char_length(relato) between 30 and 8000),
  -- Texto redactado por la IA (y luego, el aprobado por el cliente).
  texto text check (char_length(texto) <= 20000),
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'procesando', 'lista', 'fallida', 'aprobada')),
  error text check (char_length(error) <= 500),
  intentos smallint not null default 0,
  solicitado_por uuid references public.perfiles (id) on delete set null,
  aprobado_por uuid references public.perfiles (id) on delete set null,
  veracidad_confirmada_at timestamptz,
  procesando_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.documentos_redacciones is 'Solicitudes de redacción del informe de causas con IA (las procesa el worker).';

create index documentos_redacciones_documento_idx on public.documentos_redacciones (documento_id, created_at desc);
create index documentos_redacciones_pendientes_idx on public.documentos_redacciones (created_at)
  where estado = 'pendiente';

create trigger documentos_redacciones_updated_at
before update on public.documentos_redacciones
for each row execute function public.set_updated_at();

alter table public.documentos_redacciones enable row level security;
revoke all on public.documentos_redacciones from anon;
revoke insert, update, delete on public.documentos_redacciones from authenticated;

create policy "Documentos redacciones: lectura propia o del equipo"
on public.documentos_redacciones for select to authenticated
using (
  (select public.es_equipo())
  or exists (
    select 1 from public.clientes c
    where c.id = documentos_redacciones.cliente_id and c.perfil_id = (select auth.uid())
  )
);

-- ¿Hay una IA configurada y activa? (sin exponer la clave)
create function public.ia_asistente_disponible()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.crm_ajustes
    where clave = 'ia' and secreto is not null and coalesce((valor ->> 'activo')::boolean, false)
  );
$$;

create function public.informe_solicitar_redaccion(p_documento uuid, p_relato text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_documento public.documentos_requeridos%rowtype;
  v_id uuid;
begin
  select * into v_documento from public.documentos_requeridos where id = p_documento;
  if not found or v_documento.tipo <> 'informe_causas' then
    raise exception 'Documento no encontrado' using errcode = 'P0002';
  end if;
  if not exists (
    select 1 from public.clientes c
    where c.id = v_documento.cliente_id and c.perfil_id = (select auth.uid())
  ) and not (select public.es_equipo()) then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;
  if v_documento.estado = 'aprobado' then
    raise exception 'El documento ya fue aprobado' using errcode = '22023';
  end if;
  if char_length(trim(coalesce(p_relato, ''))) not between 30 and 8000 then
    raise exception 'Escribe entre 30 y 8000 caracteres' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.documentos_redacciones
    where documento_id = p_documento and estado in ('pendiente', 'procesando')
  ) then
    raise exception 'Ya estamos redactando tu informe' using errcode = '55000';
  end if;
  -- Límite de uso: 8 redacciones por documento cada 24 horas.
  if (
    select count(*) from public.documentos_redacciones
    where documento_id = p_documento and created_at > now() - interval '24 hours'
  ) >= 8 then
    raise exception 'Llegaste al límite de redacciones por hoy' using errcode = '54000';
  end if;

  insert into public.documentos_redacciones (documento_id, cliente_id, relato, solicitado_por)
  values (p_documento, v_documento.cliente_id, trim(p_relato), (select auth.uid()))
  returning id into v_id;

  perform public.registrar_historial_documento(
    v_documento.id, v_documento.cliente_id, v_documento.nombre, 'redaccion_solicitada', null
  );
  return v_id;
end;
$$;

-- El cliente aprueba el texto (editado o no) con la casilla de veracidad. La aplicación ya cargó
-- el Word y el PDF generados; el documento queda «en revisión».
create function public.informe_aprobar_redaccion(p_redaccion uuid, p_texto text, p_confirmo boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_redaccion public.documentos_redacciones%rowtype;
  v_documento public.documentos_requeridos%rowtype;
begin
  select * into v_redaccion from public.documentos_redacciones where id = p_redaccion for update;
  if not found then
    raise exception 'Redacción no encontrada' using errcode = 'P0002';
  end if;
  select * into v_documento from public.documentos_requeridos where id = v_redaccion.documento_id;
  if not exists (
    select 1 from public.clientes c
    where c.id = v_redaccion.cliente_id and c.perfil_id = (select auth.uid())
  ) then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;
  if coalesce(p_confirmo, false) is not true then
    raise exception 'Debes confirmar que la información es verdadera' using errcode = '22023';
  end if;
  if v_redaccion.estado <> 'lista' then
    raise exception 'La redacción no está lista' using errcode = '55000';
  end if;
  if char_length(trim(coalesce(p_texto, ''))) not between 50 and 20000 then
    raise exception 'El texto es demasiado corto o largo' using errcode = '22023';
  end if;
  if v_documento.estado = 'aprobado' then
    raise exception 'El documento ya fue aprobado' using errcode = '22023';
  end if;

  update public.documentos_redacciones
  set estado = 'aprobada', texto = trim(p_texto), aprobado_por = (select auth.uid()),
      veracidad_confirmada_at = now()
  where id = p_redaccion;

  perform public.registrar_historial_documento(
    v_documento.id, v_documento.cliente_id, v_documento.nombre, 'redaccion_aprobada',
    'El cliente confirmó que la información es verdadera'
  );

  update public.documentos_requeridos
  set estado = 'en_revision', cargado_at = coalesce(cargado_at, now())
  where id = v_documento.id and estado in ('pendiente', 'rechazado', 'cargado');
end;
$$;

-- ---------------------------------------------------------------------------
-- Formatos, ejemplos, guías y enlaces que el equipo puede cambiar
-- ---------------------------------------------------------------------------
create table public.documentos_recursos (
  tipo text primary key check (tipo ~ '^[a-z][a-z_]{1,39}$'),
  enlace text check (enlace ~ '^https://' and char_length(enlace) <= 300),
  -- Pasos de la guía, uno por elemento.
  guia jsonb check (
    guia is null
    or (jsonb_typeof(guia) = 'array' and jsonb_array_length(guia) <= 15 and octet_length(guia::text) <= 6000)
  ),
  formato_ruta text check (char_length(formato_ruta) <= 300),
  formato_nombre text check (char_length(formato_nombre) <= 200),
  ejemplo_ruta text check (char_length(ejemplo_ruta) <= 300),
  ejemplo_nombre text check (char_length(ejemplo_nombre) <= 200),
  actualizado_por uuid references public.perfiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

comment on table public.documentos_recursos is 'Ajustes del equipo por tipo de documento; lo que falte usa los borradores de la aplicación.';

create trigger documentos_recursos_updated_at
before update on public.documentos_recursos
for each row execute function public.set_updated_at();

alter table public.documentos_recursos enable row level security;
revoke all on public.documentos_recursos from anon;

create policy "Documentos recursos: lectura con sesión"
on public.documentos_recursos for select to authenticated
using (true);

create policy "Documentos recursos: gestión por admin"
on public.documentos_recursos for all to authenticated
using ((select public.es_admin()))
with check ((select public.es_admin()));

-- Bucket privado de formatos y ejemplos (se descargan con URL firmada).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'documentos-formatos',
  'documentos-formatos',
  false,
  10485760,
  array[
    'application/pdf',
    'image/jpeg', 'image/png',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
on conflict (id) do nothing;

create policy "Documentos formatos (storage): lectura con sesión"
on storage.objects for select to authenticated
using (bucket_id = 'documentos-formatos');

create policy "Documentos formatos (storage): gestión por admin"
on storage.objects for all to authenticated
using (bucket_id = 'documentos-formatos' and (select public.es_admin()))
with check (bucket_id = 'documentos-formatos' and (select public.es_admin()));

-- ---------------------------------------------------------------------------
-- Privilegios de las funciones
-- ---------------------------------------------------------------------------
revoke execute on function
  public.notificar_cliente(uuid, text, text, text),
  public.notificar_equipo_documentos(text, text, text),
  public.registrar_historial_documento(uuid, uuid, text, text, text),
  public.documentos_requeridos_tras_insertar(),
  public.documentos_requeridos_tras_borrar(),
  public.documentos_requeridos_tras_actualizar(),
  public.clientes_crear_lista_documentos()
from public, anon, authenticated;

revoke execute on function
  public.documentos_crear_lista_base(uuid),
  public.documento_guardar_respuestas(uuid, jsonb),
  public.ia_asistente_disponible(),
  public.informe_solicitar_redaccion(uuid, text),
  public.informe_aprobar_redaccion(uuid, text, boolean)
from public, anon;

grant execute on function
  public.documentos_crear_lista_base(uuid),
  public.documento_guardar_respuestas(uuid, jsonb),
  public.ia_asistente_disponible(),
  public.informe_solicitar_redaccion(uuid, text),
  public.informe_aprobar_redaccion(uuid, text, boolean)
to authenticated;
