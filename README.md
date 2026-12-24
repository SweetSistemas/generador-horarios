# Generador de horarios

Web para que los managers preparen los horarios de sus centros. De momento permite gestionar empleados, puestos, turnos y ausencias. El generador automático vendrá después.

Es una web estática sin dependencias ni compilación: GitHub Pages publica directamente la rama `main`. Los datos y las cuentas están en [Neon](https://neon.com).

## Probarla en local

```bash
npm start   # http://localhost:5173
npm test    # pruebas de cálculo de turnos, fechas y exportación
```

## Publicarla

En **Settings > Pages**, elegir **Deploy from a branch**, rama `main`, carpeta `/ (root)`. Cada cambio en `main` se publica solo.

El dominio de la web debe estar en los dominios de confianza de Neon Auth. Ahora está `https://sweetsistemas.github.io`.

## Dar acceso a un manager

El registro está cerrado. Se crea el usuario en Neon (Auth) y se le asigna su centro en el editor SQL:

```sql
insert into accesos (user_id, centro_id)
select u.id, c.id from neon_auth."user" u, centros c
where u.email = 'correo@ejemplo.com' and c.nombre = 'Nombre del centro';
```

Los centros también se crean desde Neon.

## Datos y seguridad

- Este repositorio es público: no subir contraseñas ni datos reales de empleados.
- Las direcciones de `js/config.js` son públicas. Cada manager solo ve sus centros porque lo impone la base de datos (`base-de-datos/001_base.sql`).
- Empleados, puestos y turnos se archivan, no se borran. Solo se borran las ausencias, y se puede deshacer.
- La web solo consulta la base de datos cuando alguien la usa, para no gastar el plan gratuito.
- **Exportar a Excel** descarga la lista abierta en CSV y **Descargar copia** guarda todo el centro en JSON.

Los archivos de `base-de-datos/` se aplican en orden. `002` son datos inventados para probar.
