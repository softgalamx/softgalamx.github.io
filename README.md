# Catálogos de boutiques · SoftGala

Cada boutique tiene su propia carpeta y su propia URL basada en su nombre:

```
<baseUrl><slug>/              catálogo público
<baseUrl><slug>/admin.html    panel de la boutique
```

## Estructura

| Ruta | Qué es |
|---|---|
| `tiendas.json` | Registro de boutiques: `id` interno único, `slug` (parte de la URL), `nombre`, `baseUrl`. |
| `plantilla/catalogo.html` | Plantilla del catálogo. `__URL__` se reemplaza por la URL de cada boutique. |
| `plantilla/admin.html` | Plantilla del panel. |
| `plantilla/admin-naroa.html` | Panel con diseño de Naroa. No se edita a mano: se genera con `node tools/tema-naroa.mjs` a partir de `plantilla/admin.html` (se elige con `"admin"` en `tiendas.json`). |
| `plantilla/catalogo-naroa.html` | Diseño propio de Naroa Boutique (se elige con `"plantilla"` en `tiendas.json`). |
| `<slug>/data.json` | Datos de la boutique: tienda (`store.id`, `store.slug`), acceso y prendas. Lo escribe el panel. |
| `<slug>/img/` | Fotos y logotipo de la boutique. |
| `tools/slug.mjs` | Convierte un nombre en URL: quita acentos y símbolos, evita carpetas reservadas y nombres repetidos. |
| `tools/tiendas.mjs` | Crea boutiques y copia la plantilla a todas. |
| `index.html`, `admin.html` (raíz) | Redirigen a `chulas-boutique/` para que los enlaces y QR anteriores sigan funcionando. |

## Comandos

```bash
node tools/test-slug.mjs                                  # pruebas de URL
node tools/tiendas.mjs listar
node tools/tiendas.mjs crear "Nombre de la boutique"      # crea /<slug>/ con usuario y contraseña
node tools/tiendas.mjs sincronizar                        # después de cambiar algo en plantilla/
node tools/fichas-naroa.mjs                               # fichas con foto para WhatsApp (naroa-boutique/p/)
```

## Reglas

- **URL:** `slugify` quita acentos (`ñ→n`), apóstrofos y símbolos, y une las palabras con guiones. Si el nombre ya existe o coincide con una carpeta, se agrega `-2`, `-3`… El slug se fija al crear la boutique: cambiar el nombre en el panel no cambia la URL, para no romper los QR.
- **Existencia:** el catálogo no muestra una prenda si está suspendida (`active: false`), marcada `status: "agotado"`, o si todas sus tallas están agotadas en `stock`. Si solo algunas tallas están agotadas, la prenda se muestra con esas tallas tachadas.

## Naroa en Netlify (guardado sin llaves)

`naroa-boutique/` también se publica en **naroa-boutique.netlify.app** (base directory `naroa-boutique` en Netlify).
Ahí el panel no usa GitHub: guarda en **Netlify Blobs** con las funciones de `naroa-boutique/netlify/functions/`
(`datos`, `guardar`, `img`). Al marcar Agotado o Suspender se guarda solo y el catálogo lo muestra al instante.
Los datos vigentes en Netlify son los del panel; `data.json` del repositorio solo se usa mientras el panel no haya guardado nada.

## Publicación sin llaves (servidor SoftGala)

En `softgalamx.github.io` el panel publica a través de la función **catalogo-publicar** de Supabase
(proyecto `soft-gala`, código en `tools/supabase/catalogo-publicar/index.ts`). La llave de GitHub se guarda
una sola vez en el servidor (tabla privada `catalogos_priv.config`) desde **Publicación → Conectar servidor**,
con la contraseña del usuario principal. Después, cualquier aparato publica solo con su usuario y contraseña
del panel: ningún aparato guarda la llave. El servidor valida la contraseña contra `<slug>/data.json`.
