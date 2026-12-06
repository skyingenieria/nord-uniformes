// Convierte las fotos de /images/ (PNG/JPG pesados, exportados sin comprimir)
// a WebP liviano, para que el catálogo cargue rápido. Deja los archivos
// originales intactos y escribe los .webp nuevos al lado -- no borra nada ni
// toca Supabase, así se puede revisar el resultado antes de:
//   1) actualizar las referencias hardcodeadas en wellspring.html (talles),
//   2) correr scripts/update-fotos-webp.js para apuntar 001_prendas.foto1/foto2
//      a los .webp (sólo DESPUÉS de que este branch esté mergeado y deployado
//      a producción -- si se corre antes, el sitio en vivo mostraría fotos
//      rotas, porque los .webp todavía no existirían en el deploy de main).
//
// Uso: node scripts/optimize-images.js
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const DIR = path.join(__dirname, "..", "images");
const MAX_WIDTH = 1200; // la columna de imagen del modal mide ~550px a 1x -- 1200px cubre retina (2x) de sobra
const QUALITY = 82;

async function main() {
  const files = fs.readdirSync(DIR).filter(f => /\.(png|jpe?g)$/i.test(f));
  let totalBefore = 0, totalAfter = 0;
  const rows = [];
  for (const file of files) {
    const srcPath = path.join(DIR, file);
    const base = file.replace(/\.(png|jpe?g)$/i, "");
    const destPath = path.join(DIR, base + ".webp");
    const before = fs.statSync(srcPath).size;
    const buf = await sharp(srcPath)
      .resize({ width: MAX_WIDTH, withoutEnlargement: true })
      .webp({ quality: QUALITY })
      .toBuffer();
    fs.writeFileSync(destPath, buf);
    const after = buf.length;
    totalBefore += before; totalAfter += after;
    rows.push({ file, before, after, pct: Math.round((1 - after / before) * 100) });
  }
  rows.sort((a, b) => b.before - a.before);
  for (const r of rows) {
    console.log(`${r.file.padEnd(40)} ${(r.before/1024).toFixed(0).padStart(6)} KB -> ${(r.after/1024).toFixed(0).padStart(6)} KB  (-${r.pct}%)`);
  }
  console.log("---");
  console.log(`Total: ${(totalBefore/1024/1024).toFixed(1)} MB -> ${(totalAfter/1024/1024).toFixed(1)} MB`);
}

main().catch(e => { console.error(e); process.exit(1); });
