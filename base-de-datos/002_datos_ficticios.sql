-- Datos inventados para probar. No usar con datos reales.
insert into public.centros (nombre) values ('Centro Demo Norte'), ('Centro Demo Sur');

insert into public.puestos (centro_id, nombre)
select c.id, p.nombre from public.centros c cross join (values ('Recepción'), ('Limpieza'), ('Mantenimiento')) p(nombre);

insert into public.turnos (centro_id, nombre, hora_inicio, hora_fin, descanso_min)
select c.id, t.nombre, t.ini::time, t.fin::time, 30
from public.centros c cross join (values ('Mañana','07:00','15:00'), ('Tarde','15:00','23:00'), ('Noche','23:00','07:00')) t(nombre, ini, fin);

insert into public.empleados (centro_id, nombre, horas_semana)
select c.id, e.nombre, e.horas from public.centros c
join (values
  ('Centro Demo Norte','Empleado Demo 1',40), ('Centro Demo Norte','Empleado Demo 2',40),
  ('Centro Demo Norte','Empleado Demo 3',30), ('Centro Demo Norte','Empleado Demo 4',20),
  ('Centro Demo Sur','Empleado Demo 5',40), ('Centro Demo Sur','Empleado Demo 6',40),
  ('Centro Demo Sur','Empleado Demo 7',30), ('Centro Demo Sur','Empleado Demo 8',20)
) e(centro, nombre, horas) on e.centro = c.nombre;

insert into public.empleado_puestos (empleado_id, puesto_id, centro_id)
select e.id, p.id, e.centro_id from public.empleados e
join public.puestos p on p.centro_id = e.centro_id
where (right(e.nombre,1)::int % 2 = 1 and p.nombre = 'Recepción')
   or (right(e.nombre,1)::int % 2 = 0 and p.nombre in ('Limpieza','Mantenimiento'));

insert into public.ausencias (centro_id, empleado_id, fecha_inicio, fecha_fin, tipo)
select centro_id, id, '2027-01-11', '2027-01-17', 'vacaciones' from public.empleados
where nombre in ('Empleado Demo 2','Empleado Demo 7');
