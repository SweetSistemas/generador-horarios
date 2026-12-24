-- Los puestos se archivan, igual que los empleados y los turnos, en lugar de borrarse.
-- Después de aplicarlo hay que refrescar la caché de esquema de la Data API.
alter table public.puestos add column activo boolean not null default true;
