# CLCLC — Sistema de Evaluaciones

Sistema web para evaluar el desempeño mensual de sucursales y franquicias,
con videos de evaluación, KPIs, bonificaciones y publicación por roles.

## Stack

- Frontend: HTML + JavaScript (sin build, ES modules)
- Backend: Firebase (Auth, Firestore, Hosting)
- Sitio: Firebase Hosting

## Roles

| Rol | Qué ve / hace |
|-----|----------------|
| `admin` | Todo: crear, editar, eliminar, publicar/despublicar, videos, bonos |
| `gop` | Evaluaciones publicadas de sucursales |
| `dg` | Evaluaciones publicadas de sucursales, franquicias y competencia |
| `dgaux` | Publicadas + puede otorgar/quitar el bono "Actitud de servicio" |
| `capacitacion` | Publicadas de sucursales y franquicias |
| `franquicias` | Publicadas de franquicias |

## Flujo mensual

1. Se crean las evaluaciones del mes pre-llenadas al 100% (script `.mjs` con Node).
2. El admin revisa los videos de YouTube y descuenta los parámetros no cumplidos.
3. Se publica — individualmente o con **"Publicar todas"** — para que los demás
   roles las vean. Los enlaces de video se conservan al publicar.

Los enlaces fijos por mes viven en `data/video_links.js`.

## Estructura

- `index.html` — página principal + inicialización de Firebase
- `script.js` — núcleo: cambio de vistas e inicialización
- `js/` — módulos por tema: `evaluaciones-tabla.js`, `evaluacion-modal.js`,
  `evaluacion-detalle.js`, `graficas.js`, `video.js`, `publicacion.js`, `historico.js`
- `auth.js` — autenticación, roles y permisos
- `data/` — catálogos (sucursales, franquicias, parámetros, usuarios, videos)
- `utils.js`, `dashboard.js`, `ponderancias.js`, `matriz.js`, `competencia.js` — módulos
- `firestore.rules` — reglas de seguridad de Firestore
- `.github/workflows/firebase-deploy.yml` — deploy automático a Hosting

## Deploy

Automático al hacer push a `gh-pages` (GitHub Actions).
Manual:

```bash
firebase deploy --only hosting
```
