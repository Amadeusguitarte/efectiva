-- ============================================================================
-- Borrado de clientes con historial
--
--   clientes_borrados   historial de borrados: quién era el cliente, quién lo borró, cuándo,
--                       por qué y un resumen de lo que tenía. Solo lo lee el equipo; nadie lo
--                       edita ni lo borra desde la aplicación.
--   borrar_cliente()    borra el expediente en una sola transacción: registra el historial,
--                       elimina el expediente (propuesta, matriz, documentos, plan y pagos caen
--                       en cascada) y la cuenta del portal del cliente, si la tenía.
--
-- Qué se conserva: los ingresos ya registrados en el flujo de caja (dinero que sí entró; quedan
-- sin vínculo con el pago) y los casos del CRM (quedan sin cliente). Los archivos de Storage
-- (documentos, soportes de pago y PDF de la propuesta) los elimina la aplicación después,
-- porque Storage no se puede vaciar desde SQL.
-- ============================================================================

create table public.clientes_borrados (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null,
  nombre_completo text not null,
  email text,
  tipo_documento public.tipo_documento,
  numero_documento text,
  motivo text not null check (char_length(motivo) between 5 and 500),
  resumen jsonb not null default '{}'::jsonb,
  borrado_por uuid references public.perfiles (id) on delete set null,
  borrado_por_nombre text,
  created_at timestamptz not null default now()
);

comment on table public.clientes_borrados is 'Historial de clientes eliminados por el equipo.';
comment on column public.clientes_borrados.cliente_id is 'Id que tenía el expediente (ya no existe).';
comment on column public.clientes_borrados.resumen is
  'Lo que tenía al borrarse: estado de la propuesta, documentos, archivos, pagos y cuenta del portal.';

create index clientes_borrados_created_at_idx on public.clientes_borrados (created_at desc);

alter table public.clientes_borrados enable row level security;

create policy "Clientes borrados: lectura del equipo"
on public.clientes_borrados for select to authenticated
using ((select public.es_admin()));

-- Solo se escribe desde borrar_cliente() (SECURITY DEFINER).
revoke all on public.clientes_borrados from anon;
revoke insert, update, delete on public.clientes_borrados from authenticated;

-- ---------------------------------------------------------------------------
-- borrar_cliente(cliente, motivo) → id del registro en el historial
-- ---------------------------------------------------------------------------
create function public.borrar_cliente(p_cliente_id uuid, p_motivo text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := (select auth.uid());
  v_cliente public.clientes%rowtype;
  v_motivo text := btrim(coalesce(p_motivo, ''));
  v_resumen jsonb;
  v_historial uuid;
  v_cuenta_borrada boolean := false;
begin
  if not (select public.es_admin()) then
    raise insufficient_privilege using message = 'Solo el equipo puede eliminar clientes.';
  end if;
  if char_length(v_motivo) not between 5 and 500 then
    raise check_violation using message = 'Escribe el motivo del borrado (entre 5 y 500 caracteres).';
  end if;

  select * into v_cliente from public.clientes where id = p_cliente_id for update;
  if not found then
    raise no_data_found using message = 'El cliente no existe o ya fue eliminado.';
  end if;

  v_resumen := jsonb_build_object(
    'cliente_desde', v_cliente.created_at,
    'origen', v_cliente.origen,
    'estado_propuesta', (select p.estado from public.propuestas p where p.cliente_id = p_cliente_id),
    'tenia_matriz', exists (select 1 from public.diagnosticos d where d.cliente_id = p_cliente_id),
    'documentos', (select count(*) from public.documentos_requeridos d where d.cliente_id = p_cliente_id),
    'archivos', (select count(*) from public.documentos_archivos a where a.cliente_id = p_cliente_id),
    'pagos', (select count(*) from public.pagos_recibidos r where r.cliente_id = p_cliente_id),
    'total_pagado', (
      select coalesce(sum(r.valor), 0) from public.pagos_recibidos r where r.cliente_id = p_cliente_id
    ),
    'tenia_cuenta', v_cliente.perfil_id is not null
  );

  insert into public.clientes_borrados (
    cliente_id, nombre_completo, email, tipo_documento, numero_documento, motivo, resumen,
    borrado_por, borrado_por_nombre
  )
  values (
    v_cliente.id, v_cliente.nombre_completo, v_cliente.email, v_cliente.tipo_documento,
    v_cliente.numero_documento, v_motivo, v_resumen, v_admin,
    (select coalesce(nullif(btrim(pf.nombre_completo), ''), pf.email)
     from public.perfiles pf where pf.id = v_admin)
  )
  returning id into v_historial;

  -- Avisos del equipo que apuntan a la ficha que va a desaparecer.
  delete from public.crm_notificaciones where enlace like '%' || p_cliente_id::text || '%';

  -- Propuesta, matriz, redacción, notas, documentos, plan y pagos caen en cascada. Los ingresos
  -- de caja de sus pagos se conservan (ver pagos_sincronizar_caja: solo los borra un borrado
  -- directo del pago, no uno en cascada).
  delete from public.clientes where id = p_cliente_id;

  -- Cuenta del portal: solo si es de un cliente (nunca la de alguien del equipo). Si al volver
  -- a entrar con Google la persona no tiene expediente, se le abre uno nuevo.
  if v_cliente.perfil_id is not null and exists (
    select 1 from public.perfiles pf where pf.id = v_cliente.perfil_id and pf.rol = 'cliente'
  ) then
    begin
      delete from auth.users where id = v_cliente.perfil_id;
      v_cuenta_borrada := true;
    exception when insufficient_privilege then
      -- Sin permiso sobre auth.users la cuenta queda sin expediente; el historial lo indica.
      v_cuenta_borrada := false;
    end;
  end if;

  update public.clientes_borrados
  set resumen = resumen || jsonb_build_object('cuenta_eliminada', v_cuenta_borrada)
  where id = v_historial;

  return v_historial;
end;
$$;

comment on function public.borrar_cliente(uuid, text) is
  'Elimina un cliente con todo su expediente y deja constancia en clientes_borrados. Solo admin.';

revoke execute on function public.borrar_cliente(uuid, text) from public, anon;
grant execute on function public.borrar_cliente(uuid, text) to authenticated;
