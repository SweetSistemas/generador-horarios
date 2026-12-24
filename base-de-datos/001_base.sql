-- Generador de horarios: base (fase 1). Postgres 17 en Neon.
-- Requiere Neon Auth y la Data API ya activados (esquema neon_auth, auth.uid() y rol authenticated).
-- La Data API llega desde el navegador: el límite de seguridad son los GRANT y las políticas RLS de este archivo.

create schema private;
revoke all on schema private from public;

create table public.centros (
  id bigint generated always as identity primary key,
  nombre text not null unique check (btrim(nombre) <> ''),
  zona_horaria text not null default 'Europe/Madrid',
  creado_en timestamptz not null default now()
);

-- Qué manager puede gestionar qué centro. Solo se modifica desde Neon, nunca desde la web.
create table public.accesos (
  user_id uuid not null references neon_auth."user"(id) on delete cascade,
  centro_id bigint not null references public.centros(id) on delete cascade,
  creado_en timestamptz not null default now(),
  primary key (user_id, centro_id)
);
create index accesos_centro_id_idx on public.accesos (centro_id);

create table public.puestos (
  id bigint generated always as identity primary key,
  centro_id bigint not null references public.centros(id) on delete cascade,
  nombre text not null check (btrim(nombre) <> ''),
  creado_en timestamptz not null default now(),
  unique (centro_id, nombre),
  unique (id, centro_id)
);

create table public.empleados (
  id bigint generated always as identity primary key,
  centro_id bigint not null references public.centros(id) on delete cascade,
  nombre text not null check (btrim(nombre) <> ''),
  horas_semana numeric(4,2) not null default 40 check (horas_semana > 0 and horas_semana <= 60),
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  unique (id, centro_id)
);
create index empleados_centro_id_idx on public.empleados (centro_id);

-- Un empleado puede cubrir varios puestos. centro_id impide mezclar centros.
create table public.empleado_puestos (
  empleado_id bigint not null,
  puesto_id bigint not null,
  centro_id bigint not null,
  primary key (empleado_id, puesto_id),
  foreign key (empleado_id, centro_id) references public.empleados (id, centro_id) on delete cascade,
  foreign key (puesto_id, centro_id) references public.puestos (id, centro_id) on delete cascade
);
create index empleado_puestos_puesto_idx on public.empleado_puestos (puesto_id, centro_id);
create index empleado_puestos_centro_idx on public.empleado_puestos (centro_id);

-- Tipos de turno. Si hora_fin es menor que hora_inicio, el turno termina al día siguiente.
create table public.turnos (
  id bigint generated always as identity primary key,
  centro_id bigint not null references public.centros(id) on delete cascade,
  nombre text not null check (btrim(nombre) <> ''),
  hora_inicio time not null,
  hora_fin time not null,
  descanso_min smallint not null default 0 check (descanso_min between 0 and 240),
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  check (hora_inicio <> hora_fin),
  unique (centro_id, nombre)
);

-- Sin motivos médicos a propósito: para el horario basta saber que no está disponible.
create table public.ausencias (
  id bigint generated always as identity primary key,
  centro_id bigint not null,
  empleado_id bigint not null,
  fecha_inicio date not null,
  fecha_fin date not null,
  tipo text not null default 'ausencia' check (tipo in ('vacaciones', 'permiso', 'ausencia')),
  creado_en timestamptz not null default now(),
  check (fecha_fin >= fecha_inicio),
  foreign key (empleado_id, centro_id) references public.empleados (id, centro_id) on delete cascade
);
create index ausencias_empleado_idx on public.ausencias (empleado_id, centro_id);
create index ausencias_centro_fechas_idx on public.ausencias (centro_id, fecha_inicio, fecha_fin);

-- Centros del usuario que hace la petición. accesos ya limita las filas a las propias.
-- No usar SECURITY DEFINER ni SET aquí: con pg_session_jwt 0.5.0, auth.uid() dentro de una función con SET
-- salía vacío en la primera consulta de cada conexión nueva.
create function private.mis_centros() returns setof bigint
language sql stable security invoker
begin atomic
  select a.centro_id from public.accesos a where a.user_id = auth.uid();
end;
revoke all on function private.mis_centros() from public;
grant usage on schema private to authenticated;
grant execute on function private.mis_centros() to authenticated;

alter table public.centros enable row level security;
alter table public.accesos enable row level security;
alter table public.puestos enable row level security;
alter table public.empleados enable row level security;
alter table public.empleado_puestos enable row level security;
alter table public.turnos enable row level security;
alter table public.ausencias enable row level security;

create policy centros_ver on public.centros for select to authenticated
  using (id in (select private.mis_centros()));
create policy accesos_ver on public.accesos for select to authenticated
  using (user_id = (select auth.uid()));
create policy puestos_gestionar on public.puestos for all to authenticated
  using (centro_id in (select private.mis_centros())) with check (centro_id in (select private.mis_centros()));
create policy empleados_gestionar on public.empleados for all to authenticated
  using (centro_id in (select private.mis_centros())) with check (centro_id in (select private.mis_centros()));
create policy empleado_puestos_gestionar on public.empleado_puestos for all to authenticated
  using (centro_id in (select private.mis_centros())) with check (centro_id in (select private.mis_centros()));
create policy turnos_gestionar on public.turnos for all to authenticated
  using (centro_id in (select private.mis_centros())) with check (centro_id in (select private.mis_centros()));
create policy ausencias_gestionar on public.ausencias for all to authenticated
  using (centro_id in (select private.mis_centros())) with check (centro_id in (select private.mis_centros()));

grant usage on schema public to authenticated;
grant select on public.centros, public.accesos to authenticated;
grant select, insert, update, delete on
  public.puestos, public.empleados, public.empleado_puestos, public.turnos, public.ausencias to authenticated;
