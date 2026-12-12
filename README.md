# Menú semanal

PWA para planificar los menús de la semana y generar la lista de la compra.
Sin dependencias ni compilación: HTML + CSS + JavaScript.

## Estructura

```
index.html        Página principal
manifest.json     Nombre, icono y modo pantalla completa (PWA)
sw.js             Service worker (caché / sin conexión). Sube VERSION al publicar cambios
css/styles.css    Estilos (claro y oscuro)
js/app.js         Pantallas: Menú, Platos, Lista, Ajustes
js/store.js       Datos: modo local (localStorage) o Supabase
js/config.js      URL y clave pública de Supabase
supabase.sql      Tablas y seguridad para Supabase
supabase-2-hogares.sql  Casas, miembros e invitaciones (ejecutar después)
js/i18n.js        Textos en euskera y castellano
icons/            Iconos de la app
```

## Probar en el ordenador

```
python3 -m http.server 8000
```
y abrir http://localhost:8000

## Configurar Supabase

1. Crea un proyecto en https://supabase.com (plan gratuito).
2. **SQL Editor → New query**: pega el contenido de `supabase.sql` y pulsa **Run**.
3. **Authentication → Users → Add user → Create new user**: tu email y una contraseña,
   marcando *Auto Confirm User*. Crea otro usuario si alguien más de casa va a usar la app.
4. **Authentication → Sign In / Providers**: desactiva *Allow new users to sign up*,
   para que nadie más pueda registrarse.
5. **Project Settings → API** (o *Data API*): copia la **Project URL** y la clave
   **publishable** y ponlas en `js/config.js`.
6. En la app, **Ajustes → Dónde se guardan los datos**: entra con tu email y contraseña.
   Si la base está vacía, la app ofrece subir lo que tengas en el móvil.

## Invitar a los de casa

1. Ejecuta también `supabase-2-hogares.sql` en el SQL Editor.
2. **Authentication → Sign In / Providers**: activa *Allow new users to sign up* y
   desactiva *Confirm email*. Quien se registre sin invitación solo tendrá una casa
   vacía: los datos de cada casa solo los ven sus miembros.
3. En la app, **Ajustes → Miembros de casa → Invitar** y envía el enlace por WhatsApp.
   El enlace vale 7 días y una sola vez.

## Publicar en GitHub Pages e instalar en el iPhone

1. En GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch**,
   elige la rama y la carpeta `/ (root)` y guarda.
2. A los pocos minutos la app está en `https://<usuario>.github.io/menua/`.
3. En el iPhone, abre esa dirección en **Safari → Compartir → Añadir a pantalla de inicio**.
4. Al publicar cambios, sube `VERSION` en `sw.js` para que el móvil coja la versión nueva.

La clave *anon* es pública por diseño: sin iniciar sesión no da acceso a ningún dato
(lo impiden las políticas de seguridad de `supabase.sql`). La clave *service_role*
**no** debe ponerse nunca en la app.
