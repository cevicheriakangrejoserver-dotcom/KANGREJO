const firebaseConfig = {
  apiKey: "AIzaSyCz5xhghCSSQjqqY24dBl2xVs6G_qFNDFk",
  authDomain: "cevicheria-kangrejo.firebaseapp.com",
  projectId: "cevicheria-kangrejo",
  storageBucket: "cevicheria-kangrejo.firebasestorage.app",
  messagingSenderId: "284631791732",
  appId: "1:284631791732:web:5d244a5f1bbdb81b13b921"
};
```[cite: 9]

### Siguiente paso para probarlo ya
1. Guarda `app.js` (y asegúrate de que `index.html`, `app.js` y `manifest.json` estén en la misma carpeta).
2. Levanta el servidor local en esa carpeta (por ejemplo con **Live Server** o `python -m http.server 8080`) y abre tu pestaña **Sistema Cevichería**[cite: 9].
3. Pulsa **Inicializar datos de prueba (Admin 0000)** una sola vez.
4. Haz la prueba de fuego:
   * Entra como **Mesero 1 (`1111`)** → abre **Mesa 3** → envía un plato.
   * Abre otra ventana/pestaña como **Cocina (`3333`)** y confirma que aparezca al instante.
   * Entra como **Admin (`0000`)** para revisar la alerta de stock bajo, registrar un gasto y crear/desactivar usuarios con permisos.

Si al guardar o leer te sale algún error en consola (por ejemplo de `permission-denied` o de versión del SDK), dime el mensaje exacto y lo ajustamos.