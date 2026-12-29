-- =====================================================================
--  Menú semanal · esquema completo para Supabase (PostgreSQL)
--  Pégalo entero en Supabase > SQL Editor > New query > Run
--  Se puede ejecutar más de una vez sin perder datos.
--
--  Cada usuario pertenece a una casa (hogar) y solo ve los datos de su
--  casa. Para entrar en una casa hace falta una invitación (enlace con
--  código aleatorio, de un solo uso y válido 7 días).
-- =====================================================================

-- ---------------------------------------------------------------------
--  1. Tablas de datos
-- ---------------------------------------------------------------------

-- Catálogo de ingredientes (cada uno con su unidad y su sección del súper)
create table if not exists ingredientes (
  id       uuid primary key default gen_random_uuid(),
  nombre   text not null unique,
  unidad   text not null default 'g' check (unidad in ('g', 'ml', 'ud')),
  seccion  text not null default 'Otros'
);

-- Platos / recetas. Las cantidades de sus ingredientes son para "raciones" personas
create table if not exists platos (
  id        uuid primary key default gen_random_uuid(),
  nombre    text not null,
  raciones  numeric not null default 4 check (raciones > 0)
);

-- Qué lleva cada plato y cuánto
create table if not exists plato_ingredientes (
  plato_id        uuid not null references platos(id) on delete cascade,
  ingrediente_id  uuid not null references ingredientes(id) on delete cascade,
  cantidad        numeric not null check (cantidad > 0),
  primary key (plato_id, ingrediente_id)
);

-- Menú: qué plato hay cada día de cada semana (semana = fecha del lunes)
create table if not exists menu (
  semana    date     not null,
  dia       smallint not null check (dia between 1 and 7),   -- 1 = lunes
  comida    text     not null check (comida in ('comida', 'cena')),
  plato_id  uuid     not null references platos(id) on delete cascade,
  primary key (semana, dia, comida)
);

-- Cosas sueltas que se añaden a mano a la lista (papel de cocina, leche...)
create table if not exists lista_extras (
  id      uuid primary key default gen_random_uuid(),
  semana  date not null,
  texto   text not null
);

-- Primer y segundo plato y guarnición en cada comida, y platos marcados como guarnición
alter table ingredientes add column if not exists nombre_eu text;  -- nombre en euskera (opcional)
-- Despensa (lo que siempre hay en casa no sale en la lista) y tienda donde se compra
alter table ingredientes add column if not exists despensa boolean not null default false;
alter table ingredientes add column if not exists tienda text;
-- Unidad 'gusto' (al gusto): especias y similares, sin cantidad
alter table ingredientes drop constraint if exists ingredientes_unidad_check;
alter table ingredientes add constraint ingredientes_unidad_check check (unidad in ('g', 'ml', 'ud', 'gusto', 'cda', 'cdta'));
-- Platos favoritos
alter table platos add column if not exists favorito boolean not null default false;
-- Platos preparados (comprados ya hechos): su único ingrediente es el propio producto
alter table platos add column if not exists preparado boolean not null default false;
-- Sobras: la comida se hace con lo que sobró y no cuenta en la lista de la compra
alter table menu add column if not exists sobras boolean not null default false;
-- Personas para una comida concreta (invitados…); null = las de casa
alter table menu add column if not exists personas numeric check (personas is null or personas > 0);
alter table platos add column if not exists receta text;  -- pasos de la receta (opcional)
-- De temporada: null = automático (según los ingredientes), 'si' o 'no' = ajuste manual
alter table platos add column if not exists temporada text;
alter table platos drop constraint if exists platos_temporada_check;
alter table platos add constraint platos_temporada_check check (temporada is null or temporada in ('si', 'no'));
-- Categoría de los alimentos simples (guarniciones): proteina, verdura o hc
alter table platos add column if not exists categoria text;
alter table platos drop constraint if exists platos_categoria_check;
alter table platos add constraint platos_categoria_check check (categoria is null or categoria in ('proteina', 'verdura', 'hc'));
alter table platos add column if not exists tipo text not null default 'segundo';
alter table platos drop constraint if exists platos_tipo_check;
-- Solo corrige tipos desconocidos (nunca toca los postres al volver a ejecutar este archivo)
update platos set tipo = 'segundo' where tipo not in ('primero', 'segundo', 'guarnicion', 'postre');
alter table platos alter column tipo set default 'segundo';
alter table platos add constraint platos_tipo_check check (tipo in ('primero', 'segundo', 'guarnicion', 'postre'));
alter table menu   add column if not exists orden text not null default 'primero';
-- Hasta 5 guarniciones por comida, cada una con su ración (½, 1, 1½…)
alter table menu drop constraint if exists menu_orden_check;
alter table menu add constraint menu_orden_check check (orden in ('primero', 'segundo', 'guarnicion', 'guarnicion2', 'guarnicion3', 'guarnicion4', 'guarnicion5', 'postre'));
alter table menu add column if not exists racion numeric not null default 1 check (racion > 0);

-- ---------------------------------------------------------------------
--  2. Casas, miembros e invitaciones
-- ---------------------------------------------------------------------
create table if not exists hogares (
  id      uuid primary key default gen_random_uuid(),
  nombre  text not null default 'Etxea',
  creado  timestamptz not null default now()
);

create table if not exists miembros (
  user_id   uuid primary key references auth.users(id) on delete cascade,  -- un usuario, un hogar
  hogar_id  uuid not null references hogares(id) on delete cascade,
  email     text
);

create table if not exists invitaciones (
  codigo      text primary key,
  hogar_id    uuid not null references hogares(id) on delete cascade,
  creada_por  uuid references auth.users(id) on delete set null,
  caduca      timestamptz not null default now() + interval '7 days',
  usada_por   uuid references auth.users(id) on delete set null
);

-- Hogar del usuario que hace la petición
create or replace function mi_hogar() returns uuid
language sql stable security definer set search_path = public as $$
  select hogar_id from miembros where user_id = auth.uid()
$$;

-- Primer hogar (solo la primera vez): los usuarios que ya existen entran en él
do $$
declare h uuid;
begin
  if not exists (select 1 from hogares) and exists (select 1 from auth.users) then
    insert into hogares (nombre) values ('Etxea') returning id into h;
    insert into miembros (user_id, hogar_id, email) select id, h, email from auth.users;
  end if;
end $$;

-- Lo marcado en la lista de la compra (compartido por toda la casa)
create table if not exists lista_marcas (
  semana    date not null,
  item      text not null,   -- id del ingrediente o de la línea añadida a mano
  hogar_id  uuid not null default mi_hogar() references hogares(id) on delete cascade,
  primary key (hogar_id, semana, item)
);

-- Foto de cada plato (aparte, para no cargarlas todas al abrir la app)
create table if not exists platos_fotos (
  plato_id  uuid primary key references platos(id) on delete cascade,
  hogar_id  uuid not null default mi_hogar() references hogares(id) on delete cascade,
  foto      text not null    -- imagen JPEG reducida (data URL)
);

-- Cada tabla de datos pertenece a una casa; seguridad: solo los miembros
-- de esa casa (con sesión iniciada) pueden leer y escribir
do $$
declare
  t text;
  h uuid := (select id from hogares order by creado limit 1);
begin
  foreach t in array array['ingredientes', 'platos', 'plato_ingredientes', 'menu', 'lista_extras', 'lista_marcas', 'platos_fotos'] loop
    execute format('alter table %I add column if not exists hogar_id uuid references hogares(id) on delete cascade', t);
    execute format('update %I set hogar_id = %L where hogar_id is null', t, h);
    execute format('alter table %I alter column hogar_id set default mi_hogar()', t);
    execute format('alter table %I alter column hogar_id set not null', t);
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "familia" on %I', t);
    execute format('drop policy if exists "hogar" on %I', t);
    execute format('create policy "hogar" on %I for all to authenticated using (hogar_id = mi_hogar()) with check (hogar_id = mi_hogar())', t);
  end loop;
end $$;

-- Los nombres de ingredientes y el menú son únicos dentro de cada hogar
alter table ingredientes drop constraint if exists ingredientes_nombre_key;
create unique index if not exists ingredientes_hogar_nombre on ingredientes (hogar_id, nombre);
alter table menu drop constraint if exists menu_pkey;
alter table menu add constraint menu_pkey primary key (hogar_id, semana, dia, comida, orden);

-- Seguridad de las tablas nuevas
alter table hogares      enable row level security;
alter table miembros     enable row level security;
alter table invitaciones enable row level security;   -- sin políticas: solo a través de las funciones

drop policy if exists "mi hogar" on hogares;
create policy "mi hogar" on hogares for select to authenticated using (id = mi_hogar());
drop policy if exists "ver miembros" on miembros;
create policy "ver miembros" on miembros for select to authenticated using (hogar_id = mi_hogar());
drop policy if exists "quitar miembros" on miembros;
create policy "quitar miembros" on miembros for delete to authenticated using (hogar_id = mi_hogar());

-- Permisos de las tablas para los usuarios con sesión (los proyectos nuevos de
-- Supabase no los dan por defecto). Lo que ve cada uno lo limitan las políticas.
grant usage on schema public to authenticated;
grant select, insert, update, delete on ingredientes, platos, plato_ingredientes, menu, lista_extras, lista_marcas, platos_fotos to authenticated;
grant select on hogares to authenticated;
grant select, delete on miembros to authenticated;
revoke all on ingredientes, platos, plato_ingredientes, menu, lista_extras, lista_marcas, platos_fotos, hogares, miembros, invitaciones from anon;

-- ---------------------------------------------------------------------
--  Funciones que llama la app
-- ---------------------------------------------------------------------

-- Devuelve el hogar del usuario; si no tiene, le crea uno vacío
create or replace function asegurar_hogar() returns uuid
language plpgsql security definer set search_path = public as $$
declare h uuid;
begin
  if auth.uid() is null then raise exception 'NO_SESION'; end if;
  select hogar_id into h from miembros where user_id = auth.uid();
  if h is null then
    insert into hogares default values returning id into h;
    insert into miembros (user_id, hogar_id, email) values (auth.uid(), h, auth.jwt() ->> 'email');
  end if;
  return h;
end $$;

-- Crea una invitación a mi hogar y devuelve su código
create or replace function crear_invitacion() returns text
language plpgsql security definer set search_path = public as $$
declare
  h uuid := mi_hogar();
  c text := replace(gen_random_uuid()::text, '-', '');
begin
  if h is null then raise exception 'NO_HOGAR'; end if;
  delete from invitaciones where caduca < now();
  insert into invitaciones (codigo, hogar_id, creada_por) values (c, h, auth.uid());
  return c;
end $$;

-- Acepta una invitación: el usuario pasa a ese hogar
create or replace function aceptar_invitacion(p_codigo text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  inv invitaciones%rowtype;
  viejo uuid;
begin
  if auth.uid() is null then raise exception 'NO_SESION'; end if;
  select * into inv from invitaciones where codigo = p_codigo for update;
  if not found or inv.usada_por is not null or inv.caduca < now() then
    raise exception 'INVITACION_NO_VALIDA';
  end if;
  select hogar_id into viejo from miembros where user_id = auth.uid();
  if viejo = inv.hogar_id then return viejo; end if;
  delete from miembros where user_id = auth.uid();
  insert into miembros (user_id, hogar_id, email) values (auth.uid(), inv.hogar_id, auth.jwt() ->> 'email');
  update invitaciones set usada_por = auth.uid() where codigo = p_codigo;
  -- Si el hogar anterior se queda sin nadie, se borra con sus datos
  if viejo is not null and not exists (select 1 from miembros where hogar_id = viejo) then
    delete from hogares where id = viejo;
  end if;
  return inv.hogar_id;
end $$;

revoke execute on function mi_hogar(), asegurar_hogar(), crear_invitacion(), aceptar_invitacion(text) from public, anon;
grant  execute on function mi_hogar(), asegurar_hogar(), crear_invitacion(), aceptar_invitacion(text) to authenticated;
