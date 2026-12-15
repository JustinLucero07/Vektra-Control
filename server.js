// Archivo de entrada para Hostinger ("Archivo de entrada: server.js").
// Arranca el servidor ya compilado por `npm run build` (dist/server/index.js).
//
// IMPORTANTE: este archivo NO debe usar `await` de nivel superior ni imports estáticos
// pesados: Hostinger lo carga con require(), que no admite top-level await.
// Por eso el servidor se carga con import() dinámico.
import("./dist/server/index.js").catch((err) => {
  console.error("❌ No se pudo cargar dist/server/index.js. ¿Se ejecutó `npm run build`?", err);
  process.exit(1);
});
