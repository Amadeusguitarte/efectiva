-- ---------------------------------------------------------------------------
-- Propuesta con IA
--
-- 1. Ajustes de la propuesta (clave 'propuesta' en crm_ajustes): interruptor y prompt oficial.
--    El prompt vive en la base y no en el repositorio (es público). La IA usa el proveedor, el
--    modelo y la clave de API guardados en la clave 'ia'.
-- 2. Matriz: número de pagos en que se divide el centro de conciliación.
-- 3. Redacción: último borrador de la IA (puntos 1 a 4 y el análisis después de la tabla), su
--    estado y la huella de los datos con que se redactó. El texto que el equipo edita sigue en las
--    columnas de siempre y siempre tiene prioridad.
-- 4. Bucket privado "configuracion" para la firma escaneada de la abogada (solo el equipo).
-- ---------------------------------------------------------------------------

-- 1. Ajustes de la propuesta -------------------------------------------------
alter table public.crm_ajustes drop constraint crm_ajustes_clave_check;
alter table public.crm_ajustes add constraint crm_ajustes_clave_check
  check (clave in ('ia', 'correo', 'whatsapp', 'propuesta'));

insert into public.crm_ajustes (clave, valor)
values ('propuesta', '{"activo": true}'::jsonb)
on conflict (clave) do nothing;

-- 2. Pagos del centro de conciliación ----------------------------------------
alter table public.diagnosticos
  add column cuotas_centro_conciliacion integer not null default 1
    check (cuotas_centro_conciliacion between 1 and 24);

comment on column public.diagnosticos.cuotas_centro_conciliacion is
  'Número de pagos mensuales en que se divide el valor del centro de conciliación.';

-- Misma función que en 20260919120000_matriz_diagnostico.sql, ahora con cuotas_centro_conciliacion.
create or replace function public.guardar_diagnostico(
  p_cliente_id uuid,
  p_diagnostico jsonb,
  p_obligaciones jsonb,
  p_actualizado_en timestamptz default null
)
returns table (id uuid, propuesta_en_diagnostico boolean)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_actualizado_en timestamptz;
  v_propuesta boolean := false;
begin
  if not (select public.es_admin()) then
    raise insufficient_privilege using message = 'Solo el equipo puede guardar diagnósticos.';
  end if;
  if jsonb_typeof(p_diagnostico) is distinct from 'object'
     or jsonb_typeof(p_obligaciones) is distinct from 'array' then
    raise exception 'Formato de diagnóstico no válido.';
  end if;

  -- Bloquea la fila (si existe) mientras dura el guardado y comprueba la versión.
  select d.updated_at into v_actualizado_en
  from public.diagnosticos d
  where d.cliente_id = p_cliente_id
  for update;

  if p_actualizado_en is not null and v_actualizado_en is distinct from p_actualizado_en then
    raise exception 'La matriz fue modificada por otra persona. Recarga la página para ver los cambios.'
      using errcode = '40001';
  end if;

  insert into public.diagnosticos as d (
    cliente_id, ocupacion, ingresos_mensuales, gastos_mensuales, bienes, estado_civil,
    tipo_servicio, porcentaje_honorarios, cuotas_honorarios, requiere_centro_conciliacion,
    descuento_centro_conciliacion, cuotas_centro_conciliacion, observaciones_juridicas,
    situacion_urgencia, objetivo_cliente, actualizado_por
  )
  values (
    p_cliente_id,
    p_diagnostico ->> 'ocupacion',
    (p_diagnostico ->> 'ingresos_mensuales')::numeric,
    (p_diagnostico ->> 'gastos_mensuales')::numeric,
    p_diagnostico ->> 'bienes',
    (p_diagnostico ->> 'estado_civil')::public.estado_civil,
    (p_diagnostico ->> 'tipo_servicio')::public.tipo_servicio,
    coalesce((p_diagnostico ->> 'porcentaje_honorarios')::numeric, 5),
    coalesce((p_diagnostico ->> 'cuotas_honorarios')::integer, 1),
    coalesce((p_diagnostico ->> 'requiere_centro_conciliacion')::boolean, false),
    coalesce((p_diagnostico ->> 'descuento_centro_conciliacion')::numeric, 0),
    coalesce((p_diagnostico ->> 'cuotas_centro_conciliacion')::integer, 1),
    p_diagnostico ->> 'observaciones_juridicas',
    p_diagnostico ->> 'situacion_urgencia',
    p_diagnostico ->> 'objetivo_cliente',
    (select auth.uid())
  )
  on conflict (cliente_id) do update set
    ocupacion = excluded.ocupacion,
    ingresos_mensuales = excluded.ingresos_mensuales,
    gastos_mensuales = excluded.gastos_mensuales,
    bienes = excluded.bienes,
    estado_civil = excluded.estado_civil,
    tipo_servicio = excluded.tipo_servicio,
    porcentaje_honorarios = excluded.porcentaje_honorarios,
    cuotas_honorarios = excluded.cuotas_honorarios,
    requiere_centro_conciliacion = excluded.requiere_centro_conciliacion,
    descuento_centro_conciliacion = excluded.descuento_centro_conciliacion,
    cuotas_centro_conciliacion = excluded.cuotas_centro_conciliacion,
    observaciones_juridicas = excluded.observaciones_juridicas,
    situacion_urgencia = excluded.situacion_urgencia,
    objetivo_cliente = excluded.objetivo_cliente,
    actualizado_por = excluded.actualizado_por
  returning d.id into v_id;

  delete from public.obligaciones o where o.diagnostico_id = v_id;

  insert into public.obligaciones (
    diagnostico_id, orden, acreedor, concepto, capital, intereses, mora, dias_mora,
    descuento_nomina, tipo_garantia, clase
  )
  select
    v_id,
    o.orden::smallint,
    o.valor ->> 'acreedor',
    o.valor ->> 'concepto',
    coalesce((o.valor ->> 'capital')::numeric, 0),
    coalesce((o.valor ->> 'intereses')::numeric, 0),
    coalesce((o.valor ->> 'mora')::public.mora_obligacion, 'al_dia'),
    (o.valor ->> 'dias_mora')::integer,
    coalesce((o.valor ->> 'descuento_nomina')::boolean, false),
    coalesce((o.valor ->> 'tipo_garantia')::public.tipo_garantia, 'sin_garantia'),
    coalesce((o.valor ->> 'clase')::public.clase_credito, 'quinta')
  from jsonb_array_elements(p_obligaciones) with ordinality as o (valor, orden);

  -- Un caso que todavía estaba "pendiente" pasa a "en diagnóstico" (el cliente lo ve).
  update public.propuestas p
  set estado = 'en_diagnostico'
  where p.cliente_id = p_cliente_id and p.estado = 'pendiente';
  v_propuesta := found;

  return query select v_id, v_propuesta;
end;
$$;

revoke execute on function public.guardar_diagnostico(uuid, jsonb, jsonb, timestamptz) from public, anon;
grant execute on function public.guardar_diagnostico(uuid, jsonb, jsonb, timestamptz) to authenticated;

-- 3. Redacción con IA ----------------------------------------------------------
alter table public.propuesta_redacciones
  add column analisis_acreencias text check (char_length(analisis_acreencias) <= 8000),
  add column ia_estado text check (ia_estado in ('redactando', 'lista', 'error')),
  add column ia_textos jsonb
    check (ia_textos is null or (jsonb_typeof(ia_textos) = 'object' and octet_length(ia_textos::text) <= 60000)),
  add column ia_huella text check (char_length(ia_huella) <= 64),
  add column ia_proveedor text check (char_length(ia_proveedor) <= 40),
  add column ia_modelo text check (char_length(ia_modelo) <= 120),
  add column ia_error text check (char_length(ia_error) <= 1000),
  add column ia_solicitada_at timestamptz,
  add column ia_redactada_at timestamptz,
  add column equipo_actualizado_at timestamptz;

comment on column public.propuesta_redacciones.analisis_acreencias is
  'Párrafo después de la tabla (mora y elegibilidad); null = texto sugerido.';
comment on column public.propuesta_redacciones.ia_estado is
  'Último intento de la IA: redactando (en curso), lista (ia_textos es de ese intento) o error.';
comment on column public.propuesta_redacciones.ia_textos is
  'Último borrador de la IA: estado, inconsistencias, textos de los puntos 1 a 4 y la huella de los datos con que se redactó.';
comment on column public.propuesta_redacciones.ia_huella is
  'Huella de los datos (matriz, tratamiento y prompt) del último intento, terminado o no.';
comment on column public.propuesta_redacciones.equipo_actualizado_at is
  'Última vez que el equipo guardó los textos (updated_at también cambia con la IA).';

-- Marca el inicio de una redacción con IA para los datos con huella p_huella. Devuelve false si
-- ya hay una en curso (de menos de 4 minutos), para que dos pestañas o dos guardados seguidos no
-- paguen dos veces la misma.
create function public.reservar_redaccion_ia(p_cliente_id uuid, p_huella text)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_estado text;
  v_solicitada timestamptz;
begin
  if not (select public.es_admin()) then
    raise insufficient_privilege using message = 'Solo el equipo puede redactar propuestas.';
  end if;

  insert into public.propuesta_redacciones (cliente_id)
  values (p_cliente_id)
  on conflict (cliente_id) do nothing;

  select r.ia_estado, r.ia_solicitada_at into v_estado, v_solicitada
  from public.propuesta_redacciones r
  where r.cliente_id = p_cliente_id
  for update;

  if v_estado = 'redactando' and v_solicitada > now() - interval '4 minutes' then
    return false;
  end if;

  update public.propuesta_redacciones r
  set ia_estado = 'redactando', ia_solicitada_at = now(), ia_error = null, ia_huella = p_huella
  where r.cliente_id = p_cliente_id;
  return true;
end;
$$;

comment on function public.reservar_redaccion_ia(uuid, text) is
  'Inicia una redacción con IA si no hay otra en curso; solo el equipo.';

revoke execute on function public.reservar_redaccion_ia(uuid, text) from public, anon;
grant execute on function public.reservar_redaccion_ia(uuid, text) to authenticated;

-- 4. Firma de la abogada -------------------------------------------------------
-- Ruta: firma/{archivo}.png|jpg. Solo el equipo la sube, la ve y la usa en el PDF.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('configuracion', 'configuracion', false, 1048576, array['image/png', 'image/jpeg'])
on conflict (id) do nothing;

create policy "Configuración (storage): solo el equipo"
on storage.objects for all to authenticated
using (bucket_id = 'configuracion' and (select public.es_admin()))
with check (bucket_id = 'configuracion' and (select public.es_admin()));
