# Puesta en marcha y despliegue

Pasos para dejar la plataforma funcionando en un proyecto de Supabase nuevo y publicarla en Railway. Siguen el orden en que conviene hacerlos.

> Los nombres de menús corresponden al panel de Supabase y de Railway en septiembre de 2026; pueden variar ligeramente.

## 1. Base de datos (Supabase)

Aplica **todas** las migraciones de `supabase/migrations/`, en orden alfabético y una sola vez cada una:

| Archivo                                               | Qué crea                                                                                                |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `20260917120000_base_plataforma.sql`                  | Perfiles, clientes, propuestas, historial, notas, consentimientos, RLS y el bucket `propuestas`         |
| `20260919120000_matriz_diagnostico.sql`               | Matriz de diagnóstico: `diagnosticos`, `obligaciones` y la función `guardar_diagnostico`                |
| `20260923120000_redaccion_propuesta.sql`              | Propuesta legal en PDF: `propuesta_redacciones` (textos ajustados por el equipo)                        |
| `20260925120000_crm.sql`                              | CRM: etapas, casos, mensajes, tareas, historial, notificaciones, ajustes y cuenta de WhatsApp           |
| `20261215100000_propuesta_ia.sql`                     | Propuesta con IA: prompt y firma (bucket `configuracion`), pagos del centro y redacción con IA          |
| `20261215110000_documentos_cliente.sql`               | Documentos del cliente: requisitos, archivos y bucket `documentos-clientes`                             |
| `20261215120000_pagos_honorarios.sql`                 | Pagos: planes, cuotas, pagos recibidos, flujo de caja, ajustes y bucket `soportes-pago`                 |
| `20261215130000_borrado_clientes.sql`                 | Borrado de clientes: historial `clientes_borrados` y la función `borrar_cliente`                        |
| `20261216100000_rol_abogado_y_estado_en_revision.sql` | Rol `abogado` y estado «En revisión» de los documentos (aplícala sola, antes de la siguiente)           |
| `20261216110000_asistente_documental.sql`             | «Mis documentos»: lista base de 10, respuestas, avisos del portal, historial, IA del informe y formatos |
| `20261217100000_respuestas_no_completan.sql`          | Responder «No» (procesos, sociedad conyugal, alimentos) deja el paso Completo, sin «documento recibido» |

Para crear cuentas de abogado (solo ven documentos y expedientes), sigue `docs/documentos-cliente.md` → «Rol abogado».

Después de aplicar `20261215100000_propuesta_ia.sql`, pega el prompt oficial de la propuesta en _Panel → Configuración → IA → Propuestas_ (no se guarda en el repositorio, que es público) y carga allí la firma de la abogada.

Cada pull request que cambie el esquema añade un archivo nuevo; nunca se edita uno ya aplicado.

**Opción A: editor SQL.** En _SQL Editor_ pega el contenido del archivo y ejecútalo una sola vez.

**Opción B: CLI** (recomendada a partir de la segunda migración):

```bash
npx supabase login
npx supabase init            # solo la primera vez; conserva las migraciones existentes
npx supabase link --project-ref <id-del-proyecto>
npx supabase db push
```

Después de cambiar el esquema, regenera los tipos:

```bash
npx supabase gen types typescript --project-id <id-del-proyecto> --schema public > src/types/database.ts
```

## 2. Autenticación

### 2.1 URLs permitidas

_Authentication → URL Configuration_

- **Site URL:** `https://insolvenciaefectiva.com`
- **Redirect URLs:**
  - `http://localhost:3000/**`
  - `https://insolvenciaefectiva.com/**`
  - `https://<servicio>.up.railway.app/**` (dominio temporal de Railway)

### 2.2 Inicio de sesión con Google (clientes)

1. En [Google Cloud Console](https://console.cloud.google.com/) crea un proyecto y configura la **pantalla de consentimiento de OAuth**: nombre _Insolvencia Efectiva_, logo, dominio `insolvenciaefectiva.com`, y los enlaces a `/politica-de-privacidad` y `/terminos-y-condiciones`.
2. Crea una credencial **ID de cliente de OAuth → Aplicación web**:
   - Orígenes autorizados: `https://insolvenciaefectiva.com` y `http://localhost:3000`.
   - URI de redireccionamiento autorizado: `https://<id-del-proyecto>.supabase.co/auth/v1/callback`.
3. En Supabase, _Authentication → Sign In / Providers → Google_: activa el proveedor y pega el _Client ID_ y el _Client Secret_.

Cuando un cliente entra por primera vez con Google:

- Si el equipo ya había creado su expediente con el mismo correo, la cuenta se vincula a ese expediente.
- Si no existía, se crea un expediente nuevo con su propuesta en estado _Pendiente_.

### 2.3 Cuentas del equipo (usuario y contraseña)

- Mantén activo el proveedor _Email_ con **Confirm email** habilitado.
- El equipo entra con un **nombre de usuario** corto (por ejemplo `admininsolvencia`). La plataforma lo convierte en el correo `admininsolvencia@insolvenciaefectiva.com`, con el dominio definido en `siteConfig.team.usernameDomain`; también se acepta el correo completo.
- Las cuentas del equipo las crea un administrador en Supabase (sección 3). Quien se registre por su cuenta con correo y contraseña queda como cliente sin expediente y no ve ningún dato.

### 2.4 Plantillas de correo

_Authentication → Emails → Templates_. Los enlaces deben apuntar a `/auth/confirm` para que el servidor pueda validar la sesión.

**Invite user** (obligatorio):

```html
<h2>Te invitaron al panel de Insolvencia Efectiva</h2>
<p>
  <a
    href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&siguiente=/actualizar-contrasena"
    >Crear mi contraseña</a
  >
</p>
```

**Reset password** (recomendado):

```html
<h2>Restablecer contraseña</h2>
<p>
  <a
    href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&siguiente=/actualizar-contrasena"
    >Crear una nueva contraseña</a
  >
</p>
```

### 2.5 Correo de salida (SMTP)

El servidor de correo incluido en Supabase tiene límites de envío muy bajos y solo sirve para pruebas. En producción configura un SMTP propio en _Authentication → Emails → SMTP Settings_ (por ejemplo Resend, Postmark o Amazon SES) con un remitente del dominio, como `no-responder@insolvenciaefectiva.com`.

## 3. Cuentas de administrador

1. _Authentication → Users → Add user → Create new user_: correo `usuario@insolvenciaefectiva.com`, la contraseña y la casilla **Auto Confirm User** marcada. Si la persona tiene buzón propio, puedes usar _Invite user_ para que ella misma cree su contraseña.
2. En _SQL Editor_:

   ```sql
   update public.perfiles set rol = 'admin' where email = 'usuario@insolvenciaefectiva.com';
   ```

3. La persona entra en `/ingresar` con el usuario (`usuario`) y su contraseña y llega a `/admin`.

Para quitar el acceso, cambia el rol a `'cliente'` o elimina el usuario.

## 4. Variables de entorno

| Variable                               | Obligatoria      | Descripción                                                                                                      |
| -------------------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL`                 | Sí en producción | URL pública, sin barra final                                                                                     |
| `NEXT_PUBLIC_SUPABASE_URL`             | Sí               | _Project Settings → API_                                                                                         |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Sí               | Clave publicable (`sb_publishable_…`)                                                                            |
| `NEXT_PUBLIC_GA_ID`                    | No               | ID de medición de GA4 (`G-…`)                                                                                    |
| `NEXT_PUBLIC_META_PIXEL_ID`            | No               | ID del píxel de Meta                                                                                             |
| `CRM_CLAVE_CIFRADO`                    | Para el CRM      | 32 bytes en hex (`openssl rand -hex 32`); cifra la clave de IA y la contraseña del correo. Igual en web y worker |

La clave publicable puede estar en el navegador: la seguridad la garantiza RLS. **Nunca** configures la _secret/service role key_ en la aplicación web; solo la usa el proceso `worker` del CRM (`SUPABASE_SECRET_KEY`), que corre como servicio aparte (ver [docs/crm.md](crm.md)).

## 5. Railway

La aplicación se publica como contenedor Docker: `Dockerfile` en la raíz y Next.js en modo `standalone`. Railway construye la imagen en cada push a `main` y la mantiene siempre encendida, sin arranques en frío.

1. En [railway.com](https://railway.com) crea un proyecto → _Deploy from GitHub repo_ → `Amadeusguitarte/efectiva`, rama `main`. Railway detecta el `Dockerfile` de la raíz. En _Settings → Deploy_ pon **Healthcheck Path** `/api/salud` (Railway solo da por bueno un despliegue cuando esa ruta responde). La configuración vive en el panel: el repositorio no lleva `railway.json`, porque Railway lo dejó de admitir para servicios nuevos (deja de leerlo el 1 de enero de 2027) y se aplicaría también al worker.
2. En el servicio, _Settings → Region_: **US West**, la más cercana a la base de datos (el proyecto de Supabase está en `us-west-2`, Oregón). Cada página hace varias consultas seguidas a Supabase, así que importa más la distancia servidor ↔ base que la distancia usuario ↔ servidor: desde US East cada consulta cruza el país (~70 ms ida y vuelta).
3. _Variables_: agrega las de la sección 4. Las `NEXT_PUBLIC_*` se incrustan durante el build; Railway las pasa como _build args_ porque el `Dockerfile` las declara con `ARG`. Cambiar una variable requiere un nuevo despliegue (_Deploy → Redeploy_).
4. _Settings → Networking → Generate Domain_: obtienes `https://<servicio>.up.railway.app`. Úsala en `NEXT_PUBLIC_SITE_URL` y en las _Redirect URLs_ de Supabase (sección 2.1) para probar todo antes de tocar el dominio.
5. _Custom Domain_ (puerto 8080): agrega `insolvenciaefectiva.com` y `www.insolvenciaefectiva.com` y crea en el DNS (Hostinger) los registros que indique Railway: para `www`, un CNAME; para el dominio raíz, un **ALIAS** con nombre `@` (la raíz no admite CNAME); para cada uno, su TXT `_railway-verify`. Cuando resuelvan, cambia `NEXT_PUBLIC_SITE_URL` a `https://insolvenciaefectiva.com` y vuelve a desplegar.
   - Si con los registros correctos Railway sigue en _Waiting for DNS update_ durante horas, quita el dominio (papelera) y agrégalo de nuevo: la verificación vuelve a empezar.
6. GitHub Pages ya no se usa (la web antigua se retiró de la raíz del repositorio en diciembre de 2026). El propietario del repositorio debe desactivarlo en _GitHub → Settings → Pages_.

> Plan mínimo: **Hobby** (5 USD al mes con 5 USD de uso incluidos); es el primero que permite dominios propios. Esta aplicación usa unos 300 MB de memoria en reposo y cabe en ese crédito.
>
> Opcional: _Settings → Environments → PR environments_ despliega cada pull request en una URL temporal.

### 5.1 Servicio `worker` del CRM (WhatsApp y correo)

El CRM necesita un segundo servicio en el mismo proyecto de Railway, creado desde el mismo repositorio:

1. _New → GitHub Repo_ → `Amadeusguitarte/efectiva`. Nómbralo `worker`.
2. _Variables_: `RAILWAY_DOCKERFILE_PATH=Dockerfile.worker`, `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY` (Supabase → _Project Settings → API Keys → secret key_) y `CRM_CLAVE_CIFRADO` (el mismo valor que en el servicio web; puedes escribir `${{efectiva.CRM_CLAVE_CIFRADO}}`).
3. Región **US West**, sin dominio. Despliega y comprueba en los logs «Worker en marcha». Detalles en [docs/crm.md](crm.md).
4. Aplica la migración `20260925120000_crm.sql` (sección 1) si aún no lo hiciste y conecta WhatsApp y el correo desde _Panel → Configuración_, donde están los instructivos.

## 6. GitHub

- Haz el repositorio **privado** (_Settings → General → Danger Zone_).
- Protege la rama `main` (_Settings → Branches_): exige pull request y que pasen los checks **Lint, tipos, formato, pruebas y build** e **Imagen Docker**.
- En _Settings → Secrets and variables → Actions → Variables_ agrega `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (la CI funciona sin ellas, con valores de ejemplo).
- Dependabot abre cada semana pull requests con actualizaciones agrupadas.

## 7. Antes de publicar

- [ ] Completar razón social, NIT y dirección en `src/config/site.ts` (`legal`).
- [ ] Revisión jurídica de la política de datos, los términos y el aviso legal.
- [ ] Confirmar el año de inicio de operaciones (`foundedYear`) del que salen los años de experiencia.
- [ ] Configurar GA4 y el píxel de Meta si se usan en campañas.
- [ ] Probar el flujo completo: cliente con Google → autorización → el equipo cambia el estado y sube el PDF → el cliente lo descarga.
