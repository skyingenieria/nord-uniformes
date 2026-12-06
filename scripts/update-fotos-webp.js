// Actualiza 001_prendas.foto1/foto2 en Supabase para que apunten a los .webp
// generados por scripts/optimize-images.js, en vez de a los .png/.jpg viejos.
//
// OJO -- correr esto SOLO después de que el deploy a producción (Vercel) que
// incluye los archivos .webp nuevos ya esté LIVE. Si se corre antes, el
// catálogo público (wellspring.html) va a pedir imágenes que todavía no
// existen en el deploy de "main" y se van a ver rotas para cualquier
// visitante, hasta que el deploy termine.
//
// Uso: node scripts/update-fotos-webp.js            (dry-run, no escribe nada)
//      node scripts/update-fotos-webp.js --apply     (aplica los cambios)
const { createClient } = require("@supabase/supabase-js");

const SUPABASE_URL = "https://piaagjddrrcbijienvll.supabase.co";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

function toWebp(path) {
  if (!path) return path;
  return path.replace(/\.(png|jpe?g)$/i, ".webp");
}

async function main() {
  if (!SUPABASE_SERVICE_ROLE_KEY) {
    console.error("Falta SUPABASE_SERVICE_ROLE_KEY en el entorno.");
    process.exit(1);
  }
  const apply = process.argv.includes("--apply");
  const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  const { data: prendas, error } = await sb.from("001_prendas").select("id,nombre,foto1,foto2");
  if (error) throw error;

  const updates = [];
  for (const p of prendas) {
    const foto1 = toWebp(p.foto1);
    const foto2 = toWebp(p.foto2);
    if (foto1 !== p.foto1 || foto2 !== p.foto2) updates.push({ id: p.id, nombre: p.nombre, foto1, foto2, antes: { foto1: p.foto1, foto2: p.foto2 } });
  }

  console.log(`${updates.length} prenda(s) con foto1/foto2 para actualizar de ${prendas.length} totales.`);
  updates.forEach(u => console.log(`- ${u.nombre}: ${u.antes.foto1 || "—"} -> ${u.foto1 || "—"} | ${u.antes.foto2 || "—"} -> ${u.foto2 || "—"}`));

  if (!apply) {
    console.log("\nDry-run (no se escribió nada). Correr con --apply para aplicar.");
    return;
  }

  for (const u of updates) {
    const { error: eUp } = await sb.from("001_prendas").update({ foto1: u.foto1, foto2: u.foto2 }).eq("id", u.id);
    if (eUp) throw eUp;
  }
  console.log(`\n${updates.length} prenda(s) actualizadas.`);
}

main().catch(e => { console.error(e); process.exit(1); });
