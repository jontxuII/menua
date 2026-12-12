-- =====================================================================
--  Menú semanal · esquema para Supabase (PostgreSQL)
--  Pégalo entero en Supabase > SQL Editor > New query > Run
-- =====================================================================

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

-- ---------------------------------------------------------------------
--  Seguridad: solo los usuarios que han iniciado sesión pueden leer y
--  escribir. Con la clave pública (anon) sin login no se ve nada.
-- ---------------------------------------------------------------------
alter table ingredientes       enable row level security;
alter table platos             enable row level security;
alter table plato_ingredientes enable row level security;
alter table menu               enable row level security;
alter table lista_extras       enable row level security;

drop policy if exists "familia" on ingredientes;
drop policy if exists "familia" on platos;
drop policy if exists "familia" on plato_ingredientes;
drop policy if exists "familia" on menu;
drop policy if exists "familia" on lista_extras;

create policy "familia" on ingredientes       for all to authenticated using (true) with check (true);
create policy "familia" on platos             for all to authenticated using (true) with check (true);
create policy "familia" on plato_ingredientes for all to authenticated using (true) with check (true);
create policy "familia" on menu               for all to authenticated using (true) with check (true);
create policy "familia" on lista_extras       for all to authenticated using (true) with check (true);

-- ---------------------------------------------------------------------
--  Consulta de ejemplo: lista de la compra de una semana para 2,75
--  raciones (2 adultos + 1 niña contando 0,75). La app hace lo mismo.
-- ---------------------------------------------------------------------
-- select i.seccion, i.nombre, i.unidad,
--        round(sum(pi.cantidad * 2.75 / p.raciones), 0) as total
-- from menu m
-- join platos p             on p.id = m.plato_id
-- join plato_ingredientes pi on pi.plato_id = p.id
-- join ingredientes i        on i.id = pi.ingrediente_id
-- where m.semana = '2026-12-14'
-- group by i.seccion, i.nombre, i.unidad
-- order by i.seccion, i.nombre;
