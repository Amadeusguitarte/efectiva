-- ============================================================================
-- Documentos requeridos del cliente
--
--   documentos_requeridos  lo que el equipo pide a cada cliente (calculado desde la matriz
--                          de diagnóstico o agregado a mano) y el estado de cada documento.
--   documentos_archivos    archivos que sube el cliente (o el equipo) para cada documento;
--                          puede haber varios (p. ej. la cédula por ambas caras).
--
-- Flujo: el cliente sube uno o varios archivos → el documento pasa a «cargado» y se avisa al
-- equipo → el equipo lo aprueba o lo rechaza con un motivo → si lo rechaza, el cliente vuelve
-- a cargarlo. El cliente nunca cambia estados: los cambia la base (triggers) o el equipo.
--
-- Storage: bucket privado «documentos-clientes». Ruta: {cliente_id}/{documento_id}/{archivo}.
-- ============================================================================

create type public.estado_documento as enum ('pendiente', 'cargado', 'aprobado', 'rechazado');

-- ---------------------------------------------------------------------------
-- documentos_requeridos
-- ---------------------------------------------------------------------------
create table public.documentos_requeridos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  -- Código del catálogo de la aplicación (cedula, redam, certificado_deuda…).
  tipo text not null check (tipo ~ '^[a-z][a-z_]{1,39}$'),
  nombre text not null check (char_length(nombre) between 2 and 160),
  -- A qué se refiere cuando hay varios del mismo tipo (p. ej. el acreedor).
  referencia text check (char_length(referencia) between 1 and 160),
  -- Indicaciones adicionales del equipo para este cliente.
  instrucciones text check (char_length(instrucciones) <= 2000),
  obligatorio boolean not null default true,
  orden smallint not null default 100 check (orden between 0 and 1000),
  origen text not null default 'equipo' check (origen in ('automatico', 'equipo')),
  estado public.estado_documento not null default 'pendiente',
  motivo_rechazo text check (char_length(motivo_rechazo) between 1 and 500),
  cargado_at timestamptz,
  revisado_por uuid references public.perfiles (id) on delete set null,
  revisado_at timestamptz,
  creado_por uuid references public.perfiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint documentos_rechazo_con_motivo check (
    estado <> 'rechazado' or motivo_rechazo is not null
  )
);

comment on table public.documentos_requeridos is 'Documentos que el equipo pide a cada cliente y su estado de revisión.';
comment on column public.documentos_requeridos.origen is 'automatico: calculado desde la matriz de diagnóstico; equipo: pedido a mano.';

create index documentos_requeridos_cliente_idx on public.documentos_requeridos (cliente_id, orden);
create index documentos_requeridos_estado_idx on public.documentos_requeridos (estado, cargado_at);
-- La lista automática no se duplica al volver a calcularla.
create unique index documentos_requeridos_automaticos_key
  on public.documentos_requeridos (cliente_id, tipo, (lower(coalesce(referencia, ''))))
  where origen = 'automatico';

-- Mantiene la fecha de revisión y limpia el motivo cuando deja de estar rechazado.
create function public.documentos_requeridos_antes_de_guardar()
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
  return new;
end;
$$;

create trigger documentos_requeridos_antes_de_guardar
before insert or update on public.documentos_requeridos
for each row execute function public.documentos_requeridos_antes_de_guardar();

-- ---------------------------------------------------------------------------
-- documentos_archivos
-- ---------------------------------------------------------------------------
create table public.documentos_archivos (
  id uuid primary key default gen_random_uuid(),
  documento_id uuid not null references public.documentos_requeridos (id) on delete cascade,
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  ruta text not null unique check (char_length(ruta) between 10 and 300),
  nombre_original text not null check (char_length(nombre_original) between 1 and 200),
  tipo_mime text not null check (
    tipo_mime in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif')
  ),
  tamano bigint not null check (tamano between 1 and 15728640),
  subido_por uuid references public.perfiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint documentos_archivos_ruta_del_documento check (
    split_part(ruta, '/', 1) = cliente_id::text and split_part(ruta, '/', 2) = documento_id::text
  )
);

comment on table public.documentos_archivos is 'Archivos cargados para cada documento requerido (bucket documentos-clientes).';
comment on column public.documentos_archivos.ruta is 'Ruta en el bucket privado: {cliente_id}/{documento_id}/{archivo}.';

create index documentos_archivos_documento_idx on public.documentos_archivos (documento_id, created_at);
create index documentos_archivos_cliente_idx on public.documentos_archivos (cliente_id);

-- El cliente y el autor salen del documento y de la sesión, nunca de lo que envía el usuario.
create function public.documentos_archivos_antes_de_insertar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.cliente_id = (
    select d.cliente_id from public.documentos_requeridos d where d.id = new.documento_id
  );
  new.subido_por = (select auth.uid());
  return new;
end;
$$;

create trigger documentos_archivos_antes_de_insertar
before insert on public.documentos_archivos
for each row execute function public.documentos_archivos_antes_de_insertar();

-- Al cargar un archivo, el documento queda «cargado» (por revisar) y, si lo subió el cliente,
-- se avisa al equipo. SECURITY DEFINER: el cliente no puede cambiar estados ni notificar.
create function public.documentos_archivos_al_insertar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_documento public.documentos_requeridos%rowtype;
  v_cliente text;
  v_perfil uuid;
begin
  select * into v_documento from public.documentos_requeridos where id = new.documento_id;
  if not found or v_documento.estado in ('cargado', 'aprobado') then
    return new;
  end if;

  update public.documentos_requeridos
  set estado = 'cargado', cargado_at = now()
  where id = new.documento_id;

  if (select public.es_admin()) then
    return new;
  end if;

  select nombre_completo into v_cliente from public.clientes where id = new.cliente_id;
  for v_perfil in select id from public.perfiles where rol = 'admin' loop
    insert into public.crm_notificaciones (perfil_id, titulo, cuerpo, enlace)
    values (
      v_perfil,
      'Documento por revisar',
      left(coalesce(v_cliente, 'Un cliente') || ' cargó «' || v_documento.nombre || '».', 1000),
      '/admin/clientes/' || new.cliente_id || '#documentos'
    );
  end loop;
  return new;
end;
$$;

create trigger documentos_archivos_al_insertar
after insert on public.documentos_archivos
for each row execute function public.documentos_archivos_al_insertar();

-- Si se borran todos los archivos de un documento que esperaba revisión, vuelve a «pendiente».
create function public.documentos_archivos_al_borrar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.documentos_requeridos d
  set estado = 'pendiente', cargado_at = null
  where d.id = old.documento_id
    and d.estado = 'cargado'
    and not exists (select 1 from public.documentos_archivos a where a.documento_id = d.id);
  return old;
end;
$$;

create trigger documentos_archivos_al_borrar
after delete on public.documentos_archivos
for each row execute function public.documentos_archivos_al_borrar();

-- ---------------------------------------------------------------------------
-- Privilegios y RLS
-- ---------------------------------------------------------------------------
revoke all on public.documentos_requeridos, public.documentos_archivos from anon;

revoke execute on function
  public.documentos_requeridos_antes_de_guardar(),
  public.documentos_archivos_antes_de_insertar(),
  public.documentos_archivos_al_insertar(),
  public.documentos_archivos_al_borrar()
from public, anon, authenticated;

alter table public.documentos_requeridos enable row level security;
alter table public.documentos_archivos enable row level security;

-- documentos_requeridos: el cliente solo los ve; el equipo los gestiona.
create policy "Documentos requeridos: lectura propia o admin"
on public.documentos_requeridos for select to authenticated
using (
  (select public.es_admin())
  or exists (
    select 1 from public.clientes c
    where c.id = documentos_requeridos.cliente_id and c.perfil_id = (select auth.uid())
  )
);

create policy "Documentos requeridos: alta por admin"
on public.documentos_requeridos for insert to authenticated
with check ((select public.es_admin()));

create policy "Documentos requeridos: edición por admin"
on public.documentos_requeridos for update to authenticated
using ((select public.es_admin()))
with check ((select public.es_admin()));

create policy "Documentos requeridos: borrado por admin"
on public.documentos_requeridos for delete to authenticated
using ((select public.es_admin()));

-- documentos_archivos: el cliente carga y borra los suyos mientras el documento no esté aprobado.
create policy "Documentos archivos: lectura propia o admin"
on public.documentos_archivos for select to authenticated
using (
  (select public.es_admin())
  or exists (
    select 1 from public.clientes c
    where c.id = documentos_archivos.cliente_id and c.perfil_id = (select auth.uid())
  )
);

create policy "Documentos archivos: carga propia o admin"
on public.documentos_archivos for insert to authenticated
with check (
  (select public.es_admin())
  or exists (
    select 1
    from public.documentos_requeridos d
    join public.clientes c on c.id = d.cliente_id
    where d.id = documentos_archivos.documento_id
      and d.estado <> 'aprobado'
      and c.perfil_id = (select auth.uid())
  )
);

create policy "Documentos archivos: borrado propio o admin"
on public.documentos_archivos for delete to authenticated
using (
  (select public.es_admin())
  or exists (
    select 1
    from public.documentos_requeridos d
    join public.clientes c on c.id = d.cliente_id
    where d.id = documentos_archivos.documento_id
      and d.estado <> 'aprobado'
      and c.perfil_id = (select auth.uid())
  )
);

-- ---------------------------------------------------------------------------
-- Storage: bucket privado (PDF e imágenes, máx. 15 MB)
-- Ruta: {cliente_id}/{documento_id}/{archivo}
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'documentos-clientes',
  'documentos-clientes',
  false,
  15728640,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do nothing;

create policy "Documentos clientes (storage): gestión por admin"
on storage.objects for all to authenticated
using (bucket_id = 'documentos-clientes' and (select public.es_admin()))
with check (bucket_id = 'documentos-clientes' and (select public.es_admin()));

create policy "Documentos clientes (storage): lectura propia"
on storage.objects for select to authenticated
using (
  bucket_id = 'documentos-clientes'
  and exists (
    select 1 from public.clientes c
    where c.perfil_id = (select auth.uid()) and c.id::text = split_part(name, '/', 1)
  )
);

create policy "Documentos clientes (storage): carga propia"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'documentos-clientes'
  and exists (
    select 1
    from public.documentos_requeridos d
    join public.clientes c on c.id = d.cliente_id
    where c.perfil_id = (select auth.uid())
      and d.estado <> 'aprobado'
      and c.id::text = split_part(name, '/', 1)
      and d.id::text = split_part(name, '/', 2)
  )
);

create policy "Documentos clientes (storage): borrado propio"
on storage.objects for delete to authenticated
using (
  bucket_id = 'documentos-clientes'
  and exists (
    select 1
    from public.documentos_requeridos d
    join public.clientes c on c.id = d.cliente_id
    where c.perfil_id = (select auth.uid())
      and d.estado <> 'aprobado'
      and c.id::text = split_part(name, '/', 1)
      and d.id::text = split_part(name, '/', 2)
  )
);
