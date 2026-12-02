/**
 * docx-exporter.js - Motor de exportación OpenXML de Réplica Exacta
 * Utiliza Docxtemplater, PizZip y la plantilla oficial FORMATO PDA.docx inyectada en Base64.
 * Incluye inyección nativa de Anexos gráficos en el paquete OpenXML con escalado exacto.
 */

(function (window) {
  'use strict';

  function formatNA(val) {
    if (!val || typeof val !== 'string' || !val.trim() || val.trim().toLowerCase() === 'n/a' || val.trim().toLowerCase() === 'na') {
      return 'N/A';
    }
    return val.trim();
  }

  function formatearFechaEC(fechaISO) {
    if (!fechaISO || typeof fechaISO !== 'string') return fechaISO || '';
    return fechaISO.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, '$3/$2/$1');
  }
  if (!window.formatearFechaEC) {
    window.formatearFechaEC = formatearFechaEC;
  }

  function escapeXml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function formatearFechaEspanol(fechaStr) {
    if (!fechaStr) return '';
    try {
      const partes = fechaStr.split('-');
      if (partes.length === 3) {
        const dia = parseInt(partes[2], 10);
        const mesIndex = parseInt(partes[1], 10) - 1;
        const anio = partes[0];
        const meses = [
          'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
          'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
        ];
        if (mesIndex >= 0 && mesIndex < 12) {
          return `${dia} de ${meses[mesIndex]} de ${anio}`;
        }
      }
    } catch (e) {
      console.warn('Error al formatear fecha:', e);
    }
    return fechaStr;
  }

  function base64ToUint8Array(dataUriOrBase64) {
    if (!dataUriOrBase64) return null;
    const clean = dataUriOrBase64.includes(',') ? dataUriOrBase64.split(',')[1] : dataUriOrBase64;
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  function getImageDimensions(dataUrl) {
    return new Promise((resolve) => {
      if (typeof Image === 'undefined') {
        resolve({ width: 800, height: 600 });
        return;
      }
      const img = new Image();
      img.onload = () => {
        resolve({ width: img.naturalWidth || 800, height: img.naturalHeight || 600 });
      };
      img.onerror = () => {
        resolve({ width: 800, height: 600 });
      };
      img.src = dataUrl;
    });
  }

  function extraerExtension(dataUrl) {
    if (dataUrl && dataUrl.startsWith('data:image/png')) return 'png';
    return 'jpeg';
  }

  /**
   * Prepara los datos del plan y de la configuración para alimentar las etiquetas de Docxtemplater
   */
  function prepararDatosDocxtemplater(plan, config) {
    plan = plan || {};
    config = config || {};
    const est = plan.estudiante || {};
    const imp = plan.implicado || {};
    const fr = plan.factores_riesgo || {};
    const sv = plan.situacion_violencia || {};
    const firmas = plan.firmas || {};
    const legals = plan.acompanamiento_legal || [];
    const matriz = plan.matriz_acciones || [];

    // Sección 1: Diagnóstico
    const institucion = config.nombre_ie || config.institucion || 'Escuela de Educación Básica Fiscal “Lucía Albán de Romero”';
    const codigo_amie = config.amie || '17H00448';
    const sostenimiento = config.sostenimiento || 'Fiscal';
    const direccion = config.direccion || 'La Ecuatoriana, Joaquín Enríquez S46a e Ignacio Lecumberry';
    const ubicacion = config.provincia_canton_parroquia || config.ubicacion || 'Pichincha, Quito, La Ecuatoriana';
    const telefono_ie = config.telefono_ie || config.telefono_institucional || '02-2694311';
    const autoridad = firmas.autoridad_nombre || config.autoridad || 'Msc. Lorena Karina Armas Castillo';
    const telefono_autoridad = config.telefono_autoridad || '099 261 4044';
    const correo_ie = config.email_ie || config.correo || '17H00448@gmail.com';
    const fecha_plan = plan.fecha_elaboracion_texto || formatearFechaEspanol(plan.fecha_elaboracion) || '28 de septiembre de 2026';

    // Sección 2: Caso
    const relato_caso = plan.relato_final || (plan.relato_guiado?.presunto_hecho || 'Sin relato del caso especificado.');

    // Sección 3: Factores de riesgo (con viñeta única garantizada y sin doble •)
    const formatearItemRiesgo = (item) => {
      if (!item) return '';
      const str = String(item).trim();
      return str.startsWith('•') ? str : `• ${str}`;
    };

    const indList = (fr.individual || []).concat(fr.individual_extra ? [fr.individual_extra] : []).filter(Boolean);
    const famList = (fr.familiar || []).concat(fr.familiar_extra ? [fr.familiar_extra] : []).filter(Boolean);
    const escList = (fr.escolar || []).concat(fr.escolar_extra ? [fr.escolar_extra] : []).filter(Boolean);

    const riesgos_individual = indList.length > 0 
      ? indList.map(formatearItemRiesgo).join('\n')
      : '• Ninguno registrado';
    const riesgos_familiar = famList.length > 0 
      ? famList.map(formatearItemRiesgo).join('\n')
      : '• Ninguno registrado';
    const riesgos_escolar = escList.length > 0 
      ? escList.map(formatearItemRiesgo).join('\n')
      : '• Ninguno registrado';

    // Sección 4: Situación de violencia (Checkbox symbols, soporte múltiple)
    const tipoRaw = Array.isArray(sv.tipo) ? sv.tipo.join(', ') : (sv.tipo || '');
    const tipo = tipoRaw.toLowerCase();
    const chk_fisica = tipo.includes('física') || tipo.includes('fisica') ? '☒' : '☐';
    const chk_psicologica = tipo.includes('psicológica') || tipo.includes('psicologica') ? '☒' : '☐';
    const chk_sexual = tipo.includes('sexual') ? '☒' : '☐';
    const chk_negligencia = tipo.includes('negligencia') ? '☒' : '☐';
    const chk_virtual = tipo.includes('virtual') ? '☒' : '☐';

    const mod = (sv.modalidad || '').toLowerCase();
    const chk_institucional = mod.includes('institucional') ? '☒' : '☐';
    const chk_intrafamiliar = mod.includes('intrafamiliar') ? '☒' : '☐';
    const chk_pares = mod.includes('pares') || mod.includes('entre pares') ? '☒' : '☐';
    const chk_otros = mod.includes('otro') ? '☒' : '☐';
    const otros_detalle = sv.modalidad_otro || (chk_otros === '☒' ? 'Especificado' : '_______________________');

    const relacion_agresor = sv.relacion_agresor || imp.cargo_relacion || 'No determinada';

    // Sección 5 y 6: Víctima e Implicado
    const num_victimas = '1';
    const iniciales_victima = est.iniciales || 'N.N.';
    const edad_victima = est.edad ? (est.edad.includes('año') ? est.edad : `${est.edad} años`) : '5 años';
    const sexo_victima = est.sexo || 'Mujer';
    const grado = est.grado_curso || 'Preparatoria';
    const par = est.paralelo || 'B';
    const jor = est.jornada || 'Matutina';
    const nivel_instruccion = `${grado} Paralelo “${par}” de la Jornada ${jor}`;

    const nombre_implicado = imp.nombre || 'Presunto implicado';
    const edad_implicado = imp.edad ? (imp.edad.includes('año') ? imp.edad : `${imp.edad} años`) : 'N/A';
    const sexo_implicado = imp.sexo || 'Hombre';
    const cargo_implicado = imp.cargo_relacion || 'Presunto agresor';

    // Sección 7: Acompañamiento legal (Table 1)
    const findLegal = (namePattern) => {
      return legals.find(l => (l.instancia || '').toLowerCase().includes(namePattern.toLowerCase())) || {};
    };

    const rowDistrito = findLegal('distrito');
    const rowFiscalia = findLegal('fiscalía') || findLegal('fiscalia');
    const rowJunta = findLegal('junta');
    const rowOtras = findLegal('otras') || (legals.length > 3 ? legals[3] : {});

    const mapLegal = (row) => ({
      fecha: formatNA(formatearFechaEC(row.fecha)),
      numero: formatNA(row.num_denuncia),
      medidas: formatNA(row.medidas),
      estado: formatNA(row.estado),
      total: row.total !== undefined ? String(row.total) : (formatNA(row.fecha) === 'N/A' ? '0' : '1')
    });

    const lDistrito = mapLegal(rowDistrito);
    const lFiscalia = mapLegal(rowFiscalia);
    const lJunta = mapLegal(rowJunta);
    const lOtras = mapLegal(rowOtras);

    // Sección 8: Objetivos y Alcance
    const objetivo_general = plan.objetivo_general || 'Garantizar la prevención, atención oportuna, la restitución de derechos vulnerados de la estudiante mediante el acompañamiento y seguimiento establecido en el modelo DECE, para promover el bienestar integral de la comunidad educativa y su permanencia en el sistema educativo nacional.';
    
    let objEspList = plan.objetivos_especificos;
    if (typeof objEspList === 'string') {
      objEspList = objEspList.split('\n').map(s => s.trim()).filter(Boolean);
    }
    const objetivos_especificos = (objEspList && objEspList.length > 0)
      ? objEspList.map(o => o.startsWith('•') ? o : `• ${o}`).join('\n')
      : '• Brindar apoyo emocional, académico, físico y social mientras la estudiante se encuentre en la institución educativa.\n• Prevenir la vulneración de los derechos de la estudiante y de la comunidad educativa.\n• Acompañar y restituir los derechos presuntamente vulnerados de la estudiante durante el proceso educativo de acuerdo a las competencias del Ministerio de Educación (Modelo DECE).\n• Establecer mecanismos de acción de protección para que se restituya el derecho de creer en un entorno educativo saludable, libre de violencia.\n• Involucrar a la familia como actor importante dentro del desarrollo psicoafectivo de la estudiante.';

    const alcance = plan.alcance || `El presente plan de acompañamiento y restitución se desarrolla dando cumplimiento a la normativa legal vigente en la ${institucion}, que cuenta con una población estudiantil de 386 estudiantes, 16 docentes, 1 DECE Institucional, 1 Docente de Apoyo a la Inclusión y 1 profesional administrativo (Autoridad Institucional). Se realizará en todos los ámbitos para lograr y garantizar el bienestar integral de la estudiante y de la comunidad educativa.`;

    // Sección 9: Matriz de Acciones (9 filas fijas oficiales)
    const matrizData = {};
    for (let i = 1; i <= 9; i++) {
      const row = matriz[i - 1] || {};
      let quienesTxt = row.quienes || 'No aplica';
      // Asegurar que en Acompañamiento pedagógico (fila 8) aparezca DECE arriba de Estrategias implementadas...
      if (i === 8 && quienesTxt.toLowerCase() !== 'no aplica' && !/^DECE\b/m.test(quienesTxt)) {
        quienesTxt = `DECE\n${quienesTxt}`;
      }
      matrizData[`ejecutores_${i}`] = quienesTxt;
      matrizData[`num_personas_${i}`] = row.num_personas || 'No aplica';
      matrizData[`fecha_inicio_${i}`] = formatearFechaEC(row.fecha_inicio) || 'No aplica';
      matrizData[`fecha_fin_${i}`] = formatearFechaEC(row.fecha_fin) || 'No aplica';
    }

    // Firmas
    const nombre_dece = firmas.dece_nombre || config.analista_dece || 'Lcda. Diana Beatriz Andrade Parra';
    const nombre_autoridad = firmas.autoridad_nombre || config.autoridad || 'Msc. Lorena Karina Armas Castillo';
    const nombre_distrito = firmas.distrito_nombre || config.apoyo_distrital || 'DECE de Apoyo al Distrito 17D07 – Quitumbe';

    return {
      institucion,
      codigo_amie,
      sostenimiento,
      direccion,
      ubicacion,
      telefono_ie,
      autoridad,
      telefono_autoridad,
      correo_ie,
      fecha_plan,
      relato_caso,
      riesgos_individual,
      riesgos_familiar,
      riesgos_escolar,
      chk_fisica,
      chk_psicologica,
      chk_sexual,
      chk_negligencia,
      chk_virtual,
      chk_institucional,
      chk_intrafamiliar,
      chk_pares,
      chk_otros,
      otros_detalle,
      relacion_agresor,
      num_victimas,
      iniciales_victima,
      edad_victima,
      sexo_victima,
      nivel_instruccion,
      nombre_implicado,
      edad_implicado,
      sexo_implicado,
      cargo_implicado,
      distrito_fecha: lDistrito.fecha,
      distrito_numero: lDistrito.numero,
      distrito_medidas: lDistrito.medidas,
      distrito_estado: lDistrito.estado,
      distrito_total: lDistrito.total,
      fiscalia_fecha: lFiscalia.fecha,
      fiscalia_numero: lFiscalia.numero,
      fiscalia_medidas: lFiscalia.medidas,
      fiscalia_estado: lFiscalia.estado,
      fiscalia_total: lFiscalia.total,
      junta_fecha: lJunta.fecha,
      junta_numero: lJunta.numero,
      junta_medidas: lJunta.medidas,
      junta_estado: lJunta.estado,
      junta_total: lJunta.total,
      otras_fecha: lOtras.fecha,
      otras_numero: lOtras.numero,
      otras_medidas: lOtras.medidas,
      otras_estado: lOtras.estado,
      otras_total: lOtras.total,
      objetivo_general,
      objetivos_especificos,
      alcance,
      ...matrizData,
      nombre_dece,
      nombre_autoridad,
      nombre_distrito
    };
  }

  /**
   * Aplica negrita (<w:b/>) a encabezados y prefijos exactos en la columna "¿Quiénes ejecutarán?" de la Sección 9
   */
  function aplicarNegritasSeccion9(zip) {
    const docFile = zip.file('word/document.xml');
    if (!docFile || typeof DOMParser === 'undefined') return;

    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(docFile.asText(), 'application/xml');
    const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

    const exactHeadings = [
      'DECE',
      'REFERENCIA EXTERNA',
      'Estrategias implementadas y a implementar para realizar el acompañamiento:',
      'Estrategias implementadas y a implementar para realizar el seguimiento:',
      'Estrategias implementadas y a implementar:',
      'Resultados esperados:'
    ];

    const boldPrefixes = [
      'Fiscalía:',
      'Junta Metropolitana de protección de Derechos:',
      'Junta Metropolitana de Protección de Derechos:',
      'Distrito 17D07:'
    ];

    function setRunBold(rPr, isBold) {
      let bEl = null;
      let bCsEl = null;
      for (let i = 0; i < rPr.childNodes.length; i++) {
        const ch = rPr.childNodes[i];
        if (ch.localName === 'b') bEl = ch;
        if (ch.localName === 'bCs') bCsEl = ch;
      }
      if (isBold) {
        if (!bEl) {
          bEl = xmlDoc.createElementNS(W_NS, 'w:b');
          rPr.appendChild(bEl);
        }
        if (!bCsEl) {
          bCsEl = xmlDoc.createElementNS(W_NS, 'w:bCs');
          rPr.appendChild(bCsEl);
        }
      } else {
        if (bEl) rPr.removeChild(bEl);
        if (bCsEl) rPr.removeChild(bCsEl);
      }
    }

    function createRun(text, templateRPr, isBold) {
      const r = xmlDoc.createElementNS(W_NS, 'w:r');
      const rPr = templateRPr ? templateRPr.cloneNode(true) : xmlDoc.createElementNS(W_NS, 'w:rPr');
      setRunBold(rPr, isBold);
      r.appendChild(rPr);

      const t = xmlDoc.createElementNS(W_NS, 'w:t');
      t.setAttribute('xml:space', 'preserve');
      t.textContent = text;
      r.appendChild(t);
      return r;
    }

    const tables = xmlDoc.getElementsByTagNameNS(W_NS, 'tbl');
    for (let t = 0; t < tables.length; t++) {
      const tbl = tables[t];
      const rows = [];
      for (let c = 0; c < tbl.childNodes.length; c++) {
        if (tbl.childNodes[c].localName === 'tr') rows.push(tbl.childNodes[c]);
      }
      if (rows.length < 2) continue;
      const headerText = rows[0].textContent || '';
      if (!headerText.includes('Proceso implementado') && !headerText.includes('¿Quiénes ejecutarán?')) continue;

      for (let rIdx = 1; rIdx < rows.length; rIdx++) {
        const cells = [];
        for (let c = 0; c < rows[rIdx].childNodes.length; c++) {
          if (rows[rIdx].childNodes[c].localName === 'tc') cells.push(rows[rIdx].childNodes[c]);
        }
        if (cells.length < 2) continue;

        const targetCell = cells[1]; // Columna "¿Quiénes ejecutarán?"
        const paras = [];
        for (let p = 0; p < targetCell.childNodes.length; p++) {
          if (targetCell.childNodes[p].localName === 'p') paras.push(targetCell.childNodes[p]);
        }

        paras.forEach((p) => {
          const fullText = p.textContent || '';
          const trimmed = fullText.trim();
          if (!trimmed) return;

          const firstRun = p.getElementsByTagNameNS(W_NS, 'r')[0];
          const templateRPr = firstRun ? firstRun.getElementsByTagNameNS(W_NS, 'rPr')[0] : null;

          const matchedPrefix = boldPrefixes.find(pref => trimmed.startsWith(pref));
          const isExactHeading = exactHeadings.includes(trimmed);

          if (!isExactHeading && !matchedPrefix) return;

          // Limpiar runs existentes manteniendo pPr
          const toRemove = [];
          for (let ch = 0; ch < p.childNodes.length; ch++) {
            if (p.childNodes[ch].localName !== 'pPr') toRemove.push(p.childNodes[ch]);
          }
          toRemove.forEach(node => p.removeChild(node));

          if (isExactHeading) {
            p.appendChild(createRun(fullText, templateRPr, true));
          } else if (matchedPrefix) {
            const idxPref = fullText.indexOf(matchedPrefix);
            const beforeAndPref = fullText.substring(0, idxPref + matchedPrefix.length);
            const rest = fullText.substring(idxPref + matchedPrefix.length);
            p.appendChild(createRun(beforeAndPref, templateRPr, true));
            if (rest) {
              p.appendChild(createRun(rest, templateRPr, false));
            }
          }
        });
      }
    }

    const serializer = new XMLSerializer();
    zip.file('word/document.xml', serializer.serializeToString(xmlDoc));
  }

  /**
   * Inyecta los anexos (imágenes del Paso 5) al final del paquete OpenXML (PizZip)
   * Coloca hasta 3 imágenes juntas en una sola página horizontal dentro de una tabla invisible 1x3.
   */
  async function inyectarAnexosAlDocx(zip, anexos) {
    if (!anexos || anexos.length === 0) return;

    // 1. Leer document.xml.rels y encontrar el rId más alto
    let relsXml = zip.file('word/_rels/document.xml.rels').asText();
    const idMatches = relsXml.match(/Id="rId(\d+)"/g) || [];
    let maxId = 0;
    idMatches.forEach(m => {
      const num = parseInt(m.replace(/[^0-9]/g, ''), 10);
      if (num > maxId) maxId = num;
    });

    // 2. Leer [Content_Types].xml para asegurar extensiones png / jpg
    let contentTypesXml = zip.file('[Content_Types].xml').asText();
    if (!contentTypesXml.includes('Extension="jpeg"')) {
      contentTypesXml = contentTypesXml.replace('</Types>', '<Default Extension="jpeg" ContentType="image/jpeg"/></Types>');
    }
    if (!contentTypesXml.includes('Extension="jpg"')) {
      contentTypesXml = contentTypesXml.replace('</Types>', '<Default Extension="jpg" ContentType="image/jpeg"/></Types>');
    }
    if (!contentTypesXml.includes('Extension="png"')) {
      contentTypesXml = contentTypesXml.replace('</Types>', '<Default Extension="png" ContentType="image/png"/></Types>');
    }
    zip.file('[Content_Types].xml', contentTypesXml);

    let docXml = zip.file('word/document.xml').asText();
    const bodyCloseIndex = docXml.lastIndexOf('</w:body>');
    if (bodyCloseIndex === -1) return;

    // Cada imagen escalada proporcionalmente a máx. 7.8 cm de ancho x 10.5 cm de alto (1 cm = 360,000 EMUs)
    const MAX_CELL_IMG_W_EMU = 2808000; // 7.8 cm
    const MAX_CELL_IMG_H_EMU = 3780000; // 10.5 cm
    const COL_WIDTHS_DXA = [4620, 4621, 4620]; // Suma = 13861 dxa

    const validAnexos = anexos.filter(a => a && a.dataUrl);
    if (validAnexos.length === 0) return;

    let anexosXml = '';

    for (let start = 0; start < validAnexos.length; start += 3) {
      const chunk = validAnexos.slice(start, start + 3);

      // Único salto de página al comenzar la sección (y por cada grupo adicional de 3)
      anexosXml += `
        <w:p>
          <w:pPr>
            <w:pageBreakBefore/>
            <w:spacing w:before="60" w:after="100"/>
            <w:jc w:val="center"/>
          </w:pPr>
          <w:r>
            <w:rPr>
              <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>
              <w:b/>
              <w:sz w:val="22"/>
              <w:color w:val="1E293B"/>
            </w:rPr>
            <w:t>ANEXOS: DOCUMENTOS DE RESPALDO Y DERIVACIÓN</w:t>
          </w:r>
        </w:p>
      `;

      let cellsXml = '';
      for (let colIdx = 0; colIdx < 3; colIdx++) {
        const colW = COL_WIDTHS_DXA[colIdx];
        const globalIdx = start + colIdx;
        const anexo = chunk[colIdx];

        if (!anexo) {
          cellsXml += `
            <w:tc>
              <w:tcPr><w:tcW w:w="${colW}" w:type="dxa"/></w:tcPr>
              <w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr></w:p>
            </w:tc>
          `;
          continue;
        }

        maxId++;
        const rId = `rId${maxId}`;
        const ext = extraerExtension(anexo.dataUrl);
        const mediaFileName = `anexo_${globalIdx + 1}.${ext}`;
        const mediaPath = `word/media/${mediaFileName}`;

        const imgBytes = base64ToUint8Array(anexo.dataUrl);
        zip.file(mediaPath, imgBytes, { binary: true });

        const relEntry = `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${mediaFileName}"/>`;
        relsXml = relsXml.replace('</Relationships>', `${relEntry}</Relationships>`);

        const dims = await getImageDimensions(anexo.dataUrl);
        const imgAspect = (dims.width || 800) / (dims.height || 600);
        let emuWidth = MAX_CELL_IMG_W_EMU;
        let emuHeight = Math.round(emuWidth / imgAspect);

        if (emuHeight > MAX_CELL_IMG_H_EMU) {
          emuHeight = MAX_CELL_IMG_H_EMU;
          emuWidth = Math.round(emuHeight * imgAspect);
        }

        const docPrId = 1000 + globalIdx;
        const rawTitulo = anexo.titulo || `DOCUMENTO DE RESPALDO ${globalIdx + 1}`;
        const anexoTitulo = escapeXml(`${globalIdx + 1}. ${rawTitulo}`);

        cellsXml += `
          <w:tc>
            <w:tcPr>
              <w:tcW w:w="${colW}" w:type="dxa"/>
              <w:vAlign w:val="top"/>
            </w:tcPr>
            <w:p>
              <w:pPr>
                <w:spacing w:before="20" w:after="60"/>
                <w:jc w:val="center"/>
              </w:pPr>
              <w:r>
                <w:rPr>
                  <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>
                  <w:b/>
                  <w:sz w:val="18"/>
                  <w:color w:val="1E293B"/>
                </w:rPr>
                <w:t>${anexoTitulo}</w:t>
              </w:r>
            </w:p>
            <w:p>
              <w:pPr>
                <w:spacing w:before="20" w:after="20"/>
                <w:jc w:val="center"/>
              </w:pPr>
              <w:r>
                <w:drawing>
                  <wp:inline distT="0" distB="0" distL="0" distR="0">
                    <wp:extent cx="${emuWidth}" cy="${emuHeight}"/>
                    <wp:effectExtent l="0" t="0" r="0" b="0"/>
                    <wp:docPr id="${docPrId}" name="${mediaFileName}" descr="${anexoTitulo}"/>
                    <wp:cNvGraphicFramePr>
                      <a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/>
                    </wp:cNvGraphicFramePr>
                    <a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
                      <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
                        <pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
                          <pic:nvPicPr>
                            <pic:cNvPr id="${docPrId}" name="${mediaFileName}"/>
                            <pic:cNvPicPr/>
                          </pic:nvPicPr>
                          <pic:blipFill>
                            <a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="${rId}"/>
                            <a:stretch><a:fillRect/></a:stretch>
                          </pic:blipFill>
                          <pic:spPr>
                            <a:xfrm>
                              <a:off x="0" y="0"/>
                              <a:ext cx="${emuWidth}" cy="${emuHeight}"/>
                            </a:xfrm>
                            <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
                          </pic:spPr>
                        </pic:pic>
                      </a:graphicData>
                    </a:graphic>
                  </wp:inline>
                </w:drawing>
              </w:r>
            </w:p>
          </w:tc>
        `;
      }

      anexosXml += `
        <w:tbl>
          <w:tblPr>
            <w:tblW w:w="13861" w:type="dxa"/>
            <w:tblInd w:w="0" w:type="dxa"/>
            <w:tblBorders>
              <w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/>
              <w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>
              <w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/>
              <w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>
              <w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>
              <w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>
            </w:tblBorders>
            <w:tblCellMar>
              <w:top w:w="40" w:type="dxa"/>
              <w:bottom w:w="40" w:type="dxa"/>
              <w:left w:w="60" w:type="dxa"/>
              <w:right w:w="60" w:type="dxa"/>
            </w:tblCellMar>
            <w:tblLayout w:type="fixed"/>
          </w:tblPr>
          <w:tblGrid>
            <w:gridCol w:w="${COL_WIDTHS_DXA[0]}"/>
            <w:gridCol w:w="${COL_WIDTHS_DXA[1]}"/>
            <w:gridCol w:w="${COL_WIDTHS_DXA[2]}"/>
          </w:tblGrid>
          <w:tr>${cellsXml}</w:tr>
        </w:tbl>
      `;
    }

    zip.file('word/_rels/document.xml.rels', relsXml);

    const docBeforeClose = docXml.substring(0, bodyCloseIndex);
    const docAfterClose = docXml.substring(bodyCloseIndex);
    zip.file('word/document.xml', docBeforeClose + anexosXml + docAfterClose);
  }

  /**
   * Genera el Blob del documento Word final aplicando la plantilla oficial
   */
  async function generarBlobDocx(plan, config) {
    if (!window.PizZip) {
      throw new Error('La librería PizZip no está disponible.');
    }
    if (!window.docxtemplater) {
      throw new Error('La librería docxtemplater no está disponible.');
    }
    if (!window.TEMPLATE_DOCX_BASE64) {
      throw new Error('El molde oficial Base64 (template.js) no está cargado.');
    }

    // 1. Cargar la plantilla limpia en PizZip
    const zip = new window.PizZip(window.TEMPLATE_DOCX_BASE64, { base64: true });

    // 2. Instanciar Docxtemplater con paragraphLoop y linebreaks
    const doc = new window.docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true
    });

    // 3. Preparar datos e inyectar
    const datos = prepararDatosDocxtemplater(plan, config);
    doc.render(datos);

    // 4. Negritas automáticas en Sección 9 e inyección de Anexos en el paquete OpenXML
    const zipFinal = doc.getZip();
    aplicarNegritasSeccion9(zipFinal);
    if (plan.anexos && plan.anexos.length > 0) {
      await inyectarAnexosAlDocx(zipFinal, plan.anexos);
    }

    // 5. Generar Blob final compatible con Word y docx-preview
    return zipFinal.generate({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      compression: 'DEFLATE'
    });
  }

  /**
   * Descarga el documento Word .docx generado
   */
  async function exportarPlanDocx(plan, config) {
    const blob = await generarBlobDocx(plan, config);
    const ini = (plan.estudiante?.iniciales || 'Caso').replace(/[^a-zA-Z0-9._-]/g, '_');
    const fecha = (plan.fecha_elaboracion || new Date().toISOString().split('T')[0]);
    const fileName = `PLAN_ACOMPANAMIENTO_${ini}_${fecha}.docx`;

    if (window.saveAs) {
      window.saveAs(blob, fileName);
    } else {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 500);
    }
  }

  window.DECE_DocxExporter = {
    generarBlobDocx,
    exportarPlanDocx,
    prepararDatosDocxtemplater
  };

})(window);
