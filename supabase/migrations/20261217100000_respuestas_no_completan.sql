-- Documentos con preguntas: responder «No» completa el paso.
--
-- Antes, «No tengo procesos judiciales» (o no tener sociedad conyugal ni obligaciones
-- alimentarias) dejaba el documento «Cargado» y el cliente recibía «Hemos recibido tu
-- documento», aunque no había subido nada. Ahora:
--   * Si todas las respuestas son «No», no hay nada que cargar: el documento queda Completo
--     (aprobado) de inmediato y sin aviso de «documento recibido».
--   * El cliente puede cambiar su respuesta mientras la aprobación venga de su propia respuesta
--     (revisado_por = el mismo cliente). Lo que aprobó el equipo ya no se puede cambiar.
--   * Si responde «Sí» con información (sociedad conyugal, alimentos), queda Cargado para que el
--     equipo la revise y recibe «Hemos recibido tus respuestas».

create or replace function public.documento_guardar_respuestas(p_documento uuid, p_respuestas jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_documento public.documentos_requeridos%rowtype;
  v_usuario uuid := (select auth.uid());
  v_es_dueno boolean;
  v_basta boolean;
  v_completo boolean;
  v_item jsonb;
  v_resumen text;
begin
  select * into v_documento from public.documentos_requeridos where id = p_documento for update;
  if not found then
    raise exception 'Documento no encontrado' using errcode = 'P0002';
  end if;

  select exists (
    select 1 from public.clientes c
    where c.id = v_documento.cliente_id and c.perfil_id = v_usuario
  ) into v_es_dueno;
  if not v_es_dueno and not (select public.es_equipo()) then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;
  -- Solo se puede cambiar una aprobación que vino de la propia respuesta de quien responde.
  if v_documento.estado = 'aprobado' and v_documento.revisado_por is distinct from v_usuario then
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
    -- «No» completa el paso; «Sí» exige cargar el formato diligenciado.
    v_completo := not (p_respuestas ->> 'tiene')::boolean;
    v_basta := v_completo;
    v_resumen := case when v_completo then 'No tiene procesos judiciales' else 'Tiene procesos judiciales' end;
  elsif v_documento.tipo = 'sociedad_conyugal' then
    if jsonb_typeof(p_respuestas -> 'actual') <> 'boolean'
       or jsonb_typeof(p_respuestas -> 'anterior') <> 'boolean' then
      raise exception 'Respuestas inválidas' using errcode = '22023';
    end if;
    v_completo := not (p_respuestas ->> 'actual')::boolean
      and not (p_respuestas ->> 'anterior')::boolean;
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
      v_completo := false;
    else
      v_resumen := 'No tiene obligaciones alimentarias';
      v_completo := true;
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

  if v_completo then
    -- Todo «No»: no hay nada que cargar ni que revisar.
    if v_documento.estado <> 'aprobado' then
      update public.documentos_requeridos
      set estado = 'aprobado', cargado_at = coalesce(cargado_at, now())
      where id = p_documento;
    end if;
  elsif v_basta then
    -- Respondió con información: queda para revisión del equipo.
    if v_documento.estado in ('pendiente', 'rechazado', 'aprobado') then
      update public.documentos_requeridos
      set estado = 'cargado', cargado_at = now(), revisado_at = null, revisado_por = null
      where id = p_documento;
    end if;
  elsif v_documento.estado in ('cargado', 'en_revision', 'aprobado') then
    -- Cambió a «Sí»: falta cargar el formato (o revisar el que ya cargó).
    update public.documentos_requeridos
    set estado = case
          when exists (select 1 from public.documentos_archivos a where a.documento_id = p_documento)
            then 'cargado'::public.estado_documento
          else 'pendiente'::public.estado_documento
        end,
        cargado_at = case
          when exists (select 1 from public.documentos_archivos a where a.documento_id = p_documento)
            then cargado_at
          else null
        end,
        revisado_at = null,
        revisado_por = null
    where id = p_documento
      and (estado = 'aprobado'
           or not exists (select 1 from public.documentos_archivos a where a.documento_id = p_documento));
  end if;
end;
$$;

-- Avisos al cambiar de estado: el «documento recibido» distingue archivos de respuestas, y lo que
-- el propio cliente completa respondiendo «No» no le genera «Tu documento fue aprobado».
create or replace function public.documentos_requeridos_tras_actualizar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cliente text;
  v_enlace text := '/admin/clientes/' || new.cliente_id || '#documentos';
  v_por_el_equipo boolean := (select public.es_equipo());
  v_con_archivos boolean;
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
  if new.estado in ('cargado', 'en_revision') and old.estado in ('pendiente', 'rechazado', 'aprobado')
     and not v_por_el_equipo then
    select nombre_completo into v_cliente from public.clientes where id = new.cliente_id;
    v_con_archivos := exists (
      select 1 from public.documentos_archivos a where a.documento_id = new.id
    );
    perform public.notificar_equipo_documentos(
      'Documento por revisar',
      coalesce(v_cliente, 'Un cliente')
        || case when v_con_archivos then ' cargó «' else ' respondió «' end
        || new.nombre || '».',
      v_enlace
    );
    if v_con_archivos then
      perform public.notificar_cliente(
        new.cliente_id,
        'Hemos recibido tu documento',
        '«' || new.nombre || '» quedó cargado. Lo revisaremos pronto.'
      );
    else
      perform public.notificar_cliente(
        new.cliente_id,
        'Hemos recibido tus respuestas',
        '«' || new.nombre || '»: guardamos tus respuestas. Las revisaremos pronto.'
      );
    end if;
  elsif new.estado = 'aprobado' then
    -- Si lo completó el propio cliente respondiendo «No», no hace falta avisarle.
    if v_por_el_equipo then
      perform public.notificar_cliente(
        new.cliente_id,
        'Tu documento fue aprobado',
        '«' || new.nombre || '» está completo.'
      );
    end if;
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

-- Documentos ya respondidos con «No» antes de este cambio: quedan completos, a nombre del
-- cliente para que pueda cambiar su respuesta si se equivocó.
update public.documentos_requeridos d
set estado = 'aprobado', revisado_por = c.perfil_id
from public.clientes c
where c.id = d.cliente_id
  and d.estado in ('cargado', 'en_revision')
  and not exists (select 1 from public.documentos_archivos a where a.documento_id = d.id)
  and (
    (d.tipo = 'procesos_judiciales' and d.respuestas ->> 'tiene' = 'false')
    or (d.tipo = 'obligaciones_alimentarias' and d.respuestas ->> 'tiene' = 'false')
    or (d.tipo = 'sociedad_conyugal'
        and d.respuestas ->> 'actual' = 'false' and d.respuestas ->> 'anterior' = 'false')
  );
