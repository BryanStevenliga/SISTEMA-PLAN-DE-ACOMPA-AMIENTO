# MANUAL DE USUARIO - SISTEMA DE AUTOMATIZACIÓN DE PLANES DE ACOMPAÑAMIENTO Y RESTITUCIÓN DE DERECHOS (DECE)

Este sistema web está diseñado para funcionar **100% OFFLINE** (sin necesidad de internet, backend ni instalación de servidores). Funciona al abrir el archivo `index.html` con doble clic directamente en Chrome o Edge (`file://`).

---

## 1. Novedades y Mejoras Recientes

1. **Hoja Membretada Oficial del MINEDUC:**
   - La hoja membretada oficial (`fondo.png` de "Ministerio de Educación, Deporte y Cultura / El Nuevo Ecuador") está integrada en **todas las páginas** del documento Word (`.docx`) como imagen de fondo flotante (`behindDocument: true`) cubriendo el 100% de la hoja A4, y en la vista de Impresión (`Ctrl + P`) / Modal de Vista Previa.
   - Márgenes de página ajustados (`top: ~3.2cm`, `bottom: ~2.8cm`, `left: 2cm`, `right: 2cm`) para respetar el encabezado y pie de página del membrete.
2. **Escudo Institucional:**
   - Escudo de la *Escuela de Educación Básica Fiscal “Lucía Albán de Romero”* visible en la cabecera lateral y como marca de agua sutil en el fondo de trabajo.
3. **Interfaz Amplia y Limpia:**
   - Se eliminó la pantalla dividida que comprimía el formulario. El área de trabajo ocupa todo el ancho cómodo.
   - El botón **"Vista Previa / Imprimir"** en la barra superior permite revisar la hoja oficial con membrete a tamaño completo en cualquier momento.
4. **Listas Desplegables Oficiales de Estudiante (Paso 1):**
   - **Grado / Nivel:** `Inicial 1`, `Inicial 2`, `Preparatoria`.
   - **Paralelo:** `A`, `B`, `C`.
   - **Jornada:** `Matutina`, `Vespertina`.
   - Se integran de forma automática en el relato oficial (Sección 2) y en el nivel de instrucción (Sección 5).
5. **Acompañamiento Legal en Tarjetas Amplias (Paso 3):**
   - Tarjetas independientes para `Distrito Educativo (JRD)`, `Fiscalía`, `Junta Metropolitana de Protección` y `Otras instancias`.
   - Switch rápido **"Marcar como N/A"** para colapsar y registrar automáticamente `N/A` y Total `0`.
   - Cuadrícula espaciosa de 2 columnas con selector de estado y textarea amplio para medidas adoptadas.

---

## 2. Estructura de Archivos del Sistema

| Archivo / Carpeta | Propósito y Funcionamiento |
| :--- | :--- |
| `index.html` | Interfaz tipo Dashboard moderna con Tailwind CSS, formulario amplio y modal de vista previa. |
| `styles.css` | Reglas de estilo visual, marca de agua del escudo y reglas de impresión oficial para A4. |
| `assets.js` | Imágenes oficiales (`fondo.png` y `escudo.jpeg`) codificadas en Base64 para uso 100% offline sin bloqueos CORS. |
| `db.js` | Persistencia híbrida: `localStorage` (autoguardado en tiempo real y config) e `IndexedDB` (casos, nómina, fotos). |
| `docx-exporter.js` | Generador programático de Word (`.docx`) con hoja membretada en el encabezado flotante y márgenes oficiales. |
| `app.js` | Lógica del wizard, autocompletado de estudiantes, redacción automática del relato y tarjetas legales. |
| `sample-data.js` | Datos precargados del caso real `C.Ch.S.A.` con las 3 imágenes reales de Fiscalía, Derivación y Distrito. |
| `libs/` | Librerías JavaScript descargadas localmente (`docx.umd.js`, `xlsx.full.min.js`, `FileSaver.min.js`, `tailwind.min.js`). |
| `nomina_estudiantes_ejemplo.csv` | Archivo CSV de ejemplo con niveles de Inicial 1, Inicial 2 y Preparatoria para probar la nómina. |

---

## 3. Pruebas Rápidas en 1 Clic

- **Probar con Caso Real:** Haz clic en el botón amarillo **"Caso Ejemplo"** en la barra superior. Se cargará instantáneamente el caso `C.Ch.S.A.` con su relato, factores de riesgo, acompañamiento legal, matriz de 9 acciones y las 3 imágenes de anexo.
- **Ver la Hoja Oficial:** Pulsa el botón **"Vista Previa / Imprimir"** para ver el documento montado sobre la hoja membretada del Ministerio de Educación.
- **Descargar en Word:** En el Paso 5 o dentro del modal de Vista Previa, pulsa **"Descargar Word (.docx)"**. El documento descargado incluirá el membrete flotante oficial en todas las páginas.
