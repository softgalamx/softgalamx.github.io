// Edge Function "catalogo-publicar" (Supabase, proyecto soft-gala).
// Publica los cambios del panel de cada boutique en GitHub sin que ningún aparato guarde la llave.
// La llave de GitHub vive solo aquí, en la tabla privada catalogos_priv.config (no expuesta a internet).
//
// POST JSON { slug, user, pass, accion, ... }
//   accion "estado"  → { listo: bool }                       (no pide contraseña)
//   accion "llave"   → { token }  guarda la llave (solo el usuario principal de la boutique)
//   accion "foto"    → { nombre, base64 } sube <slug>/img/<nombre> y devuelve { path }
//   accion "datos"   → { data } guarda <slug>/data.json y devuelve { updated }
import postgres from "npm:postgres@3.4.5";

const OWNER = "softgalamx", REPO = "softgalamx.github.io", BRANCH = "main";
const ORIGENES = ["https://softgalamx.github.io", "http://localhost:8080"];
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 1 });

const cors = (o: string | null) => ({
  "access-control-allow-origin": o && ORIGENES.includes(o) ? o : ORIGENES[0],
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type",
  "vary": "origin",
});
const json = (o: unknown, status: number, h: Record<string, string>) =>
  new Response(JSON.stringify(o), { status, headers: { ...h, "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

async function sha256(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
async function leerLlave(): Promise<string | null> {
  const r = await sql`select v from catalogos_priv.config where k = 'github_token'`;
  return r.length ? r[0].v : null;
}
function gh(token: string | null, path: string, opt: RequestInit = {}) {
  const h: Record<string, string> = { "accept": "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "softgala-catalogos" };
  if (token) h.authorization = "Bearer " + token;
  return fetch(`https://api.github.com/repos/${OWNER}/${REPO}${path}`, { ...opt, headers: h });
}
// Lee <slug>/data.json vigente (con su sha) para validar usuario y contraseña.
async function leerDatos(token: string | null, slug: string) {
  const r = await gh(token, `/contents/${slug}/data.json?ref=${BRANCH}`);
  if (r.ok) {
    const j = await r.json();
    const txt = new TextDecoder().decode(Uint8Array.from(atob(j.content.replace(/\n/g, "")), (c) => c.charCodeAt(0)));
    return { d: JSON.parse(txt), sha: j.sha as string };
  }
  // Sin llave todavía: lectura pública del archivo publicado.
  const p = await fetch(`https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}/${slug}/data.json?t=${Date.now()}`);
  return p.ok ? { d: await p.json(), sha: null } : null;
}
async function cuenta(d: any, user: string, pass: string) {
  const u = String(user || "").trim().toLowerCase();
  const c = [{ ...d.auth, principal: true }, ...(d.users || [])].filter(Boolean).find((x: any) => String(x.user).toLowerCase() === u);
  if (!c || (await sha256(c.salt + ":" + String(pass || ""))) !== c.hash) return null;
  return c;
}
function b64utf8(s: string) {
  const bytes = new TextEncoder().encode(s); let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
async function put(token: string, path: string, content: string, msg: string, sha?: string | null) {
  const body: Record<string, unknown> = { message: msg, content, branch: BRANCH };
  if (sha) body.sha = sha;
  const r = await gh(token, `/contents/${path}`, { method: "PUT", body: JSON.stringify(body) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message || "GitHub respondió " + r.status);
  return r.json();
}

Deno.serve(async (req) => {
  const h = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
  if (req.method !== "POST") return json({ message: "Método no permitido" }, 405, h);
  let b: any; try { b = await req.json(); } catch { return json({ message: "Solicitud inválida" }, 400, h); }
  const slug = String(b.slug || "");
  if (!/^[a-z0-9-]{2,60}$/.test(slug)) return json({ message: "Boutique inválida" }, 400, h);

  try {
    const token = await leerLlave();
    if (b.accion === "estado") return json({ listo: !!token }, 200, h);

    const actual = await leerDatos(token, slug);
    if (!actual) return json({ message: "No encontré los datos de la boutique" }, 404, h);
    const acc = await cuenta(actual.d, b.user, b.pass);
    if (!acc) { await new Promise((r) => setTimeout(r, 800)); return json({ message: "Contraseña incorrecta" }, 401, h); }

    if (b.accion === "llave") {
      if (!acc.principal) return json({ message: "Solo el usuario principal puede conectar la llave" }, 403, h);
      const t = String(b.token || "").trim();
      const r = await gh(t, "");
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return json({ message: "La llave no sirve: " + (j.message || r.status) }, 400, h);
      if (!j.permissions || !j.permissions.push) return json({ message: "La llave no tiene permiso de escritura en " + REPO }, 400, h);
      await sql`insert into catalogos_priv.config(k, v) values ('github_token', ${t}) on conflict (k) do update set v = excluded.v, actualizado = now()`;
      return json({ ok: true }, 200, h);
    }

    if (!token) return json({ message: "Falta conectar la llave en el servidor (Publicación)" }, 409, h);

    if (b.accion === "foto") {
      const nombre = String(b.nombre || "");
      if (!/^[\w.-]+\.(jpg|jpeg|png|webp)$/.test(nombre)) return json({ message: "Nombre de foto inválido" }, 400, h);
      const b64 = String(b.base64 || "");
      if (!b64 || b64.length > 6 * 1024 * 1024) return json({ message: "Foto vacía o muy pesada" }, 400, h);
      await put(token, `${slug}/img/${nombre}`, b64, `Panel: foto ${slug}/img/${nombre}`);
      return json({ path: "img/" + nombre }, 200, h);
    }

    if (b.accion === "datos") {
      const d = b.data;
      if (!d || typeof d !== "object" || !Array.isArray(d.products) || !d.store || !d.auth || !d.auth.hash) return json({ message: "Datos incompletos" }, 400, h);
      d.updated = new Date().toISOString();
      await put(token, `${slug}/data.json`, b64utf8(JSON.stringify(d, null, 1)), `Panel: actualización del catálogo ${slug} (${acc.user})`, actual.sha);
      return json({ ok: true, updated: d.updated }, 200, h);
    }
    return json({ message: "Acción desconocida" }, 400, h);
  } catch (e) {
    return json({ message: (e as Error).message || "Error del servidor" }, 500, h);
  }
});
