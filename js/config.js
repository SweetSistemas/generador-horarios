// Direcciones públicas: no son secretos. La seguridad está en los permisos (RLS) de la base de datos.
// Si cambian, hay que cambiarlas también en la Content-Security-Policy de index.html.
const HOST = 'c-10.eu-central-1.aws.neon.tech/neondb';
export const URL_AUTH = `https://ep-polished-shape-bhjnt121.neonauth.${HOST}/auth`;
export const URL_DATOS = `https://ep-polished-shape-bhjnt121.apirest.${HOST}/rest/v1`;
