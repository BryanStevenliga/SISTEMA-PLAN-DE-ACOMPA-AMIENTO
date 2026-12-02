/**
 * db.js - Persistencia 100% Offline para el Plan de Acompañamiento y Restitución DECE
 * - localStorage: Autoguardado en tiempo real del borrador activo y configuración institucional.
 * - IndexedDB: Historial ilimitado de casos, nómina de estudiantes y anexos (imágenes).
 * - Respaldo JSON: Exportación e importación segura para respaldos en memoria USB.
 */

const DB_NAME = 'DECE_Plan_Acompanamiento_DB';
const DB_VERSION = 2;

let dbInstance = null;

// Inicialización de IndexedDB
function initIndexedDB() {
  return new Promise((resolve, reject) => {
    if (dbInstance) {
      resolve(dbInstance);
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      // Almacén para el Historial de Casos
      if (!db.objectStoreNames.contains('casos')) {
        const storeCasos = db.createObjectStore('casos', { keyPath: 'id' });
        storeCasos.createIndex('iniciales', 'estudiante.iniciales', { unique: false });
        storeCasos.createIndex('fecha', 'fecha_elaboracion', { unique: false });
        storeCasos.createIndex('updated_at', 'updated_at', { unique: false });
      }

      // Almacén para la Nómina de Estudiantes importada de Excel
      if (!db.objectStoreNames.contains('nomina')) {
        const storeNomina = db.createObjectStore('nomina', { keyPath: 'id', autoIncrement: true });
        storeNomina.createIndex('nombres', 'nombres_completos', { unique: false });
        storeNomina.createIndex('cedula', 'cedula', { unique: false });
        storeNomina.createIndex('curso', 'grado_curso', { unique: false });
      }

      // Almacén para Anexos pesados (Imágenes en Base64 o Blob)
      if (!db.objectStoreNames.contains('anexos')) {
        const storeAnexos = db.createObjectStore('anexos', { keyPath: 'id' });
        storeAnexos.createIndex('casoId', 'casoId', { unique: false });
      }
    };

    request.onsuccess = (event) => {
      dbInstance = event.target.result;
      resolve(dbInstance);
    };

    request.onerror = (event) => {
      console.error('Error al abrir IndexedDB:', event.target.error);
      reject(event.target.error);
    };
  });
}

// ==========================================
// LOCAL STORAGE: CONFIGURACIÓN INSTITUCIONAL
// ==========================================
const CONFIG_KEY = 'DECE_INSTITUCIONAL_CONFIG';
const DRAFT_KEY = 'DECE_PLAN_ACTIVO_DRAFT';

function getInstitucionConfig() {
  try {
    const data = localStorage.getItem(CONFIG_KEY);
    if (data) {
      return JSON.parse(data);
    }
  } catch (e) {
    console.warn('Error leyendo config de localStorage:', e);
  }
  return window.DEFAULT_CONFIG || {
    nombre_ie: 'Escuela de Educación Básica Fiscal “Lucía Albán de Romero”',
    amie: '17h00448',
    sostenimiento: 'Fiscal',
    direccion: 'La Ecuatoriana, Joaquín Enríquez S46a e Ignacio Lecumberry',
    provincia_canton_parroquia: 'Pichincha, Quito, La Ecuatoriana',
    telefono_ie: '02-2694311',
    autoridad: 'Msc. Lorena Karina Armas Castillo',
    telefono_autoridad: '099 261 4044',
    email_ie: '17H00448@gmail.com',
    analista_dece: 'Lcda. Diana Beatriz Andrade Parra',
    distrito: '17D07 – Quitumbe',
    poblacion_detalle: '386 estudiantes, 16 docentes, 1 DECE Institucional, 1 Docente de Apoyo a la Inclusión y 1 profesional administrativo',
    num_estudiantes: '386',
    num_docentes: '16',
    num_padres: '386',
    num_administrativos: '1',
    apoyo_distrital: 'DECE de Apoyo al Distrito 17D07 – Quitumbe'
  };
}

function saveInstitucionConfig(config) {
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
    return true;
  } catch (e) {
    console.error('Error guardando configuración:', e);
    return false;
  }
}

// ==========================================
// LOCAL STORAGE: BORRADOR EN TIEMPO REAL
// ==========================================
function getPlanDraft() {
  try {
    const data = localStorage.getItem(DRAFT_KEY);
    if (data) {
      return JSON.parse(data);
    }
  } catch (e) {
    console.warn('Error leyendo borrador:', e);
  }
  return null;
}

function savePlanDraft(draft) {
  try {
    draft.last_auto_saved = new Date().toISOString();
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    return true;
  } catch (e) {
    console.warn('Error guardando borrador en localStorage (posible exceso de tamaño):', e);
    return false;
  }
}

function clearPlanDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch (e) {
    console.error('Error limpiando borrador:', e);
  }
}

// ==========================================
// INDEXEDDB: HISTORIAL DE CASOS
// ==========================================
async function guardarCasoEnHistorial(caso) {
  const db = await initIndexedDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['casos'], 'readwrite');
    const store = tx.objectStore('casos');
    
    if (!caso.id) {
      caso.id = 'caso_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
    }
    caso.updated_at = new Date().toISOString();
    
    const req = store.put(caso);
    req.onsuccess = () => resolve(caso);
    req.onerror = (e) => reject(e.target.error);
  });
}

async function obtenerTodosLosCasos() {
  const db = await initIndexedDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['casos'], 'readonly');
    const store = tx.objectStore('casos');
    const req = store.getAll();
    req.onsuccess = () => {
      const items = req.result || [];
      // Ordenar por fecha de actualización descendente
      items.sort((a, b) => new Date(b.updated_at || b.fecha_elaboracion || 0) - new Date(a.updated_at || a.fecha_elaboracion || 0));
      resolve(items);
    };
    req.onerror = (e) => reject(e.target.error);
  });
}

async function obtenerCasoPorId(id) {
  const db = await initIndexedDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['casos'], 'readonly');
    const store = tx.objectStore('casos');
    const req = store.get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = (e) => reject(e.target.error);
  });
}

async function eliminarCasoPorId(id) {
  const db = await initIndexedDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['casos'], 'readwrite');
    const store = tx.objectStore('casos');
    const req = store.delete(id);
    req.onsuccess = () => resolve(true);
    req.onerror = (e) => reject(e.target.error);
  });
}

async function duplicarCasoPorId(id) {
  const original = await obtenerCasoPorId(id);
  if (!original) throw new Error('Caso no encontrado');
  
  const copia = JSON.parse(JSON.stringify(original));
  copia.id = 'caso_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
  copia.titulo = (copia.titulo || 'Caso') + ' (Copia)';
  copia.updated_at = new Date().toISOString();
  
  return await guardarCasoEnHistorial(copia);
}

// ==========================================
// INDEXEDDB: NÓMINA DE ESTUDIANTES (EXCEL)
// ==========================================
async function guardarNominaEstudiantes(estudiantes) {
  const db = await initIndexedDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['nomina'], 'readwrite');
    const store = tx.objectStore('nomina');
    
    // Limpiar nómina anterior para reemplazar con la nueva
    const clearReq = store.clear();
    clearReq.onsuccess = () => {
      let count = 0;
      if (!estudiantes || estudiantes.length === 0) {
        resolve(0);
        return;
      }
      for (const est of estudiantes) {
        store.add(est);
        count++;
      }
      tx.oncomplete = () => resolve(count);
      tx.onerror = (e) => reject(e.target.error);
    };
    clearReq.onerror = (e) => reject(e.target.error);
  });
}

async function obtenerNominaCompleta() {
  const db = await initIndexedDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['nomina'], 'readonly');
    const store = tx.objectStore('nomina');
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = (e) => reject(e.target.error);
  });
}

async function buscarEstudiantesNomina(query) {
  const todos = await obtenerNominaCompleta();
  if (!query || query.trim() === '') return todos.slice(0, 50);
  
  const q = query.toLowerCase().trim();
  return todos.filter(e => {
    const nom = (e.nombres_completos || '').toLowerCase();
    const ced = (e.cedula || '').toLowerCase();
    const cur = (e.grado_curso || '').toLowerCase();
    const ini = (e.iniciales || '').toLowerCase();
    return nom.includes(q) || ced.includes(q) || cur.includes(q) || ini.includes(q);
  }).slice(0, 50);
}

// ==========================================
// RESPALDOS JSON (EXPORTAR / IMPORTAR USB)
// ==========================================
async function exportarRespaldoCompletoJSON() {
  const config = getInstitucionConfig();
  const draft = getPlanDraft();
  const casos = await obtenerTodosLosCasos();
  const nomina = await obtenerNominaCompleta();
  
  const backup = {
    sistema: 'DECE_PLAN_ACOMPANAMIENTO',
    version: '1.0',
    exportado_el: new Date().toISOString(),
    configuracion: config,
    borrador_activo: draft,
    historial_casos: casos,
    nomina_estudiantes: nomina
  };
  
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json;charset=utf-8' });
  const fechaStr = new Date().toISOString().split('T')[0];
  const filename = `RESPALDO_DECE_PLANES_${fechaStr}.json`;
  
  if (window.saveAs) {
    window.saveAs(blob, filename);
  } else {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1000);
  }
}

async function importarRespaldoCompletoJSON(jsonData) {
  try {
    let data = jsonData;
    if (typeof data === 'string') {
      data = JSON.parse(jsonData);
    }
    
    if (data.configuracion) {
      saveInstitucionConfig(data.configuracion);
    }
    if (data.borrador_activo) {
      savePlanDraft(data.borrador_activo);
    }
    if (Array.isArray(data.historial_casos)) {
      for (const caso of data.historial_casos) {
        await guardarCasoEnHistorial(caso);
      }
    }
    if (Array.isArray(data.nomina_estudiantes) && data.nomina_estudiantes.length > 0) {
      await guardarNominaEstudiantes(data.nomina_estudiantes);
    }
    return {
      success: true,
      casos: (data.historial_casos || []).length,
      estudiantes: (data.nomina_estudiantes || []).length
    };
  } catch (e) {
    console.error('Error importando respaldo:', e);
    return { success: false, error: e.message };
  }
}

// Inicializar IndexedDB en segundo plano de inmediato
initIndexedDB().catch(err => console.error('Error al iniciar DB:', err));

// Exportar globalmente
window.DECE_DB = {
  getInstitucionConfig,
  saveInstitucionConfig,
  getPlanDraft,
  savePlanDraft,
  clearPlanDraft,
  guardarCasoEnHistorial,
  obtenerTodosLosCasos,
  obtenerCasoPorId,
  eliminarCasoPorId,
  duplicarCasoPorId,
  guardarNominaEstudiantes,
  obtenerNominaCompleta,
  buscarEstudiantesNomina,
  exportarRespaldoCompletoJSON,
  importarRespaldoCompletoJSON
};
