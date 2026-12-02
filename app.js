/**
 * app.js - Lógica principal del Dashboard OFFLINE Plan de Acompañamiento DECE
 * Manejo de estado, navegación de 5 pasos, redacción asistida, autocompletado Excel,
 * tarjetas amplias de Acompañamiento Legal, modal de vista previa con membrete e impresión oficial.
 */

(function () {
  'use strict';

  // ==========================================
  // ESTADO GLOBAL DE LA APLICACIÓN
  // ==========================================
  const State = {
    currentView: 'view-editor', // 'view-editor' | 'view-historial' | 'view-nomina' | 'view-config'
    currentStep: 1, // 1 .. 5
    config: {},
    activePlan: null,
    nomina: [],
    casos: [],
    autoSaveTimer: null
  };

  // ==========================================
  // HELPERS DE FORMATEO Y AUTOMATIZACIÓN
  // ==========================================

  // Convertir fecha ISO YYYY-MM-DD (o texto que contenga fechas ISO) a formato DD/MM/AAAA
  function formatearFechaEC(fechaISO) {
    if (!fechaISO || typeof fechaISO !== 'string') return fechaISO || '';
    return fechaISO.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, '$3/$2/$1');
  }
  window.formatearFechaEC = formatearFechaEC;

  // Formatear fecha YYYY-MM-DD a texto formal en español: "03 de septiembre de 2026"
  function formatearFechaEspanol(fechaStr) {
    if (!fechaStr) return '';
    try {
      const partes = fechaStr.split('-');
      if (partes.length !== 3) return fechaStr;
      const anio = parseInt(partes[0], 10);
      const mesIdx = parseInt(partes[1], 10) - 1;
      const dia = parseInt(partes[2], 10);

      const meses = [
        'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
        'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
      ];

      const diaStr = dia < 10 ? '0' + dia : '' + dia;
      return `${diaStr} de ${meses[mesIdx] || ''} de ${anio}`;
    } catch (e) {
      return fechaStr;
    }
  }

  // Generar Iniciales de Estudiante respetando dígrafos ecuatorianos (ej: Pérez Gómez María José -> P.G.M.J.)
  function calcularIniciales(nombreCompleto) {
    if (!nombreCompleto || typeof nombreCompleto !== 'string') return '';
    const palabras = nombreCompleto.trim().split(/\s+/);
    const ignorar = ['de', 'la', 'del', 'los', 'las', 'y', 'san', 'santa'];

    const iniciales = [];
    for (let palabra of palabras) {
      const limpia = palabra.replace(/[^a-zA-ZÁÉÍÓÚáéíóúÑñ]/g, '');
      if (!limpia) continue;
      if (ignorar.includes(limpia.toLowerCase()) && iniciales.length > 0) continue;

      const primeraDos = limpia.substring(0, 2).toUpperCase();
      if (primeraDos === 'CH' || primeraDos === 'LL') {
        iniciales.push(primeraDos.charAt(0) + primeraDos.charAt(1).toLowerCase());
      } else {
        iniciales.push(limpia.charAt(0).toUpperCase());
      }
    }
    return iniciales.join('.') + (iniciales.length > 0 ? '.' : '');
  }

  // Plantilla en blanco para un Plan Nuevo
  function crearPlanEnBlanco() {
    const hoy = new Date().toISOString().split('T')[0];
    const hoyEC = formatearFechaEC(hoy);
    const hoyTexto = formatearFechaEspanol(hoy);
    const config = State.config || {};

    return {
      id: 'caso_' + Date.now(),
      titulo: 'Nuevo Caso - ' + hoyTexto,
      fecha_elaboracion: hoy,
      fecha_elaboracion_texto: hoyTexto,

      estudiante: {
        nombres_completos: '',
        iniciales: '',
        edad: '5',
        sexo: 'Mujer',
        grado_curso: 'Preparatoria',
        paralelo: 'B',
        jornada: 'Matutina',
        cedula: '',
        representante: '',
        cedula_representante: '',
        telefono_representante: '',
        parentesco_representante: 'Madre',
        direccion_domicilio: ''
      },

      implicado: {
        nombre: '',
        edad: '',
        sexo: 'Hombre',
        cargo_relacion: ''
      },

      relato_guiado: {
        fecha_conocimiento: hoy,
        quien_conoce: (config.analista_dece || 'la Lcda. Diana Beatriz Andrade Parra Analista DECE institucional'),
        quien_refiere: 'la representante legal',
        presunto_hecho: 'violencia sexual intrafamiliar',
        fecha_presunto_hecho: '',
        instancias_activadas: 'la Fiscalía y el Distrito de Educación'
      },

      relato_final: '',

      factores_riesgo: {
        individual: [],
        individual_extra: '',
        familiar: [],
        familiar_extra: '',
        escolar: [],
        escolar_extra: ''
      },

      situacion_violencia: {
        tipo: ['Sexual'],
        modalidad: 'Intrafamiliar',
        modalidad_otro: '',
        relacion_agresor: ''
      },

      acompanamiento_legal: [
        {
          instancia: 'Distrito Educativo (JRD)',
          es_na: false,
          fecha: hoy,
          num_denuncia: '',
          estado: 'EN PROCESO',
          medidas: 'EN PROCESO MEDIDAS DE PROTECCIÓN',
          total: '1'
        },
        {
          instancia: 'Fiscalía',
          es_na: false,
          fecha: hoy,
          num_denuncia: '',
          estado: 'EN PROCESO',
          medidas: 'EN PROCESO MEDIDAS DE PROTECCIÓN',
          total: '1'
        },
        {
          instancia: 'Junta Metropolitana de Protección de Derechos',
          es_na: true,
          fecha: 'N/A',
          num_denuncia: 'N/A',
          estado: 'N/A',
          medidas: 'N/A',
          total: '0'
        },
        {
          instancia: 'Otras instancias judiciales',
          es_na: true,
          fecha: 'N/A',
          num_denuncia: 'N/A',
          estado: 'N/A',
          medidas: 'N/A',
          total: '0'
        }
      ],

      objetivo_general: 'Garantizar la prevención, atención oportuna, la restitución de derechos vulnerados de la/el estudiante mediante el acompañamiento y seguimiento establecido en el modelo DECE, para promover el bienestar integral de la comunidad educativa y su permanencia en el sistema educativo nacional.',

      objetivos_especificos: [
        'Brindar apoyo emocional, académico, físico y social mientras la/el estudiante se encuentre en la institución educativa.',
        'Prevenir la vulneración de los derechos de la/el estudiante y de la comunidad educativa.',
        'Acompañar y restituir los derechos presuntamente vulnerados de la/el estudiante durante el proceso educativo de acuerdo a las competencias del Ministerio de Educación (Modelo DECE).',
        'Establecer mecanismos de acción de protección para que se restituya el derecho de creer en un entorno educativo saludable, libre de violencia.',
        'Involucrar a la familia como actor importante dentro del desarrollo psicoafectivo de la/el estudiante.'
      ],

      alcance: `El presente plan de acompañamiento y restitución se desarrolla dando cumplimiento a la normativa legal vigente en la ${config.nombre_ie || 'Escuela de Educación Básica Fiscal “Lucía Albán de Romero”'}, que cuenta con una población estudiantil de ${config.poblacion_detalle || '386 estudiantes, 16 docentes, 1 DECE Institucional, 1 Docente de Apoyo a la Inclusión y 1 profesional administrativo'}. Se realizará en todos los ámbitos para lograr y garantizar el bienestar integral de la/el estudiante y de la comunidad educativa.`,

      matriz_acciones: [
        {
          proceso: 'Acompañamiento legal:',
          quienes: 'Fiscalía: Ingreso de denuncia\nDistrito 17D07: Presunto agresor externo: Ingreso de trámite',
          num_personas: '1',
          fecha_inicio: hoyEC,
          fecha_fin: 'Mientras la/el estudiante se encuentre en el sistema educativo nacional.'
        },
        {
          proceso: 'Acompañamiento psicológico a la o a las víctimas',
          quienes: 'DECE\nEstrategias implementadas y a implementar para realizar el acompañamiento:\n+ Seguimiento del estado socioemocional de la/el estudiante en el entorno familiar mediante reuniones con sus representantes legales.\n+ Seguimiento del estado socioemocional del estudiante en el entorno educativo mediante reuniones con la Docente Tutora, observaciones áulicas, etc.\nResultados esperados:\n+ Estabilidad emocional\n+ Identificación y prevención de situaciones y factores de riesgo.',
          num_personas: '1',
          fecha_inicio: hoyEC,
          fecha_fin: 'Mientras la/el estudiante se encuentre en la institución educativa o mientras se cierre el caso.'
        },
        {
          proceso: 'REFERENCIA EXTERNA',
          quienes: 'REFERENCIA EXTERNA\nEstrategias implementadas y a implementar para realizar el seguimiento:\n+ Derivación a atención psicológica en el Centro de Salud / IESS\nResultados esperados:\n+ Salud emocional y física',
          num_personas: '1',
          fecha_inicio: hoyEC,
          fecha_fin: 'Mientras la/el estudiante se encuentre asistiendo a psicoterapia, o mientras se cierre el caso.'
        },
        {
          proceso: 'Apoyo psicológico a familiares de la o las víctimas',
          quienes: 'DECE\nEstrategias implementadas y a implementar para realizar el acompañamiento:\n+ Orientación y asesoría a los padres sobre pautas psicoeducativas de orientación en prevención de la violencia, acompañamiento socioemocional y disciplina positiva.\n+ Seguimiento de la Dinámica Familiar mediante reuniones con los padres para monitorear los cambios en el hogar que favorezcan el bienestar socioemocional.\nResultados esperados:\n+ Formación integral del estudiante\n+ Desarrollo de la familia como espacio seguro y confiable\n+ Fortalecimiento de los factores de protección familiar y disminución de los factores de riesgo.',
          num_personas: '1',
          fecha_inicio: hoyEC,
          fecha_fin: 'Mientras la/el estudiante se encuentre en la institución educativa o mientras se cierre el caso.'
        },
        {
          proceso: 'Apoyo psicológico a la comunidad educativa',
          quienes: 'DECE\nEstrategias implementadas y a implementar:\n+ Talleres con padres/madres y docentes sobre prevención de la violencia y violencia sexual, rutas y protocolos de actuación.\n+ Asesoramiento al personal Docente para la implementación de acciones de acompañamiento socioemocional en el aula.\nResultados esperados:\n+ Padres de familia y docentes informados y sensibilizados sobre prevención de violencia y acompañamiento socioemocional.',
          num_personas: '1',
          fecha_inicio: hoyEC,
          fecha_fin: 'Mientras la/el estudiante se encuentre en la institución educativa o mientras se cierre el caso.'
        },
        {
          proceso: 'Acompañamiento médico a la o a las víctimas',
          quienes: 'No aplica',
          num_personas: 'No aplica',
          fecha_inicio: 'No aplica',
          fecha_fin: 'No aplica'
        },
        {
          proceso: 'Acompañamiento médico a familiares de la o las víctimas',
          quienes: 'No aplica',
          num_personas: 'No aplica',
          fecha_inicio: 'No aplica',
          fecha_fin: 'No aplica'
        },
        {
          proceso: 'Acompañamiento pedagógico a la o a las víctimas',
          quienes: 'DECE\nEstrategias implementadas y a implementar para realizar el acompañamiento:\n+ Reuniones de trabajo con Docente tutora para realizar recomendaciones y entregar estrategias para el acompañamiento pedagógico en el aula, bajo el marco de la confidencialidad.\n+ Seguimiento al proceso de aprendizaje mediante observaciones áulicas.\n+ Seguimiento al rendimiento académico mediante reuniones de trabajo con Docente y representantes legales si amerita, para el análisis de dificultades que surjan en el aprendizaje.\n+ Participación activa en las Juntas de curso trimestrales.\nResultados esperados:\n+ Destrezas académicas logradas\n+ Rendimiento académico óptimo\n+ Culminación del periodo escolar con éxito y promoción al siguiente periodo escolar',
          num_personas: '1',
          fecha_inicio: hoyEC,
          fecha_fin: 'Mientras la/el estudiante se encuentre en la institución educativa o mientras se cierre el caso.'
        },
        {
          proceso: 'Acciones preventivas a favor de la comunidad educativa',
          quienes: 'Estrategias implementadas y a implementar para realizar el acompañamiento:\n+ Planificación y ejecución de los Talleres del Programa Educando en Familia.\n+ Campañas a nivel institucional sobre temas relacionados con la prevención de violencia/violencia sexual, riesgos psicosociales.\n+ Talleres de refuerzo en rutas y protocolos de violencia.',
          num_personas: `Estudiantes ${config.num_estudiantes || '386'}, docentes ${config.num_docentes || '16'}, padres de familia ${config.num_padres || '386'}, personal administrativo ${config.num_administrativos || '1'}`,
          fecha_inicio: hoyEC,
          fecha_fin: 'Mientras la/el estudiante se encuentre en la institución educativa o mientras se cierre el caso.'
        }
      ],

      firmas: {
        dece_nombre: config.analista_dece || 'Lcda. Diana Beatriz Andrade Parra',
        dece_cargo: 'DECE Institucional',
        autoridad_nombre: config.autoridad || 'Msc. Lorena Karina Armas Castillo',
        autoridad_cargo: 'Autoridad Educativa',
        distrito_nombre: config.apoyo_distrital || 'DECE de Apoyo al Distrito 17D07 – Quitumbe',
        distrito_cargo: 'Profesional de apoyo al DECE'
      },

      anexos: []
    };
  }

  // Generador de Redacción Guiada para la Sección 2
  function generarParrafoRelato(plan) {
    const est = plan.estudiante || {};
    const rg = plan.relato_guiado || {};
    const imp = plan.implicado || {};

    const esMujer = est.sexo === 'Mujer';
    const artEst = esMujer ? 'la estudiante' : 'el estudiante';
    const artAlum = esMujer ? 'alumna' : 'alumno';

    const fechaConocimientoTxt = rg.fecha_conocimiento ? formatearFechaEspanol(rg.fecha_conocimiento) : 'fecha no especificada';
    const quienConoce = rg.quien_conoce || 'el personal DECE institucional';
    const quienRefiere = rg.quien_refiere || 'su representante legal';
    const presuntoHecho = rg.presunto_hecho || 'presunto hecho de violencia';
    const fechaHecho = rg.fecha_presunto_hecho ? (rg.fecha_presunto_hecho.includes('mes') || rg.fecha_presunto_hecho.includes('año') ? rg.fecha_presunto_hecho : 'con fecha ' + formatearFechaEspanol(rg.fecha_presunto_hecho)) : 'en fecha no precisada';

    const nombreImplicado = imp.nombre ? `el Sr./Sra. ${imp.nombre}` : 'persona por determinar';
    const relacionImplicado = imp.cargo_relacion ? ` (${imp.cargo_relacion})` : '';

    const iniciales = est.iniciales || 'N.N.';
    const edad = est.edad ? (est.edad.includes('año') ? `de ${est.edad} de edad` : `de ${est.edad} años de edad`) : '';
    const curso = `${est.grado_curso || 'Preparatoria'}, Paralelo “${est.paralelo || 'B'}” de la Jornada ${(est.jornada || 'Matutina').toLowerCase()}`;

    let parrafo1 = `Con fecha ${fechaConocimientoTxt}, ${quienConoce} conoce por medio de ${quienRefiere}, sobre el presunto hecho de ${presuntoHecho} hacia ${artEst} ${iniciales} ${edad}, ${artAlum} de ${curso}, presuntamente ocurrido ${fechaHecho} por parte de ${nombreImplicado}${relacionImplicado}.`;

    const instancias = rg.instancias_activadas || 'las instancias correspondientes';
    let parrafo2 = `La Institución Educativa activó las rutas y protocolos denunciando el presunto hecho en ${instancias}.`;

    return `${parrafo1}\n\n${parrafo2}`;
  }

  // ==========================================
  // INICIALIZACIÓN DE LA APLICACIÓN
  // ==========================================
  async function initApp() {
    // Inyectar imágenes oficiales Base64 en variables CSS
    if (window.OFFLINE_ASSETS) {
      if (window.OFFLINE_ASSETS.fondoMembrete) {
        document.documentElement.style.setProperty('--fondo-membrete-url', `url("${window.OFFLINE_ASSETS.fondoMembrete}")`);
      }
      if (window.OFFLINE_ASSETS.escudoColegio) {
        document.documentElement.style.setProperty('--escudo-colegio-url', `url("${window.OFFLINE_ASSETS.escudoColegio}")`);
        const escudoImg = document.getElementById('sidebar-escudo-img');
        if (escudoImg) {
          escudoImg.src = window.OFFLINE_ASSETS.escudoColegio;
        }
      }
    }

    // 1. Cargar Configuración Institucional
    State.config = window.DECE_DB.getInstitucionConfig();
    cargarFormConfig();

    // 2. Cargar Borrador activo o Caso de Ejemplo
    const draft = window.DECE_DB.getPlanDraft();
    if (draft) {
      State.activePlan = draft;
    } else if (window.SAMPLE_CASE) {
      State.activePlan = JSON.parse(JSON.stringify(window.SAMPLE_CASE));
      window.DECE_DB.savePlanDraft(State.activePlan);
    } else {
      State.activePlan = crearPlanEnBlanco();
    }

    // 3. Cargar Nómina e Historial en segundo plano
    cargarNominaCache();
    cargarHistorialCasos();

    // 4. Renderizar Formulario y Navegación
    renderStepNav();
    poblarFormularioPlan();
    setupEventListeners();

    mostrarToast('Sistema listo. Todos los cambios se guardan localmente.', 'info');
  }

  // ==========================================
  // NAVEGACIÓN DE VISTAS (SIDEBAR)
  // ==========================================
  function cambiarVista(viewId) {
    State.currentView = viewId;
    document.querySelectorAll('.view-section').forEach(sec => sec.classList.add('hidden'));

    const target = document.getElementById(viewId);
    if (target) target.classList.remove('hidden');

    document.querySelectorAll('.sidebar-nav-btn').forEach(btn => {
      if (btn.dataset.view === viewId) {
        btn.classList.add('bg-blue-800', 'text-white');
        btn.classList.remove('text-blue-100', 'hover:bg-blue-800/60');
      } else {
        btn.classList.remove('bg-blue-800', 'text-white');
        btn.classList.add('text-blue-100', 'hover:bg-blue-800/60');
      }
    });

    if (viewId === 'view-historial') {
      cargarHistorialCasos();
    } else if (viewId === 'view-nomina') {
      renderTablaNomina();
    }
  }

  // ==========================================
  // NAVEGACIÓN DEL WIZARD (5 PASOS)
  // ==========================================
  function irAlPaso(pasoNum) {
    if (pasoNum < 1 || pasoNum > 5) return;
    State.currentStep = pasoNum;

    // Actualizar paneles de pasos
    document.querySelectorAll('.wizard-step-panel').forEach(panel => {
      const p = parseInt(panel.dataset.step, 10);
      if (p === pasoNum) {
        panel.classList.remove('hidden');
      } else {
        panel.classList.add('hidden');
      }
    });

    // Actualizar barra de pasos
    document.querySelectorAll('.step-item').forEach(item => {
      const p = parseInt(item.dataset.step, 10);
      item.classList.remove('active', 'completed');
      if (p === pasoNum) {
        item.classList.add('active');
      } else if (p < pasoNum) {
        item.classList.add('completed');
      }
    });

    // Actualizar etiqueta de paso
    const stepLabel = document.getElementById('current-step-label');
    if (stepLabel) stepLabel.textContent = pasoNum;

    // Actualizar botones de anterior y siguiente
    const btnPrev = document.getElementById('btn-prev-step');
    const btnNext = document.getElementById('btn-next-step');
    if (btnPrev) {
      btnPrev.disabled = (pasoNum === 1);
      btnPrev.classList.toggle('opacity-50', pasoNum === 1);
      btnPrev.classList.toggle('cursor-not-allowed', pasoNum === 1);
    }
    if (btnNext) {
      if (pasoNum === 5) {
        btnNext.innerHTML = 'Descargar / Imprimir &check;';
      } else {
        btnNext.innerHTML = 'Siguiente Paso &rarr;';
      }
    }

    // Desplazar contenedor al inicio
    const container = document.getElementById('wizard-form-container');
    if (container) container.scrollTop = 0;
  }

  function renderStepNav() {
    document.querySelectorAll('.step-item').forEach(item => {
      item.addEventListener('click', () => {
        const p = parseInt(item.dataset.step, 10);
        irAlPaso(p);
      });
    });

    const btnPrev = document.getElementById('btn-prev-step');
    const btnNext = document.getElementById('btn-next-step');

    if (btnPrev) {
      btnPrev.addEventListener('click', () => {
        if (State.currentStep > 1) irAlPaso(State.currentStep - 1);
      });
    }
    if (btnNext) {
      btnNext.addEventListener('click', () => {
        if (State.currentStep < 5) {
          irAlPaso(State.currentStep + 1);
        } else {
          recolectarDatosDelFormulario();
          window.DECE_DB.savePlanDraft(State.activePlan);
          abrirModalVistaPrevia();
        }
      });
    }
  }

  // ==========================================
  // POBLAR FORMULARIO CON EL PLAN ACTIVO
  // ==========================================
  function poblarFormularioPlan() {
    const plan = State.activePlan;
    if (!plan) return;

    // Sección 1: Diagnóstico
    setVal('plan-fecha-elaboracion', plan.fecha_elaboracion || '');
    const fechaTxt = formatearFechaEspanol(plan.fecha_elaboracion);
    plan.fecha_elaboracion_texto = fechaTxt;
    setText('plan-fecha-elaboracion-texto', fechaTxt);

    // Sección 2, 5 y 6: Estudiante, Caso e Implicado
    const est = plan.estudiante || {};
    setVal('est-nombres', est.nombres_completos || '');
    setVal('est-iniciales', est.iniciales || '');
    setVal('est-edad', est.edad || '5 años, 5 meses');
    setVal('est-sexo', est.sexo || 'Mujer');

    // Nivel / Grado, Paralelo, Jornada (Listas desplegables oficiales)
    setVal('est-grado', est.grado_curso || 'Preparatoria');
    setVal('est-paralelo', est.paralelo || 'B');
    setVal('est-jornada', est.jornada || 'Matutina');

    setVal('est-cedula', est.cedula || '');
    setVal('est-representante', est.representante || '');
    setVal('est-cedula-rep', est.cedula_representante || '');
    setVal('est-telefono-rep', est.telefono_representante || '');
    setVal('est-parentesco-rep', est.parentesco_representante || 'Madre');
    setVal('est-direccion', est.direccion_domicilio || '');

    const imp = plan.implicado || {};
    setVal('imp-nombre', imp.nombre || '');
    setVal('imp-edad', imp.edad || '');
    setVal('imp-sexo', imp.sexo || 'Hombre');
    setVal('imp-relacion', imp.cargo_relacion || '');

    const rg = plan.relato_guiado || {};
    setVal('rg-fecha-conocimiento', rg.fecha_conocimiento || '');
    setVal('rg-quien-conoce', rg.quien_conoce || '');
    setVal('rg-quien-refiere', rg.quien_refiere || '');
    setVal('rg-presunto-hecho', rg.presunto_hecho || '');
    setVal('rg-fecha-hecho', rg.fecha_presunto_hecho || '');
    setVal('rg-instancias', rg.instancias_activadas || '');

    // Relato final editable
    setVal('relato-final-textarea', plan.relato_final || '');

    // Sección 3: Factores de riesgo OMS
    renderCheckboxesFactoresRiesgo();

    // Sección 4: Situación de Violencia
    const sv = plan.situacion_violencia || {};
    setCheckboxes('violencia-tipo', sv.tipo !== undefined ? sv.tipo : ['Sexual']);
    setRadio('violencia-modalidad', sv.modalidad || 'Intrafamiliar');
    setVal('violencia-modalidad-otro', sv.modalidad_otro || '');
    setVal('violencia-relacion-agresor', sv.relacion_agresor || imp.cargo_relacion || '');

    // Sección 7: Acompañamiento Legal (Tarjetas amplias)
    renderCardsAcompanamientoLegal();

    // Sección 8: Objetivos y Alcance
    setVal('obj-general', plan.objetivo_general || '');
    setVal('obj-especificos', (plan.objetivos_especificos || []).join('\n'));
    setVal('obj-alcance', plan.alcance || '');

    // Sección 9: Matriz de Acciones
    renderTablaMatrizAcciones();

    // Firmas
    const firmas = plan.firmas || {};
    setVal('firma-dece-nombre', firmas.dece_nombre || State.config.analista_dece || '');
    setVal('firma-autoridad-nombre', firmas.autoridad_nombre || State.config.autoridad || '');
    setVal('firma-distrito-nombre', firmas.distrito_nombre || State.config.apoyo_distrital || '');

    // Anexos (Paso 5)
    renderListaAnexos();
  }

  // Renderizado dinámico de los checkboxes oficiales de Factores de Riesgo OMS
  function renderCheckboxesFactoresRiesgo() {
    const catalogo = window.CATALOGO_FACTORES_RIESGO || { individual: [], familiar: [], escolar: [] };
    const fr = State.activePlan.factores_riesgo || { individual: [], familiar: [], escolar: [] };

    function renderColumn(catKey, containerId, extraInputId) {
      const container = document.getElementById(containerId);
      if (!container) return;
      container.innerHTML = '';

      const items = catalogo[catKey] || [];
      const seleccionados = fr[catKey] || [];

      items.forEach((itemText) => {
        const isChecked = seleccionados.includes(itemText);
        const label = document.createElement('label');
        label.className = 'flex items-start space-x-2 text-xs text-slate-700 hover:text-slate-900 cursor-pointer p-1.5 rounded hover:bg-slate-100 transition-colors';
        label.innerHTML = `
          <input type="checkbox" class="checkbox-custom mt-0.5" data-cat="${catKey}" data-val="${escapeHtml(itemText)}" ${isChecked ? 'checked' : ''}>
          <span>${itemText}</span>
        `;
        container.appendChild(label);
      });

      const extraInput = document.getElementById(extraInputId);
      if (extraInput) {
        extraInput.value = fr[catKey + '_extra'] || '';
      }
    }

    renderColumn('individual', 'fr-col-individual', 'fr-individual-extra');
    renderColumn('familiar', 'fr-col-familiar', 'fr-familiar-extra');
    renderColumn('escolar', 'fr-col-escolar', 'fr-escolar-extra');
  }

  // ==============================================================
  // SECCIÓN 7: ACOMPAÑAMIENTO LEGAL EN TARJETAS AMPLIAS Y ORDENADAS
  // ==============================================================
  function renderCardsAcompanamientoLegal() {
    const container = document.getElementById('cards-acompanamiento-legal-container');
    if (!container) return;
    container.innerHTML = '';

    const list = State.activePlan.acompanamiento_legal || [];
    list.forEach((item, idx) => {
      const isNA = item.es_na === true || (item.fecha === 'N/A' && item.num_denuncia === 'N/A');
      item.es_na = isNA;

      const card = document.createElement('div');
      card.className = `border rounded-xl shadow-sm transition-all overflow-hidden ${
        isNA ? 'border-slate-200 bg-slate-50/70' : 'border-blue-200 bg-white ring-1 ring-blue-100'
      }`;

      card.innerHTML = `
        <!-- Cabecera de la Tarjeta -->
        <div class="px-5 py-3.5 flex items-center justify-between border-b ${
          isNA ? 'border-slate-200 bg-slate-100/60' : 'border-blue-100 bg-blue-50/50'
        }">
          <div class="flex items-center space-x-3">
            <div class="w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs ${
              isNA ? 'bg-slate-200 text-slate-600' : 'bg-blue-600 text-white'
            }">
              ${idx + 1}
            </div>
            <div>
              <h4 class="text-sm font-bold text-slate-900">${escapeHtml(item.instancia)}</h4>
              <span class="text-[11px] font-semibold px-2 py-0.5 rounded ${
                isNA ? 'bg-slate-200 text-slate-600' : 'bg-emerald-100 text-emerald-800'
              }">
                ${isNA ? 'No Aplica (N/A)' : 'Denuncia / Trámite Activo'}
              </span>
            </div>
          </div>

          <!-- Switch rápido Marcar N/A -->
          <label class="flex items-center space-x-2 cursor-pointer bg-white px-3 py-1.5 rounded-lg border border-slate-200 shadow-sm hover:border-slate-300 transition-colors">
            <input type="checkbox" class="checkbox-custom btn-toggle-na-card" data-idx="${idx}" ${isNA ? 'checked' : ''}>
            <span class="text-xs font-bold ${isNA ? 'text-amber-700' : 'text-slate-600'}">Marcar como N/A</span>
          </label>
        </div>

        <!-- Cuerpo de la Tarjeta -->
        <div class="p-5">
          ${isNA ? `
            <div class="py-3 px-4 bg-slate-100/80 rounded-lg text-xs text-slate-500 flex items-center justify-between">
              <div class="flex items-center space-x-2">
                <svg class="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                <span>Esta instancia está registrada como <strong>N/A</strong> (Total 0 en el documento oficial).</span>
              </div>
              <button type="button" class="btn-habilitar-instancia text-xs font-semibold text-blue-700 hover:text-blue-900 underline" data-idx="${idx}">
                Activar e ingresar trámite
              </button>
            </div>
          ` : `
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">Fecha de Denuncia / Trámite</label>
                <input type="date" class="input-custom text-xs legal-card-input" data-idx="${idx}" data-field="fecha" value="${item.fecha && item.fecha !== 'N/A' ? item.fecha : ''}">
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">N° de Denuncia / Trámite</label>
                <input type="text" class="input-custom text-xs legal-card-input" data-idx="${idx}" data-field="num_denuncia" placeholder="Ej: 170101800000000 / 17D07-00000" value="${item.num_denuncia && item.num_denuncia !== 'N/A' ? escapeHtml(item.num_denuncia) : ''}">
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">Estado Actual</label>
                <select class="input-custom text-xs legal-card-input" data-idx="${idx}" data-field="estado">
                  <option value="EN PROCESO" ${item.estado === 'EN PROCESO' ? 'selected' : ''}>EN PROCESO</option>
                  <option value="CON MEDIDAS DE PROTECCIÓN" ${item.estado === 'CON MEDIDAS DE PROTECCIÓN' ? 'selected' : ''}>CON MEDIDAS DE PROTECCIÓN</option>
                  <option value="REMITIDO A FISCALÍA" ${item.estado === 'REMITIDO A FISCALÍA' ? 'selected' : ''}>REMITIDO A FISCALÍA</option>
                  <option value="ARCHIVADO" ${item.estado === 'ARCHIVADO' ? 'selected' : ''}>ARCHIVADO</option>
                  <option value="OTRO" ${['EN PROCESO','CON MEDIDAS DE PROTECCIÓN','REMITIDO A FISCALÍA','ARCHIVADO'].includes(item.estado) ? '' : 'selected'}>OTRO</option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">Total</label>
                <input type="number" class="input-custom text-xs legal-card-input" data-idx="${idx}" data-field="total" value="${item.total && item.total !== '0' ? item.total : '1'}">
              </div>
              <div class="lg:col-span-2">
                <label class="block text-xs font-semibold text-slate-700 mb-1">Medidas Adoptadas</label>
                <textarea rows="2" class="input-custom text-xs legal-card-input" data-idx="${idx}" data-field="medidas" placeholder="Ej: EN PROCESO MEDIDAS DE PROTECCIÓN">${item.medidas && item.medidas !== 'N/A' ? escapeHtml(item.medidas) : ''}</textarea>
              </div>
            </div>
          `}
        </div>
      `;
      container.appendChild(card);
    });
  }

  // ==========================================
  // SECCIÓN 9: MATRIZ DE ACCIONES
  // ==========================================
  function renderTablaMatrizAcciones() {
    const tbody = document.getElementById('tbody-matriz-acciones');
    if (!tbody) return;
    tbody.innerHTML = '';

    const list = State.activePlan.matriz_acciones || [];
    list.forEach((row, idx) => {
      const esNoAplica = (row.quienes || '').toLowerCase() === 'no aplica';
      const tr = document.createElement('tr');
      tr.className = `border-b border-slate-200 hover:bg-slate-50 text-xs ${esNoAplica ? 'bg-slate-100/60' : ''}`;
      tr.innerHTML = `
        <td class="p-3 font-medium text-slate-800 align-top w-1/5">
          <div class="font-bold text-slate-800 mb-1">${escapeHtml(row.proceso || '')}</div>
          <button type="button" class="btn-toggle-noaplica text-[11px] px-2 py-0.5 rounded font-semibold transition-colors ${esNoAplica ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : 'bg-slate-200 text-slate-700 hover:bg-slate-300'}" data-idx="${idx}">
            ${esNoAplica ? '✓ No Aplica (Activar)' : 'Marcar No Aplica'}
          </button>
        </td>
        <td class="p-3 align-top w-2/5">
          <textarea rows="4" class="input-custom text-xs matriz-input" data-idx="${idx}" data-field="quienes">${escapeHtml(row.quienes || '')}</textarea>
        </td>
        <td class="p-3 align-top w-28">
          <textarea rows="2" class="input-custom text-xs text-center matriz-input" data-idx="${idx}" data-field="num_personas">${escapeHtml(row.num_personas || '')}</textarea>
        </td>
        <td class="p-3 align-top w-32">
          <textarea rows="2" class="input-custom text-xs matriz-input" data-idx="${idx}" data-field="fecha_inicio">${escapeHtml(row.fecha_inicio || '')}</textarea>
        </td>
        <td class="p-3 align-top w-36">
          <textarea rows="3" class="input-custom text-xs matriz-input" data-idx="${idx}" data-field="fecha_fin">${escapeHtml(row.fecha_fin || '')}</textarea>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  // ==========================================
  // PASO 5: ANEXOS (IMÁGENES DE RESPALDO)
  // ==========================================
  function renderListaAnexos() {
    const container = document.getElementById('anexos-list-container');
    if (!container) return;
    container.innerHTML = '';

    const anexos = State.activePlan.anexos || [];
    if (anexos.length === 0) {
      container.innerHTML = `
        <div class="text-center py-6 text-slate-400 bg-slate-50 border border-dashed border-slate-200 rounded-lg">
          <p class="text-xs font-semibold text-slate-500">No hay documentos de respaldo adjuntos aún</p>
          <p class="text-[11px] text-slate-400">Arrastra o selecciona imágenes (Denuncia Fiscalía, Ficha Derivación, Trámite Distrito)</p>
        </div>
      `;
      return;
    }

    anexos.forEach((anexo, idx) => {
      const card = document.createElement('div');
      card.className = 'flex items-center space-x-3 p-3 bg-white border border-slate-200 rounded-lg shadow-sm hover:border-slate-300 transition-all';
      card.innerHTML = `
        <div class="w-16 h-20 bg-slate-100 rounded border border-slate-200 flex-shrink-0 overflow-hidden relative cursor-pointer" onclick="window.DECE_App.verAnexoCompleto(${idx})">
          <img src="${anexo.dataUrl}" alt="${escapeHtml(anexo.titulo)}" class="w-full h-full object-cover">
          <div class="absolute inset-0 bg-black/20 hover:bg-transparent transition-colors flex items-center justify-center">
            <svg class="w-5 h-5 text-white drop-shadow" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg>
          </div>
        </div>
        <div class="flex-grow">
          <label class="block text-xs font-semibold text-slate-600 mb-1">Título del Anexo #${idx + 1}</label>
          <input type="text" class="input-custom text-xs anexo-titulo-input" data-idx="${idx}" value="${escapeHtml(anexo.titulo || '')}">
        </div>
        <div class="flex flex-col space-y-1">
          <button type="button" class="btn-subir-anexo p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded transition-colors" data-idx="${idx}" title="Mover arriba" ${idx === 0 ? 'disabled' : ''}>
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 15l7-7 7 7"></path></svg>
          </button>
          <button type="button" class="btn-eliminar-anexo p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded transition-colors" data-idx="${idx}" title="Eliminar anexo">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
          </button>
        </div>
      `;
      container.appendChild(card);
    });
  }

  // ==========================================
  // MODAL DE VISTA PREVIA CON MEMBRETE OFICIAL
  // ==========================================
  function abrirModalVistaPrevia() {
    recolectarDatosDelFormulario();
    const modal = document.getElementById('modal-vista-previa');
    if (modal) modal.classList.remove('hidden');
    renderLivePreview();
  }

  function cerrarModalVistaPrevia() {
    const modal = document.getElementById('modal-vista-previa');
    if (modal) modal.classList.add('hidden');
  }

  // Helper para convertir cualquier \n o \\n en líneas limpias sin caracteres de escape
  // Función para ajustar la escala de la vista previa A4 horizontal completa de borde a borde
  function ajustarEscalaVistaPrevia() {
    const modalBody = document.getElementById('modal-vista-previa-body');
    const scaleWrapper = document.getElementById('preview-scale-wrapper');
    const previewContent = document.getElementById('modal-live-preview-content');
    if (!modalBody || !scaleWrapper || !previewContent) return;

    // Resetear temporalmente transform para medir dimensiones naturales sin sesgo
    previewContent.style.transform = 'none';
    previewContent.style.transformOrigin = 'top center';

    // Medir ancho real de la sección renderizada por docx-preview
    const firstSection = previewContent.querySelector('.docx-wrapper > section.docx');
    if (!firstSection) return;

    const naturalWidth = Math.max(firstSection.scrollWidth, firstSection.offsetWidth, 1122);
    const availableWidth = modalBody.clientWidth - 48;

    if (availableWidth > 0 && naturalWidth > availableWidth) {
      const escala = availableWidth / naturalWidth;
      previewContent.style.transform = `scale(${escala})`;
      previewContent.style.transformOrigin = 'top center';
      // Ajustar altura efectiva del contenedor para evitar espacio en blanco excesivo inferior
      const naturalHeight = previewContent.scrollHeight || previewContent.offsetHeight || 800;
      scaleWrapper.style.height = `${naturalHeight * escala + 32}px`;
    } else {
      previewContent.style.transform = 'none';
      previewContent.style.transformOrigin = 'top center';
      scaleWrapper.style.height = 'auto';
    }
  }

  window.addEventListener('resize', () => {
    const modal = document.getElementById('modal-vista-previa');
    if (modal && !modal.classList.contains('hidden')) {
      ajustarEscalaVistaPrevia();
    }
  });

  // Helper para normalizar valores N/A
  function formatNA(val) {
    if (!val || typeof val !== 'string' || !val.trim() || val.trim().toLowerCase() === 'n/a' || val.trim().toLowerCase() === 'na') {
      return 'N/A';
    }
    return val.trim();
  }

  // ==========================================
  // VISTA PREVIA IDÉNTICA A WORD CON docx-preview
  // ==========================================
  async function renderLivePreview() {
    const previewContainer = document.getElementById('modal-live-preview-content');
    if (!previewContainer) return;

    // 1. Deshabilitar botones de imprimir mientras se genera el documento
    const btnModalImprimir = document.getElementById('btn-modal-imprimir-plan');
    const btnImprimirPrincipal = document.getElementById('btn-imprimir-plan');
    if (btnModalImprimir) {
      btnModalImprimir.disabled = true;
      btnModalImprimir.classList.add('opacity-50', 'cursor-not-allowed');
    }
    if (btnImprimirPrincipal) {
      btnImprimirPrincipal.disabled = true;
      btnImprimirPrincipal.classList.add('opacity-50', 'cursor-not-allowed');
    }

    // Mostrar spinner de carga
    previewContainer.innerHTML = `
      <div id="preview-loading-spinner" class="flex flex-col items-center justify-center p-12 text-slate-600 space-y-4">
        <svg class="animate-spin h-8 w-8 text-blue-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
        </svg>
        <span class="text-sm font-semibold tracking-wide">Renderizando vista previa oficial desde plantilla Word...</span>
      </div>
    `;

    try {
      recolectarDatosDelFormulario();
      const blob = await window.DECE_DocxExporter.generarBlobDocx(State.activePlan, State.config);

      // Eliminar spinner antes de inyectar el render
      previewContainer.innerHTML = '';

      if (window.docx && window.docx.renderAsync) {
        await window.docx.renderAsync(blob, previewContainer, null, {
          inWrapper: true,
          ignoreWidth: false,
          ignoreHeight: false,
          className: 'docx-preview-wrapper'
        });

        // Escalado responsivo automático para pantallas angostas
        ajustarEscalaVistaPrevia();
      } else {
        previewContainer.innerHTML = `
          <div class="p-6 bg-yellow-50 border border-yellow-200 rounded-lg text-yellow-800 text-sm">
            La librería docx-preview no está disponible en este momento.
          </div>
        `;
      }

      // Habilitar botón de imprimir tras éxito
      if (btnModalImprimir) {
        btnModalImprimir.disabled = false;
        btnModalImprimir.classList.remove('opacity-50', 'cursor-not-allowed');
      }
      if (btnImprimirPrincipal) {
        btnImprimirPrincipal.disabled = false;
        btnImprimirPrincipal.classList.remove('opacity-50', 'cursor-not-allowed');
      }
    } catch (err) {
      console.error('Error al renderizar vista previa con docx-preview:', err);
      // Ocultar spinner y mostrar mensaje exacto de error
      previewContainer.innerHTML = `
        <div class="p-6 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm max-w-xl mx-auto my-6 shadow-sm">
          <p class="font-bold text-base mb-2">Error al generar la vista previa oficial:</p>
          <p class="font-mono text-xs bg-white p-3 rounded border border-red-200 overflow-x-auto whitespace-pre-wrap">${escapeHtml(err.stack || err.message || String(err))}</p>
        </div>
      `;

      // Habilitar botón si falló para no dejar la UI congelada
      if (btnModalImprimir) {
        btnModalImprimir.disabled = false;
        btnModalImprimir.classList.remove('opacity-50', 'cursor-not-allowed');
      }
      if (btnImprimirPrincipal) {
        btnImprimirPrincipal.disabled = false;
        btnImprimirPrincipal.classList.remove('opacity-50', 'cursor-not-allowed');
      }
    }
  }

  function recolectarDatosDelFormulario() {
    const plan = State.activePlan;
    if (!plan) return;

    // Sección 1
    plan.fecha_elaboracion = getVal('plan-fecha-elaboracion') || plan.fecha_elaboracion;
    plan.fecha_elaboracion_texto = formatearFechaEspanol(plan.fecha_elaboracion);

    // Sección 2, 5 y 6
    plan.estudiante = plan.estudiante || {};
    plan.estudiante.nombres_completos = getVal('est-nombres');
    plan.estudiante.iniciales = getVal('est-iniciales');
    plan.estudiante.edad = getVal('est-edad') || '5 años, 5 meses';
    plan.estudiante.sexo = getVal('est-sexo');
    plan.estudiante.grado_curso = getVal('est-grado');
    plan.estudiante.paralelo = getVal('est-paralelo');
    plan.estudiante.jornada = getVal('est-jornada');
    plan.estudiante.cedula = getVal('est-cedula');
    plan.estudiante.representante = getVal('est-representante');
    plan.estudiante.cedula_representante = getVal('est-cedula-rep');
    plan.estudiante.telefono_representante = getVal('est-telefono-rep');
    plan.estudiante.parentesco_representante = getVal('est-parentesco-rep');
    plan.estudiante.direccion_domicilio = getVal('est-direccion');

    plan.implicado = plan.implicado || {};
    plan.implicado.nombre = getVal('imp-nombre');
    plan.implicado.edad = getVal('imp-edad');
    plan.implicado.sexo = getVal('imp-sexo');
    plan.implicado.cargo_relacion = getVal('imp-relacion');

    plan.relato_guiado = plan.relato_guiado || {};
    plan.relato_guiado.fecha_conocimiento = getVal('rg-fecha-conocimiento');
    plan.relato_guiado.quien_conoce = getVal('rg-quien-conoce');
    plan.relato_guiado.quien_refiere = getVal('rg-quien-refiere');
    plan.relato_guiado.presunto_hecho = getVal('rg-presunto-hecho');
    plan.relato_guiado.fecha_presunto_hecho = getVal('rg-fecha-hecho');
    plan.relato_guiado.instancias_activadas = getVal('rg-instancias');

    plan.relato_final = getVal('relato-final-textarea');

    // Sección 3: Factores de riesgo (Lectura directa de todos los checkboxes del DOM)
    plan.factores_riesgo = plan.factores_riesgo || { individual: [], familiar: [], escolar: [] };
    const indChecked = [];
    document.querySelectorAll('#fr-col-individual input[data-cat="individual"]:checked').forEach(cb => {
      if (cb.dataset.val) indChecked.push(cb.dataset.val);
    });
    plan.factores_riesgo.individual = indChecked;

    const famChecked = [];
    document.querySelectorAll('#fr-col-familiar input[data-cat="familiar"]:checked').forEach(cb => {
      if (cb.dataset.val) famChecked.push(cb.dataset.val);
    });
    plan.factores_riesgo.familiar = famChecked;

    const escChecked = [];
    document.querySelectorAll('#fr-col-escolar input[data-cat="escolar"]:checked').forEach(cb => {
      if (cb.dataset.val) escChecked.push(cb.dataset.val);
    });
    plan.factores_riesgo.escolar = escChecked;

    plan.factores_riesgo.individual_extra = getVal('fr-individual-extra');
    plan.factores_riesgo.familiar_extra = getVal('fr-familiar-extra');
    plan.factores_riesgo.escolar_extra = getVal('fr-escolar-extra');

    // Sección 4: Situación de violencia (Lectura directa de checkboxes, radios y campos)
    plan.situacion_violencia = plan.situacion_violencia || {};
    plan.situacion_violencia.tipo = getCheckboxes('violencia-tipo');
    plan.situacion_violencia.modalidad = getRadio('violencia-modalidad');
    plan.situacion_violencia.modalidad_otro = getVal('violencia-modalidad-otro');
    plan.situacion_violencia.relacion_agresor = getVal('violencia-relacion-agresor') || plan.implicado.cargo_relacion;

    // Sección 7: Acompañamiento legal (Lectura directa de inputs de tarjetas en el DOM)
    if (Array.isArray(plan.acompanamiento_legal)) {
      document.querySelectorAll('#cards-acompanamiento-legal-container .legal-card-input').forEach(input => {
        const idx = parseInt(input.dataset.idx, 10);
        const field = input.dataset.field;
        if (!isNaN(idx) && field && plan.acompanamiento_legal[idx]) {
          plan.acompanamiento_legal[idx][field] = input.value;
        }
      });
    }

    // Sección 8: Objetivos y Alcance
    plan.objetivo_general = getVal('obj-general');
    plan.objetivos_especificos = getVal('obj-especificos').split('\n').map(s => s.trim()).filter(Boolean);
    plan.alcance = getVal('obj-alcance');

    // Sección 9: Matriz de acciones (Lectura directa de inputs de la tabla en el DOM)
    if (Array.isArray(plan.matriz_acciones)) {
      document.querySelectorAll('#tbody-matriz-acciones .matriz-input').forEach(input => {
        const idx = parseInt(input.dataset.idx, 10);
        const field = input.dataset.field;
        if (!isNaN(idx) && field && plan.matriz_acciones[idx]) {
          plan.matriz_acciones[idx][field] = input.value;
        }
      });
    }

    // Firmas
    plan.firmas = plan.firmas || {};
    plan.firmas.dece_nombre = getVal('firma-dece-nombre');
    plan.firmas.autoridad_nombre = getVal('firma-autoridad-nombre');
    plan.firmas.distrito_nombre = getVal('firma-distrito-nombre');

    const ini = plan.estudiante.iniciales || 'Sin Iniciales';
    const cur = plan.estudiante.grado_curso || '';
    plan.titulo = `Caso ${ini} - ${cur}`;
  }

  // ==========================================
  // GESTIÓN DE EVENTOS DE FORMULARIO
  // ==========================================
  function setupEventListeners() {
    // 1. Inputs generales con autoguardado en tiempo real
    document.addEventListener('input', (e) => {
      if (e.target.closest('#wizard-form-container')) {
        if (e.target.id === 'est-nombres') {
          const inis = calcularIniciales(e.target.value);
          const iniInput = document.getElementById('est-iniciales');
          if (iniInput && (!iniInput.value || iniInput.dataset.auto === 'true')) {
            iniInput.value = inis;
            iniInput.dataset.auto = 'true';
          }
          mostrarSugerenciasEstudiante(e.target.value);
        }

        if (e.target.id === 'est-iniciales') {
          e.target.dataset.auto = 'false';
        }

        if (e.target.id === 'imp-relacion') {
          const relV = document.getElementById('violencia-relacion-agresor');
          if (relV && (!relV.value || relV.dataset.synced === 'true')) {
            relV.value = e.target.value;
            relV.dataset.synced = 'true';
          }
        }

        if (e.target.id === 'plan-fecha-elaboracion') {
          setText('plan-fecha-elaboracion-texto', formatearFechaEspanol(e.target.value));
        }

        scheduleAutoSave();
      }
    });

    // Cambios en selects y radios
    document.addEventListener('change', (e) => {
      if (e.target.closest('#wizard-form-container')) {
        if (e.target.classList.contains('checkbox-custom') && e.target.dataset.cat) {
          const cat = e.target.dataset.cat;
          const val = e.target.dataset.val;
          const arr = State.activePlan.factores_riesgo[cat] = State.activePlan.factores_riesgo[cat] || [];
          if (e.target.checked) {
            if (!arr.includes(val)) arr.push(val);
          } else {
            const idx = arr.indexOf(val);
            if (idx >= 0) arr.splice(idx, 1);
          }
        }

        scheduleAutoSave();
      }
    });

    // 2. Botón "Generar Relato Automático"
    const btnAutoRelato = document.getElementById('btn-auto-relato');
    if (btnAutoRelato) {
      btnAutoRelato.addEventListener('click', () => {
        recolectarDatosDelFormulario();
        const parrafo = generarParrafoRelato(State.activePlan);
        const txtArea = document.getElementById('relato-final-textarea');
        if (txtArea) {
          txtArea.value = parrafo;
          State.activePlan.relato_final = parrafo;
          scheduleAutoSave();
          mostrarToast('Relato generado automáticamente con los datos del estudiante.', 'success');
        }
      });
    }

    // 3. Tarjetas de Acompañamiento Legal (Paso 3)
    const cardsLegalContainer = document.getElementById('cards-acompanamiento-legal-container');
    if (cardsLegalContainer) {
      // Inputs de las tarjetas
      cardsLegalContainer.addEventListener('input', (e) => {
        if (e.target.classList.contains('legal-card-input')) {
          const idx = parseInt(e.target.dataset.idx, 10);
          const field = e.target.dataset.field;
          if (State.activePlan.acompanamiento_legal[idx]) {
            State.activePlan.acompanamiento_legal[idx][field] = e.target.value;
            scheduleAutoSave();
          }
        }
      });

      cardsLegalContainer.addEventListener('change', (e) => {
        if (e.target.classList.contains('legal-card-input')) {
          const idx = parseInt(e.target.dataset.idx, 10);
          const field = e.target.dataset.field;
          if (State.activePlan.acompanamiento_legal[idx]) {
            State.activePlan.acompanamiento_legal[idx][field] = e.target.value;
            scheduleAutoSave();
          }
        }

        // Toggle N/A
        if (e.target.classList.contains('btn-toggle-na-card')) {
          const idx = parseInt(e.target.dataset.idx, 10);
          const isChecked = e.target.checked;
          const item = State.activePlan.acompanamiento_legal[idx];
          if (item) {
            item.es_na = isChecked;
            if (isChecked) {
              item.fecha = 'N/A';
              item.num_denuncia = 'N/A';
              item.estado = 'N/A';
              item.medidas = 'N/A';
              item.total = '0';
            } else {
              item.fecha = State.activePlan.fecha_elaboracion || new Date().toISOString().split('T')[0];
              item.num_denuncia = '';
              item.estado = 'EN PROCESO';
              item.medidas = 'EN PROCESO MEDIDAS DE PROTECCIÓN';
              item.total = '1';
            }
            renderCardsAcompanamientoLegal();
            scheduleAutoSave();
            mostrarToast(`${item.instancia}: ${isChecked ? 'Marcada como N/A' : 'Activada'}`, 'info');
          }
        }
      });

      cardsLegalContainer.addEventListener('click', (e) => {
        const btnActivar = e.target.closest('.btn-habilitar-instancia');
        if (btnActivar) {
          const idx = parseInt(btnActivar.dataset.idx, 10);
          const item = State.activePlan.acompanamiento_legal[idx];
          if (item) {
            item.es_na = false;
            item.fecha = State.activePlan.fecha_elaboracion || new Date().toISOString().split('T')[0];
            item.num_denuncia = '';
            item.estado = 'EN PROCESO';
            item.medidas = 'EN PROCESO MEDIDAS DE PROTECCIÓN';
            item.total = '1';
            renderCardsAcompanamientoLegal();
            scheduleAutoSave();
          }
        }
      });
    }

    // Botón agregar instancia legal
    const btnAddLegal = document.getElementById('btn-add-legal-card');
    if (btnAddLegal) {
      btnAddLegal.addEventListener('click', () => {
        const nombre = prompt('Ingresa el nombre de la nueva instancia legal / administrativa:');
        if (nombre && nombre.trim()) {
          State.activePlan.acompanamiento_legal.push({
            instancia: nombre.trim(),
            es_na: false,
            fecha: State.activePlan.fecha_elaboracion || new Date().toISOString().split('T')[0],
            num_denuncia: '',
            estado: 'EN PROCESO',
            medidas: 'EN PROCESO',
            total: '1'
          });
          renderCardsAcompanamientoLegal();
          scheduleAutoSave();
          mostrarToast(`Instancia ${nombre} agregada.`, 'success');
        }
      });
    }

    // 4. Tabla Matriz de Acciones: inputs y toggle No Aplica
    const tbodyMatriz = document.getElementById('tbody-matriz-acciones');
    if (tbodyMatriz) {
      tbodyMatriz.addEventListener('input', (e) => {
        if (e.target.classList.contains('matriz-input')) {
          const idx = parseInt(e.target.dataset.idx, 10);
          const field = e.target.dataset.field;
          if (State.activePlan.matriz_acciones[idx]) {
            State.activePlan.matriz_acciones[idx][field] = e.target.value;
            scheduleAutoSave();
          }
        }
      });

      tbodyMatriz.addEventListener('click', (e) => {
        const btnToggle = e.target.closest('.btn-toggle-noaplica');
        if (btnToggle) {
          const idx = parseInt(btnToggle.dataset.idx, 10);
          const row = State.activePlan.matriz_acciones[idx];
          if (!row) return;

          if ((row.quienes || '').toLowerCase() === 'no aplica') {
            row.quienes = 'Estrategias y acciones según protocolo DECE...';
            row.num_personas = '1';
            row.fecha_inicio = State.activePlan.fecha_elaboracion ? formatearFechaEC(State.activePlan.fecha_elaboracion) : 'Fecha';
            row.fecha_fin = 'Mientras la/el estudiante se encuentre en la institución educativa o mientras se cierre el caso.';
          } else {
            row.quienes = 'No aplica';
            row.num_personas = 'No aplica';
            row.fecha_inicio = 'No aplica';
            row.fecha_fin = 'No aplica';
          }
          renderTablaMatrizAcciones();
          scheduleAutoSave();
        }
      });
    }

    // 5. Botón regenerar Alcance
    const btnRegenerarAlcance = document.getElementById('btn-regenerar-alcance');
    if (btnRegenerarAlcance) {
      btnRegenerarAlcance.addEventListener('click', () => {
        const c = State.config;
        const nuevoAlcance = `El presente plan de acompañamiento y restitución se desarrolla dando cumplimiento a la normativa legal vigente en la ${c.nombre_ie || 'Escuela de Educación Básica Fiscal “Lucía Albán de Romero”'}, que cuenta con una población estudiantil de ${c.poblacion_detalle || '386 estudiantes, 16 docentes, 1 DECE Institucional, 1 Docente de Apoyo a la Inclusión y 1 profesional administrativo'}. Se realizará en todos los ámbitos para lograr y garantizar el bienestar integral de la/el estudiante y de la comunidad educativa.`;
        setVal('obj-alcance', nuevoAlcance);
        State.activePlan.alcance = nuevoAlcance;
        scheduleAutoSave();
        mostrarToast('Texto de Alcance actualizado con la configuración actual.', 'success');
      });
    }

    // 6. Subida de Anexos (Imágenes)
    setupAnexosUploader();

    // 7. Botones de Barra Superior y Modales
    const btnAbrirPreview = document.getElementById('btn-abrir-vista-previa');
    if (btnAbrirPreview) {
      btnAbrirPreview.addEventListener('click', abrirModalVistaPrevia);
    }

    const btnCerrarModal = document.getElementById('btn-cerrar-modal-preview');
    if (btnCerrarModal) {
      btnCerrarModal.addEventListener('click', cerrarModalVistaPrevia);
    }

    // Botón Cargar Caso de Ejemplo
    const btnCargarEjemplo = document.getElementById('btn-cargar-ejemplo');
    if (btnCargarEjemplo) {
      btnCargarEjemplo.addEventListener('click', () => {
        if (!window.SAMPLE_CASE) {
          alert('Datos de ejemplo no disponibles.');
          return;
        }
        if (confirm('¿Cargar el caso de ejemplo P.G.M.J.? Esto reemplazará el borrador actual.')) {
          State.activePlan = JSON.parse(JSON.stringify(window.SAMPLE_CASE));
          window.DECE_DB.savePlanDraft(State.activePlan);
          poblarFormularioPlan();
          irAlPaso(1);
          cambiarVista('view-editor');
          mostrarToast('Caso de ejemplo P.G.M.J. cargado exitosamente.', 'success');
        }
      });
    }

    // Botón Nuevo Plan
    const btnNuevoPlan = document.getElementById('btn-nuevo-plan');
    if (btnNuevoPlan) {
      btnNuevoPlan.addEventListener('click', () => {
        if (confirm('¿Iniciar un nuevo plan? Se guardará el caso actual y se abrirá una plantilla en blanco.')) {
          if (State.activePlan && State.activePlan.estudiante?.iniciales) {
            window.DECE_DB.guardarCasoEnHistorial(State.activePlan);
          }
          State.activePlan = crearPlanEnBlanco();
          window.DECE_DB.savePlanDraft(State.activePlan);
          poblarFormularioPlan();
          irAlPaso(1);
          cambiarVista('view-editor');
          mostrarToast('Nuevo plan en blanco iniciado.', 'info');
        }
      });
    }

    // Botón Guardar en Historial
    const btnGuardarHistorial = document.getElementById('btn-guardar-historial');
    if (btnGuardarHistorial) {
      btnGuardarHistorial.addEventListener('click', async () => {
        recolectarDatosDelFormulario();
        await window.DECE_DB.guardarCasoEnHistorial(State.activePlan);
        mostrarToast('Plan guardado exitosamente en el Historial de Casos.', 'success');
      });
    }

    // Botón Descargar Word (.docx)
    const btnDescargarDocx = document.getElementById('btn-descargar-docx');
    const btnModalDescargarDocx = document.getElementById('btn-modal-descargar-docx');
    const descargarHandler = async () => {
      recolectarDatosDelFormulario();
      try {
        mostrarToast('Generando documento Word con membrete oficial...', 'info');
        await window.DECE_DocxExporter.exportarPlanDocx(State.activePlan, State.config);
        mostrarToast('Documento Word (.docx) descargado correctamente.', 'success');
      } catch (err) {
        console.error(err);
        alert('Error al generar el documento Word: ' + err.message);
      }
    };
    if (btnDescargarDocx) btnDescargarDocx.addEventListener('click', descargarHandler);
    if (btnModalDescargarDocx) btnModalDescargarDocx.addEventListener('click', descargarHandler);

    // Botón Imprimir (Ctrl + P)
    const btnImprimir = document.getElementById('btn-imprimir-plan');
    const btnModalImprimir = document.getElementById('btn-modal-imprimir-plan');
    const imprimirHandler = async () => {
      recolectarDatosDelFormulario();
      const modal = document.getElementById('modal-vista-previa');
      if (modal) modal.classList.remove('hidden');
      await renderLivePreview();
      setTimeout(() => {
        window.print();
      }, 300);
    };
    if (btnImprimir) btnImprimir.addEventListener('click', imprimirHandler);
    if (btnModalImprimir) btnModalImprimir.addEventListener('click', imprimirHandler);

    window.addEventListener('beforeprint', () => {
      recolectarDatosDelFormulario();
      const modal = document.getElementById('modal-vista-previa');
      if (modal) modal.classList.remove('hidden');
      renderLivePreview();
    });

    // Botón Exportar Respaldo (.json)
    const btnExportarRespaldo = document.getElementById('btn-exportar-respaldo');
    if (btnExportarRespaldo) {
      btnExportarRespaldo.addEventListener('click', async () => {
        recolectarDatosDelFormulario();
        await window.DECE_DB.exportarRespaldoCompletoJSON();
        mostrarToast('Copia de respaldo (.json) descargada para guardar en USB.', 'success');
      });
    }

    // Input Importar Respaldo (.json)
    const inputImportarRespaldo = document.getElementById('input-importar-respaldo');
    if (inputImportarRespaldo) {
      inputImportarRespaldo.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (evt) => {
          try {
            const res = await window.DECE_DB.importarRespaldoCompletoJSON(evt.target.result);
            if (res.success) {
              mostrarToast(`Respaldo restaurado: ${res.casos} casos y ${res.estudiantes} estudiantes cargados.`, 'success');
              initApp();
            } else {
              alert('Error al restaurar respaldo: ' + res.error);
            }
          } catch (err) {
            alert('Formato de archivo de respaldo no válido.');
          }
        };
        reader.readAsText(file);
      });
    }

    // Navegación Sidebar
    document.querySelectorAll('.sidebar-nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        cambiarVista(btn.dataset.view);
      });
    });
  }

  // ==========================================
  // CARGA Y GESTIÓN DE ANEXOS (IMÁGENES)
  // ==========================================
  function setupAnexosUploader() {
    const dropzone = document.getElementById('dropzone-anexos');
    const fileInput = document.getElementById('input-file-anexos');
    const container = document.getElementById('anexos-list-container');

    if (!dropzone || !fileInput) return;

    dropzone.addEventListener('click', () => fileInput.click());

    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    });

    dropzone.addEventListener('dragleave', () => {
      dropzone.classList.remove('dragover');
    });

    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        procesarArchivosImagenes(e.dataTransfer.files);
      }
    });

    fileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length > 0) {
        procesarArchivosImagenes(e.target.files);
      }
    });

    if (container) {
      container.addEventListener('input', (e) => {
        if (e.target.classList.contains('anexo-titulo-input')) {
          const idx = parseInt(e.target.dataset.idx, 10);
          if (State.activePlan.anexos[idx]) {
            State.activePlan.anexos[idx].titulo = e.target.value;
            scheduleAutoSave();
          }
        }
      });

      container.addEventListener('click', (e) => {
        const btnEliminar = e.target.closest('.btn-eliminar-anexo');
        if (btnEliminar) {
          const idx = parseInt(btnEliminar.dataset.idx, 10);
          if (confirm('¿Eliminar este anexo?')) {
            State.activePlan.anexos.splice(idx, 1);
            renderListaAnexos();
            scheduleAutoSave();
          }
          return;
        }

        const btnSubir = e.target.closest('.btn-subir-anexo');
        if (btnSubir) {
          const idx = parseInt(btnSubir.dataset.idx, 10);
          if (idx > 0) {
            const temp = State.activePlan.anexos[idx];
            State.activePlan.anexos[idx] = State.activePlan.anexos[idx - 1];
            State.activePlan.anexos[idx - 1] = temp;
            renderListaAnexos();
            scheduleAutoSave();
          }
        }
      });
    }
  }

  function optimizarImagen(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const MAX_WIDTH = 1200;
          let width = img.width;
          let height = img.height;

          if (width > MAX_WIDTH) {
            height = Math.round((height * MAX_WIDTH) / width);
            width = MAX_WIDTH;
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);

          const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
          const dataUrl = canvas.toDataURL(mime, 0.88);
          resolve({
            dataUrl,
            tipo: mime,
            width,
            height
          });
        };
        img.onerror = reject;
        img.src = e.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  async function procesarArchivosImagenes(fileList) {
    const anexos = State.activePlan.anexos = State.activePlan.anexos || [];

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      if (!file.type.startsWith('image/')) continue;

      try {
        const opt = await optimizarImagen(file);
        let tituloDefecto = 'Documento de Respaldo';
        if (anexos.length === 0) tituloDefecto = 'Denuncia Fiscalía General del Estado';
        else if (anexos.length === 1) tituloDefecto = 'Ficha de Derivación Institucional - DECE';
        else if (anexos.length === 2) tituloDefecto = 'Solicitud de Atención Ciudadana Distrito 17D07';

        anexos.push({
          id: 'anexo_' + Date.now() + '_' + i,
          titulo: tituloDefecto,
          tipo: opt.tipo,
          dataUrl: opt.dataUrl
        });
      } catch (err) {
        console.error('Error optimizando imagen:', err);
      }
    }

    renderListaAnexos();
    scheduleAutoSave();
    mostrarToast('Imágenes de respaldo agregadas con éxito.', 'success');
  }

  // ==========================================
  // NÓMINA DE ESTUDIANTES (EXCEL Y AUTOCOMPLETADO)
  // ==========================================
  async function cargarNominaCache() {
    State.nomina = await window.DECE_DB.obtenerNominaCompleta();
    const badge = document.getElementById('nomina-total-badge');
    if (badge) badge.textContent = State.nomina.length;
  }

  function setupNominaExcel() {
    const inputFile = document.getElementById('input-excel-nomina');
    if (!inputFile) return;

    inputFile.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      if (!window.XLSX) {
        alert('Librería SheetJS no cargada.');
        return;
      }

      const reader = new FileReader();
      reader.onload = async (evt) => {
        try {
          const data = new Uint8Array(evt.target.result);
          const workbook = window.XLSX.read(data, { type: 'array' });
          const firstSheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[firstSheetName];
          const rawRows = window.XLSX.utils.sheet_to_json(worksheet, { defval: '' });

          if (!rawRows || rawRows.length === 0) {
            alert('El archivo Excel no contiene filas de datos.');
            return;
          }

          const parsedStudents = [];
          rawRows.forEach((row) => {
            const nombres = row['NOMBRES'] || row['Nombres'] || row['ESTUDIANTE'] || row['Estudiante'] || row['APELLIDOS Y NOMBRES'] || row['Apellidos y Nombres'] || '';
            const cedula = String(row['CEDULA'] || row['Cédula'] || row['IDENTIFICACION'] || row['Documento'] || '').trim();
            
            // Mapear curso a los 3 niveles oficiales
            let cursoRaw = String(row['CURSO'] || row['Curso'] || row['GRADO'] || row['Grado'] || row['Nivel'] || 'Preparatoria');
            let curso = 'Preparatoria';
            if (cursoRaw.toLowerCase().includes('1') && !cursoRaw.toLowerCase().includes('egb')) curso = 'Inicial 1';
            else if (cursoRaw.toLowerCase().includes('2')) curso = 'Inicial 2';
            else curso = 'Preparatoria';

            let paralelo = String(row['PARALELO'] || row['Paralelo'] || 'A').toUpperCase().trim();
            if (!['A', 'B', 'C'].includes(paralelo)) paralelo = 'A';

            let jornada = String(row['JORNADA'] || row['Jornada'] || 'Matutina');
            if (!['Matutina', 'Vespertina'].includes(jornada)) jornada = 'Matutina';

            const edad = String(row['EDAD'] || row['Edad'] || '5').replace(/[^0-9]/g, '');
            const sexo = (row['SEXO'] || row['Sexo'] || row['GENERO'] || 'Mujer').toString().toLowerCase().includes('h') ? 'Hombre' : 'Mujer';
            const rep = row['REPRESENTANTE'] || row['Representante'] || row['PADRE/MADRE'] || '';
            const telRep = String(row['TELEFONO'] || row['Teléfono'] || row['CELULAR'] || '');
            const dir = row['DIRECCION'] || row['Dirección'] || '';

            if (nombres || cedula) {
              parsedStudents.push({
                nombres_completos: nombres,
                iniciales: calcularIniciales(nombres),
                cedula,
                grado_curso: curso,
                paralelo,
                jornada,
                edad: edad || '5',
                sexo,
                representante: rep,
                telefono_representante: telRep,
                direccion_domicilio: dir
              });
            }
          });

          await window.DECE_DB.guardarNominaEstudiantes(parsedStudents);
          await cargarNominaCache();
          renderTablaNomina();
          mostrarToast(`Nómina cargada: ${parsedStudents.length} estudiantes listos para autocompletar.`, 'success');
        } catch (err) {
          console.error(err);
          alert('Error al leer el archivo Excel: ' + err.message);
        }
      };
      reader.readAsArrayBuffer(file);
    });

    const btnDescargarPlantilla = document.getElementById('btn-descargar-plantilla-excel');
    if (btnDescargarPlantilla) {
      btnDescargarPlantilla.addEventListener('click', descargarPlantillaExcelEjemplo);
    }

    const searchNomina = document.getElementById('search-nomina-input');
    if (searchNomina) {
      searchNomina.addEventListener('input', (e) => {
        renderTablaNomina(e.target.value);
      });
    }
  }

  function descargarPlantillaExcelEjemplo() {
    if (!window.XLSX) return;

    const datosEjemplo = [
      {
        'APELLIDOS Y NOMBRES': 'Pérez Gómez María José',
        'CEDULA': '1799999999',
        'EDAD': '5',
        'SEXO': 'Mujer',
        'GRADO': 'Preparatoria',
        'PARALELO': 'B',
        'JORNADA': 'Matutina',
        'REPRESENTANTE': 'Gómez Andrade Ana Lucía',
        'TELEFONO': '0999999999',
        'DIRECCION': 'Av. Principal S/N y Calle Secundaria'
      },
      {
        'APELLIDOS Y NOMBRES': 'Morales Quishpe Mateo Alexander',
        'CEDULA': '1750482910',
        'EDAD': '4',
        'SEXO': 'Hombre',
        'GRADO': 'Inicial 2',
        'PARALELO': 'A',
        'JORNADA': 'Matutina',
        'REPRESENTANTE': 'Laura Patricia Quishpe',
        'TELEFONO': '098 765 4321',
        'DIRECCION': 'La Ecuatoriana, Calle S46'
      },
      {
        'APELLIDOS Y NOMBRES': 'Guamán Pillajo Camila Belén',
        'CEDULA': '1789234156',
        'EDAD': '3',
        'SEXO': 'Mujer',
        'GRADO': 'Inicial 1',
        'PARALELO': 'B',
        'JORNADA': 'Vespertina',
        'REPRESENTANTE': 'Carlos Pillajo',
        'TELEFONO': '099 123 4567',
        'DIRECCION': 'Quitumbe, Calle B'
      }
    ];

    const ws = window.XLSX.utils.json_to_sheet(datosEjemplo);
    const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, 'Estudiantes');
    window.XLSX.writeFile(wb, 'Plantilla_Nomina_Estudiantes_DECE.xlsx');
  }

  function renderTablaNomina(query = '') {
    const tbody = document.getElementById('tbody-nomina-estudiantes');
    if (!tbody) return;
    tbody.innerHTML = '';

    const q = query.toLowerCase().trim();
    const filtrados = State.nomina.filter(e => {
      if (!q) return true;
      return (e.nombres_completos || '').toLowerCase().includes(q) ||
             (e.cedula || '').toLowerCase().includes(q) ||
             (e.grado_curso || '').toLowerCase().includes(q) ||
             (e.iniciales || '').toLowerCase().includes(q);
    });

    if (filtrados.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-slate-400">No se encontraron estudiantes en la nómina.</td></tr>`;
      return;
    }

    filtrados.slice(0, 100).forEach(e => {
      const tr = document.createElement('tr');
      tr.className = 'border-b border-slate-200 hover:bg-slate-50 text-xs';
      tr.innerHTML = `
        <td class="p-2 font-medium text-slate-900">${escapeHtml(e.nombres_completos || '')}</td>
        <td class="p-2 font-bold text-blue-700">${escapeHtml(e.iniciales || '')}</td>
        <td class="p-2 text-slate-600">${escapeHtml(e.cedula || '')}</td>
        <td class="p-2">${escapeHtml(e.grado_curso || '')} "${escapeHtml(e.paralelo || 'A')}"</td>
        <td class="p-2 text-center">${escapeHtml(e.edad || '')}</td>
        <td class="p-2">${escapeHtml(e.sexo || '')}</td>
        <td class="p-2 text-center">
          <button type="button" class="btn-seleccionar-estudiante px-2.5 py-1 bg-blue-50 text-blue-700 hover:bg-blue-100 font-semibold rounded border border-blue-200 transition-colors" data-id="${e.id || ''}">
            Usar en Plan
          </button>
        </td>
      `;
      tbody.appendChild(tr);

      tr.querySelector('.btn-seleccionar-estudiante').addEventListener('click', () => {
        aplicarEstudianteAlPlan(e);
      });
    });
  }

  function mostrarSugerenciasEstudiante(query) {
    const list = document.getElementById('est-sugerencias-list');
    if (!list) return;

    if (!query || query.trim().length < 2 || State.nomina.length === 0) {
      list.classList.add('hidden');
      return;
    }

    const q = query.toLowerCase().trim();
    const coincidencias = State.nomina.filter(e => (e.nombres_completos || '').toLowerCase().includes(q)).slice(0, 5);

    if (coincidencias.length === 0) {
      list.classList.add('hidden');
      return;
    }

    list.innerHTML = '';
    coincidencias.forEach(est => {
      const item = document.createElement('div');
      item.className = 'p-2 hover:bg-blue-50 cursor-pointer border-b border-slate-100 text-xs flex justify-between items-center';
      item.innerHTML = `
        <div>
          <span class="font-bold text-slate-800">${escapeHtml(est.nombres_completos)}</span>
          <span class="text-blue-600 font-semibold ml-2">(${escapeHtml(est.iniciales)})</span>
          <div class="text-[11px] text-slate-500">${escapeHtml(est.grado_curso)} - Paralelo ${escapeHtml(est.paralelo)}</div>
        </div>
        <span class="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-mono">${escapeHtml(est.cedula || 'Sin CI')}</span>
      `;
      item.addEventListener('click', () => {
        aplicarEstudianteAlPlan(est);
        list.classList.add('hidden');
      });
      list.appendChild(item);
    });

    list.classList.remove('hidden');
  }

  function aplicarEstudianteAlPlan(est) {
    setVal('est-nombres', est.nombres_completos || '');
    setVal('est-iniciales', est.iniciales || calcularIniciales(est.nombres_completos));
    setVal('est-edad', est.edad || '5');
    setVal('est-sexo', est.sexo || 'Mujer');
    setVal('est-grado', est.grado_curso || 'Preparatoria');
    setVal('est-paralelo', est.paralelo || 'B');
    setVal('est-jornada', est.jornada || 'Matutina');
    setVal('est-cedula', est.cedula || '');
    if (est.representante) setVal('est-representante', est.representante);
    if (est.telefono_representante) setVal('est-telefono-rep', est.telefono_representante);
    if (est.direccion_domicilio) setVal('est-direccion', est.direccion_domicilio);

    scheduleAutoSave();
    cambiarVista('view-editor');
    irAlPaso(1);
    mostrarToast(`Estudiante ${est.nombres_completos} cargado con éxito.`, 'success');
  }

  // ==========================================
  // HISTORIAL DE CASOS (INDEXEDDB)
  // ==========================================
  async function cargarHistorialCasos(query = '') {
    State.casos = await window.DECE_DB.obtenerTodosLosCasos();
    const badge = document.getElementById('historial-total-badge');
    if (badge) badge.textContent = State.casos.length;

    const tbody = document.getElementById('tbody-historial-casos');
    if (!tbody) return;
    tbody.innerHTML = '';

    const q = query.toLowerCase().trim();
    const filtrados = State.casos.filter(c => {
      if (!q) return true;
      const ini = (c.estudiante?.iniciales || '').toLowerCase();
      const tit = (c.titulo || '').toLowerCase();
      const nom = (c.estudiante?.nombres_completos || '').toLowerCase();
      const cur = (c.estudiante?.grado_curso || '').toLowerCase();
      return ini.includes(q) || tit.includes(q) || nom.includes(q) || cur.includes(q);
    });

    if (filtrados.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="p-8 text-center text-slate-400">No hay casos guardados en el historial aún.</td></tr>`;
      return;
    }

    filtrados.forEach(caso => {
      const tr = document.createElement('tr');
      tr.className = 'border-b border-slate-200 hover:bg-slate-50 text-xs';
      const fechaElab = caso.fecha_elaboracion_texto || caso.fecha_elaboracion || 'N/A';
      const ini = caso.estudiante?.iniciales || 'N.N.';
      const grado = caso.estudiante?.grado_curso || '';
      const paralelo = caso.estudiante?.paralelo ? `"${caso.estudiante.paralelo}"` : '';
      const tipoRaw = caso.situacion_violencia?.tipo;
      const tipoViolencia = Array.isArray(tipoRaw) ? (tipoRaw.join(', ') || 'N/A') : (tipoRaw || 'N/A');

      tr.innerHTML = `
        <td class="p-3 font-bold text-blue-900">${escapeHtml(ini)}</td>
        <td class="p-3 text-slate-700">${escapeHtml(grado)} ${escapeHtml(paralelo)}</td>
        <td class="p-3"><span class="px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">${escapeHtml(tipoViolencia)}</span></td>
        <td class="p-3 text-slate-600">${escapeHtml(fechaElab)}</td>
        <td class="p-3 text-slate-500 font-mono text-[11px]">${caso.updated_at ? new Date(caso.updated_at).toLocaleDateString() : '-'}</td>
        <td class="p-3 text-center space-x-1.5">
          <button type="button" class="btn-editar-caso px-2 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded font-medium transition-colors" data-id="${caso.id}">
            Editar
          </button>
          <button type="button" class="btn-duplicar-caso px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded font-medium transition-colors" data-id="${caso.id}">
            Duplicar
          </button>
          <button type="button" class="btn-descargar-caso-docx px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-medium transition-colors" data-id="${caso.id}" title="Descargar Word">
            Word
          </button>
          <button type="button" class="btn-eliminar-caso p-1 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded transition-colors" data-id="${caso.id}" title="Eliminar">
            <svg class="w-4 h-4 inline" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
          </button>
        </td>
      `;
      tbody.appendChild(tr);

      tr.querySelector('.btn-editar-caso').addEventListener('click', async () => {
        const fullCaso = await window.DECE_DB.obtenerCasoPorId(caso.id);
        if (fullCaso) {
          State.activePlan = fullCaso;
          window.DECE_DB.savePlanDraft(State.activePlan);
          poblarFormularioPlan();
          irAlPaso(1);
          cambiarVista('view-editor');
          mostrarToast(`Caso ${ini} abierto para edición.`, 'info');
        }
      });

      tr.querySelector('.btn-duplicar-caso').addEventListener('click', async () => {
        await window.DECE_DB.duplicarCasoPorId(caso.id);
        cargarHistorialCasos();
        mostrarToast('Caso duplicado exitosamente.', 'success');
      });

      tr.querySelector('.btn-descargar-caso-docx').addEventListener('click', async () => {
        const fullCaso = await window.DECE_DB.obtenerCasoPorId(caso.id);
        if (fullCaso) {
          await window.DECE_DocxExporter.exportarPlanDocx(fullCaso, State.config);
        }
      });

      tr.querySelector('.btn-eliminar-caso').addEventListener('click', async () => {
        if (confirm(`¿Estás seguro de eliminar el caso de ${ini}? Esta acción no se puede deshacer.`)) {
          await window.DECE_DB.eliminarCasoPorId(caso.id);
          cargarHistorialCasos();
          mostrarToast('Caso eliminado del historial.', 'info');
        }
      });
    });

    const searchHistorial = document.getElementById('search-historial-input');
    if (searchHistorial && !searchHistorial.dataset.listening) {
      searchHistorial.dataset.listening = 'true';
      searchHistorial.addEventListener('input', (e) => {
        cargarHistorialCasos(e.target.value);
      });
    }
  }

  // ==========================================
  // CONFIGURACIÓN INSTITUCIONAL
  // ==========================================
  function cargarFormConfig() {
    const c = State.config;
    setVal('cfg-nombre-ie', c.nombre_ie || '');
    setVal('cfg-amie', c.amie || '');
    setVal('cfg-sostenimiento', c.sostenimiento || 'Fiscal');
    setVal('cfg-direccion', c.direccion || '');
    setVal('cfg-provincia', c.provincia_canton_parroquia || '');
    setVal('cfg-telefono-ie', c.telefono_ie || '');
    setVal('cfg-autoridad', c.autoridad || '');
    setVal('cfg-telefono-autoridad', c.telefono_autoridad || '');
    setVal('cfg-email-ie', c.email_ie || '');
    setVal('cfg-analista-dece', c.analista_dece || '');
    setVal('cfg-distrito', c.distrito || '');
    setVal('cfg-poblacion', c.poblacion_detalle || '');
    setVal('cfg-num-estudiantes', c.num_estudiantes || '386');
    setVal('cfg-num-docentes', c.num_docentes || '16');
    setVal('cfg-num-padres', c.num_padres || '386');
    setVal('cfg-num-admin', c.num_administrativos || '1');
    setVal('cfg-apoyo-distrital', c.apoyo_distrital || '');

    const headerIE = document.getElementById('header-institucion-nombre');
    if (headerIE) headerIE.textContent = c.nombre_ie || 'Escuela de Educación Básica Fiscal “Lucía Albán de Romero”';
  }

  function setupConfigForm() {
    const btnGuardar = document.getElementById('btn-guardar-config');
    const btnReset = document.getElementById('btn-reset-config');

    if (btnGuardar) {
      btnGuardar.addEventListener('click', () => {
        State.config = {
          nombre_ie: getVal('cfg-nombre-ie'),
          amie: getVal('cfg-amie'),
          sostenimiento: getVal('cfg-sostenimiento'),
          direccion: getVal('cfg-direccion'),
          provincia_canton_parroquia: getVal('cfg-provincia'),
          telefono_ie: getVal('cfg-telefono-ie'),
          autoridad: getVal('cfg-autoridad'),
          telefono_autoridad: getVal('cfg-telefono-autoridad'),
          email_ie: getVal('cfg-email-ie'),
          analista_dece: getVal('cfg-analista-dece'),
          distrito: getVal('cfg-distrito'),
          poblacion_detalle: getVal('cfg-poblacion'),
          num_estudiantes: getVal('cfg-num-estudiantes'),
          num_docentes: getVal('cfg-num-docentes'),
          num_padres: getVal('cfg-num-padres'),
          num_administrativos: getVal('cfg-num-admin'),
          apoyo_distrital: getVal('cfg-apoyo-distrital')
        };
        window.DECE_DB.saveInstitucionConfig(State.config);
        cargarFormConfig();
        mostrarToast('Configuración Institucional guardada exitosamente.', 'success');
      });
    }

    if (btnReset) {
      btnReset.addEventListener('click', () => {
        if (confirm('¿Restablecer datos institucionales predeterminados (Lucía Albán de Romero)?')) {
          State.config = JSON.parse(JSON.stringify(window.DEFAULT_CONFIG || {}));
          window.DECE_DB.saveInstitucionConfig(State.config);
          cargarFormConfig();
          mostrarToast('Datos institucionales restablecidos.', 'info');
        }
      });
    }
  }

  // ==========================================
  // MODAL / VISTA DE ANEXO COMPLETO
  // ==========================================
  function verAnexoCompleto(idx) {
    const anexo = State.activePlan?.anexos?.[idx];
    if (!anexo) return;

    let modal = document.getElementById('modal-image-preview');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'modal-image-preview';
      modal.className = 'fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4';
      modal.innerHTML = `
        <div class="relative max-w-4xl max-h-[90vh] bg-white rounded-lg overflow-hidden shadow-2xl flex flex-col">
          <div class="p-3 bg-slate-900 text-white flex justify-between items-center">
            <h3 id="modal-img-title" class="font-bold text-sm"></h3>
            <button type="button" class="text-slate-400 hover:text-white text-lg font-bold px-2 py-1" onclick="document.getElementById('modal-image-preview').classList.add('hidden')">&times;</button>
          </div>
          <div class="p-2 overflow-auto flex-grow flex items-center justify-center bg-slate-100">
            <img id="modal-img-src" src="" alt="Vista previa" class="max-w-full max-h-[80vh] object-contain shadow">
          </div>
        </div>
      `;
      document.body.appendChild(modal);
    }

    document.getElementById('modal-img-title').textContent = anexo.titulo || 'Anexo';
    document.getElementById('modal-img-src').src = anexo.dataUrl;
    modal.classList.remove('hidden');
  }

  // ==========================================
  // NOTIFICACIONES TOAST FLOTANTES
  // ==========================================
  function mostrarToast(mensaje, tipo = 'info') {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'fixed bottom-4 right-4 z-50 flex flex-col space-y-2 pointer-events-none no-print';
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    const colorBg = tipo === 'success' ? 'bg-emerald-600' : tipo === 'warning' ? 'bg-amber-600' : 'bg-slate-800';
    toast.className = `${colorBg} text-white text-xs px-4 py-2.5 rounded-lg shadow-xl flex items-center space-x-2 pointer-events-auto transition-all duration-300 transform translate-y-2 opacity-0`;
    toast.innerHTML = `<span>${escapeHtml(mensaje)}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.classList.remove('translate-y-2', 'opacity-0');
    }, 10);

    setTimeout(() => {
      toast.classList.add('opacity-0', 'translate-y-2');
      setTimeout(() => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 300);
    }, 3500);
  }

  // ==========================================
  // FUNCIONES DE UTILIDAD PARA EL DOM
  // ==========================================
  function getVal(id) {
    const el = document.getElementById(id);
    return el ? el.value : '';
  }

  function setVal(id, val) {
    const el = document.getElementById(id);
    if (el) el.value = val !== undefined && val !== null ? val : '';
  }

  function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text !== undefined && text !== null ? text : '';
  }

  function getRadio(name) {
    const checked = document.querySelector(`input[name="${name}"]:checked`);
    return checked ? checked.value : '';
  }

  function setRadio(name, val) {
    const radios = document.querySelectorAll(`input[name="${name}"]`);
    radios.forEach(r => {
      r.checked = (r.value === val);
    });
  }

  function getCheckboxes(name) {
    const checked = document.querySelectorAll(`input[name="${name}"]:checked`);
    return Array.from(checked).map(cb => cb.value);
  }

  function setCheckboxes(name, vals) {
    const arr = Array.isArray(vals)
      ? vals
      : (typeof vals === 'string' && vals.trim() ? vals.split(',').map(s => s.trim()) : []);
    const checkboxes = document.querySelectorAll(`input[name="${name}"]`);
    checkboxes.forEach(cb => {
      cb.checked = arr.includes(cb.value);
    });
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ==========================================
  // ARRANQUE EN DOMCONTENTLOADED
  // ==========================================
  document.addEventListener('DOMContentLoaded', () => {
    initApp();
    setupNominaExcel();
    setupConfigForm();
  });

  // Exportar API global para interacción
  window.DECE_App = {
    irAlPaso,
    cambiarVista,
    verAnexoCompleto,
    aplicarEstudianteAlPlan,
    mostrarToast,
    abrirModalVistaPrevia,
    cerrarModalVistaPrevia
  };

})();
