-- ============================================================================
-- Nuevos valores de dos tipos: rol «abogado» y estado de documento «en_revision».
--
-- Va en un archivo aparte porque Postgres no deja usar un valor nuevo de un enum en la misma
-- transacción en que se agrega. La migración siguiente (20261216110000_asistente_documental)
-- ya los usa: ejecuta primero esta y luego aquella.
-- ============================================================================

-- Abogado: revisa y aprueba documentos y expedientes; no entra al CRM, pagos ni configuración.
alter type public.rol_usuario add value if not exists 'abogado';

-- El equipo abrió el documento y lo está revisando (entre «cargado» y «aprobado»).
alter type public.estado_documento add value if not exists 'en_revision' after 'cargado';
