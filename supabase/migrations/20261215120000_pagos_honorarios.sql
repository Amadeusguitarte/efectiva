-- ============================================================================
-- Pagos de honorarios y flujo de caja
--
-- Réplica del libro «PROGRAMACIÓN PAGOS DE HONORARIOS» del equipo:
--   pagos_planes       plan de pagos de cada cliente (hoja «Control de clientes»).
--   pagos_cuotas       cuotas programadas, editables una a una para reprogramar o registrar
--                      acuerdos de pago (hoja de programación mensual).
--   pagos_recibidos    pagos del cliente con su soporte (bucket privado «soportes-pago»). Se
--                      aplican a las cuotas en orden de vencimiento (lo calcula la aplicación).
--   caja_movimientos   ingresos y gastos de la firma (hoja «Flujo de caja»). Cada pago recibido
--                      crea su ingreso en la misma operación y lo mantiene sincronizado.
--   pagos_ajustes      fila única: medios de pago que ve el cliente y días de aviso.
--
-- Seguridad: el cliente solo lee su plan, sus cuotas y sus pagos (y el texto de medios de
-- pago); la caja y los soportes son solo del equipo.
-- ============================================================================

create type public.estado_plan_pago as enum ('activo', 'pagado', 'cancelado');
create type public.concepto_cuota as enum ('honorarios', 'centro_conciliacion', 'otro');
create type public.medio_pago as enum (
  'nequi',
  'bancolombia',
  'banco_bogota',
  'efectivo',
  'transferencia',
  'otro'
);
create type public.tipo_movimiento_caja as enum ('ingreso', 'gasto');

-- ---------------------------------------------------------------------------
-- pagos_planes (uno por cliente)
-- ---------------------------------------------------------------------------
create table public.pagos_planes (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null unique references public.clientes (id) on delete cascade,
  fecha_ingreso date not null,
  valor_contrato numeric(15, 2) not null check (valor_contrato >= 0),
  cuota_inicial numeric(15, 2) not null default 0 check (cuota_inicial >= 0),
  numero_cuotas integer not null check (numero_cuotas between 1 and 120),
  valor_cuota numeric(15, 2) not null check (valor_cuota > 0),
  valor_ultima_cuota numeric(15, 2) check (valor_ultima_cuota > 0),
  primer_vencimiento date not null,
  dia_pago smallint not null check (dia_pago between 1 and 31),
  estado public.estado_plan_pago not null default 'activo',
  notas text check (char_length(notas) <= 2000),
  actualizado_por uuid references public.perfiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Destino de la llave compuesta de pagos_recibidos (el pago y su plan son del mismo cliente).
  unique (id, cliente_id)
);

comment on table public.pagos_planes is 'Plan de pagos de honorarios de cada cliente.';
comment on column public.pagos_planes.valor_ultima_cuota is 'Última cuota diferente (null = igual a valor_cuota).';
comment on column public.pagos_planes.dia_pago is 'Día del mes en que vencen las cuotas.';

create trigger pagos_planes_set_updated_at
before update on public.pagos_planes
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- pagos_cuotas (programación)
-- ---------------------------------------------------------------------------
create table public.pagos_cuotas (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.pagos_planes (id) on delete cascade,
  orden smallint not null check (orden between 0 and 500),
  etiqueta text not null check (char_length(etiqueta) between 1 and 40),
  vencimiento date not null,
  valor numeric(15, 2) not null check (valor > 0),
  concepto public.concepto_cuota not null default 'honorarios',
  nota text check (char_length(nota) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (plan_id, orden)
);

comment on table public.pagos_cuotas is 'Cuotas programadas de cada plan de pagos.';
comment on column public.pagos_cuotas.etiqueta is 'Como en el Excel: «Inicial», «3/21», «Abono 1/5».';

create index pagos_cuotas_vencimiento_idx on public.pagos_cuotas (vencimiento);

create trigger pagos_cuotas_set_updated_at
before update on public.pagos_cuotas
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- pagos_recibidos
-- ---------------------------------------------------------------------------
create table public.pagos_recibidos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  plan_id uuid not null,
  fecha date not null,
  valor numeric(15, 2) not null check (valor > 0),
  medio public.medio_pago not null default 'transferencia',
  referencia text check (char_length(referencia) <= 120),
  soporte_path text check (char_length(soporte_path) <= 300),
  soporte_nombre text check (char_length(soporte_nombre) <= 200),
  nota text check (char_length(nota) <= 500),
  registrado_por uuid references public.perfiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Sin acción en cascada: un plan con pagos no se puede borrar (se cancela). Al borrar el
  -- cliente, plan y pagos se van juntos por su propia llave a clientes.
  foreign key (plan_id, cliente_id) references public.pagos_planes (id, cliente_id)
);

comment on table public.pagos_recibidos is 'Pagos de honorarios recibidos de cada cliente.';
comment on column public.pagos_recibidos.soporte_path is 'Ruta del soporte en el bucket "soportes-pago".';

create index pagos_recibidos_cliente_idx on public.pagos_recibidos (cliente_id, fecha desc);
create index pagos_recibidos_plan_idx on public.pagos_recibidos (plan_id);

create trigger pagos_recibidos_set_updated_at
before update on public.pagos_recibidos
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- caja_movimientos (flujo de caja)
-- ---------------------------------------------------------------------------
create table public.caja_movimientos (
  id uuid primary key default gen_random_uuid(),
  fecha date not null,
  concepto text not null check (char_length(concepto) between 1 and 200),
  categoria text not null default 'Otro' check (char_length(categoria) between 1 and 60),
  tipo public.tipo_movimiento_caja not null,
  valor numeric(15, 2) not null check (valor > 0),
  comprobante_path text check (char_length(comprobante_path) <= 300),
  comprobante_nombre text check (char_length(comprobante_nombre) <= 200),
  nota text check (char_length(nota) <= 500),
  -- Ingreso creado por un pago de cliente. Si se borra el cliente, el ingreso se conserva en la
  -- caja (ya ocurrió) y pierde el vínculo; si se borra solo el pago, se borra también.
  pago_id uuid unique references public.pagos_recibidos (id) on delete set null,
  registrado_por uuid references public.perfiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.caja_movimientos is 'Ingresos y gastos de la firma (flujo de caja).';
comment on column public.caja_movimientos.valor is 'Siempre positivo; el signo lo da el tipo.';

create index caja_movimientos_fecha_idx on public.caja_movimientos (fecha, created_at);

create trigger caja_movimientos_set_updated_at
before update on public.caja_movimientos
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- pagos_ajustes (fila única)
-- ---------------------------------------------------------------------------
create table public.pagos_ajustes (
  id boolean primary key default true check (id),
  medios_pago text check (char_length(medios_pago) <= 4000),
  dias_aviso smallint not null default 5 check (dias_aviso between 0 and 60),
  actualizado_por uuid references public.perfiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

comment on table public.pagos_ajustes is 'Medios de pago que ve el cliente y días de aviso de «Próximo a vencer».';

insert into public.pagos_ajustes (id) values (true);

create trigger pagos_ajustes_set_updated_at
before update on public.pagos_ajustes
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Ingreso en caja de cada pago recibido
-- ---------------------------------------------------------------------------
create function public.pagos_sincronizar_caja()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nombre text;
begin
  if tg_op = 'DELETE' then
    -- Solo cuando se borra el pago directamente; si viene en cascada del cliente, el ingreso
    -- se queda en la caja (pierde el vínculo por on delete set null).
    if pg_trigger_depth() = 1 then
      delete from public.caja_movimientos where pago_id = old.id;
    end if;
    return old;
  end if;

  select c.nombre_completo into v_nombre from public.clientes c where c.id = new.cliente_id;

  if tg_op = 'INSERT' then
    insert into public.caja_movimientos (fecha, concepto, categoria, tipo, valor, pago_id, registrado_por)
    values (
      new.fecha,
      left('Pago de honorarios · ' || coalesce(v_nombre, 'cliente'), 200),
      'Cuota',
      'ingreso',
      new.valor,
      new.id,
      new.registrado_por
    );
  elsif new.fecha is distinct from old.fecha or new.valor is distinct from old.valor then
    update public.caja_movimientos
    set fecha = new.fecha, valor = new.valor
    where pago_id = new.id;
  end if;
  return new;
end;
$$;

create trigger pagos_recibidos_caja
after insert or update on public.pagos_recibidos
for each row execute function public.pagos_sincronizar_caja();

create trigger pagos_recibidos_caja_borrar
before delete on public.pagos_recibidos
for each row execute function public.pagos_sincronizar_caja();

-- ---------------------------------------------------------------------------
-- Guardar el plan y su programación en una sola operación
--   p_plan:   objeto con los campos del plan (null = conservar el plan y solo reemplazar cuotas).
--   p_cuotas: arreglo de cuotas que reemplaza toda la programación (null = conservarla).
-- ---------------------------------------------------------------------------
create function public.guardar_plan_pagos(
  p_cliente_id uuid,
  p_plan jsonb default null,
  p_cuotas jsonb default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_plan_id uuid;
begin
  if not (select public.es_admin()) then
    raise insufficient_privilege using message = 'Solo el equipo puede guardar planes de pago.';
  end if;
  if p_plan is not null and jsonb_typeof(p_plan) is distinct from 'object' then
    raise exception 'Formato de plan no válido.';
  end if;
  if p_cuotas is not null and jsonb_typeof(p_cuotas) is distinct from 'array' then
    raise exception 'Formato de cuotas no válido.';
  end if;

  if p_plan is not null then
    insert into public.pagos_planes as p (
      cliente_id, fecha_ingreso, valor_contrato, cuota_inicial, numero_cuotas, valor_cuota,
      valor_ultima_cuota, primer_vencimiento, dia_pago, estado, notas, actualizado_por
    )
    values (
      p_cliente_id,
      (p_plan ->> 'fecha_ingreso')::date,
      (p_plan ->> 'valor_contrato')::numeric,
      coalesce((p_plan ->> 'cuota_inicial')::numeric, 0),
      (p_plan ->> 'numero_cuotas')::integer,
      (p_plan ->> 'valor_cuota')::numeric,
      (p_plan ->> 'valor_ultima_cuota')::numeric,
      (p_plan ->> 'primer_vencimiento')::date,
      (p_plan ->> 'dia_pago')::smallint,
      coalesce((p_plan ->> 'estado')::public.estado_plan_pago, 'activo'),
      p_plan ->> 'notas',
      (select auth.uid())
    )
    on conflict (cliente_id) do update set
      fecha_ingreso = excluded.fecha_ingreso,
      valor_contrato = excluded.valor_contrato,
      cuota_inicial = excluded.cuota_inicial,
      numero_cuotas = excluded.numero_cuotas,
      valor_cuota = excluded.valor_cuota,
      valor_ultima_cuota = excluded.valor_ultima_cuota,
      primer_vencimiento = excluded.primer_vencimiento,
      dia_pago = excluded.dia_pago,
      estado = excluded.estado,
      notas = excluded.notas,
      actualizado_por = excluded.actualizado_por
    returning p.id into v_plan_id;
  else
    select p.id into v_plan_id from public.pagos_planes p where p.cliente_id = p_cliente_id;
    if v_plan_id is null then
      raise exception 'El cliente no tiene plan de pagos.';
    end if;
    update public.pagos_planes set actualizado_por = (select auth.uid()) where id = v_plan_id;
  end if;

  if p_cuotas is not null then
    delete from public.pagos_cuotas where plan_id = v_plan_id;
    insert into public.pagos_cuotas (plan_id, orden, etiqueta, vencimiento, valor, concepto, nota)
    select
      v_plan_id,
      c.orden,
      c.etiqueta,
      c.vencimiento,
      c.valor,
      coalesce(c.concepto, 'honorarios'),
      nullif(c.nota, '')
    from jsonb_to_recordset(p_cuotas) as c(
      orden smallint,
      etiqueta text,
      vencimiento date,
      valor numeric,
      concepto public.concepto_cuota,
      nota text
    );
  end if;

  return v_plan_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privilegios
-- ---------------------------------------------------------------------------
revoke all on public.pagos_planes, public.pagos_cuotas, public.pagos_recibidos,
  public.caja_movimientos, public.pagos_ajustes from anon;

-- La fila de ajustes no se crea ni se borra desde la aplicación.
revoke insert, delete on public.pagos_ajustes from authenticated;

revoke execute on function public.pagos_sincronizar_caja() from public, anon, authenticated;
revoke execute on function public.guardar_plan_pagos(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.guardar_plan_pagos(uuid, jsonb, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.pagos_planes enable row level security;
alter table public.pagos_cuotas enable row level security;
alter table public.pagos_recibidos enable row level security;
alter table public.caja_movimientos enable row level security;
alter table public.pagos_ajustes enable row level security;

-- pagos_planes
create policy "Planes de pago: lectura del propio o equipo"
on public.pagos_planes for select to authenticated
using (
  (select public.es_admin())
  or exists (
    select 1 from public.clientes c
    where c.id = pagos_planes.cliente_id and c.perfil_id = (select auth.uid())
  )
);

create policy "Planes de pago: escritura del equipo"
on public.pagos_planes for all to authenticated
using ((select public.es_admin()))
with check ((select public.es_admin()));

-- pagos_cuotas
create policy "Cuotas: lectura del propio plan o equipo"
on public.pagos_cuotas for select to authenticated
using (
  (select public.es_admin())
  or exists (
    select 1
    from public.pagos_planes p
    join public.clientes c on c.id = p.cliente_id
    where p.id = pagos_cuotas.plan_id and c.perfil_id = (select auth.uid())
  )
);

create policy "Cuotas: escritura del equipo"
on public.pagos_cuotas for all to authenticated
using ((select public.es_admin()))
with check ((select public.es_admin()));

-- pagos_recibidos
create policy "Pagos: lectura de los propios o equipo"
on public.pagos_recibidos for select to authenticated
using (
  (select public.es_admin())
  or exists (
    select 1 from public.clientes c
    where c.id = pagos_recibidos.cliente_id and c.perfil_id = (select auth.uid())
  )
);

create policy "Pagos: escritura del equipo"
on public.pagos_recibidos for all to authenticated
using ((select public.es_admin()))
with check ((select public.es_admin()));

-- caja_movimientos
create policy "Caja: solo el equipo"
on public.caja_movimientos for all to authenticated
using ((select public.es_admin()))
with check ((select public.es_admin()));

-- pagos_ajustes: los clientes leen los medios de pago; solo el equipo los cambia.
create policy "Ajustes de pagos: lectura autenticada"
on public.pagos_ajustes for select to authenticated
using (true);

create policy "Ajustes de pagos: edición del equipo"
on public.pagos_ajustes for update to authenticated
using ((select public.es_admin()))
with check ((select public.es_admin()));

-- ---------------------------------------------------------------------------
-- Storage: soportes de pagos y comprobantes de caja (bucket privado, solo el equipo)
-- Rutas: {cliente_id}/{archivo} para pagos de clientes; caja/{archivo} para la caja.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'soportes-pago',
  'soportes-pago',
  false,
  10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do nothing;

create policy "Soportes de pago (storage): solo el equipo"
on storage.objects for all to authenticated
using (bucket_id = 'soportes-pago' and (select public.es_admin()))
with check (bucket_id = 'soportes-pago' and (select public.es_admin()));
