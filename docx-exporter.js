/**
 * docx-exporter.js - Generador de documentos Word (.docx) en formato A4 Horizontal (Landscape)
 * Configurado con hoja membretada oficial (fondo.png) en el Header flotante a sangre (297mm x 210mm),
 * márgenes de seguridad de 2.6cm superior/inferior y 1.8cm laterales, y tablas horizontales optimizadas.
 */

(function (window) {
  'use strict';

  function base64ToUint8Array(base64Str) {
    if (!base64Str) return null;
    const clean = base64Str.includes(',') ? base64Str.split(',')[1] : base64Str;
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  function getImageDimensions(dataUrl) {
    return new Promise((resolve) => {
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

  function formatNA(val) {
    if (!val || val.trim() === '' || val.trim().toLowerCase() === 'n/a') return 'N/A';
    return val.trim();
  }

  async function exportarPlanDocx(plan, config) {
    if (!window.docx) {
      alert('Error: La librería docx.js no está cargada.');
      return;
    }

    const {
      Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
      WidthType, AlignmentType, BorderStyle, ImageRun, PageBreak,
      VerticalAlign, Header, HorizontalPositionRelativeFrom,
      VerticalPositionRelativeFrom, PageOrientation, VerticalMergeType
    } = window.docx;

    const FONT_FAMILY = 'Times New Roman';

    // Helper para convertir cualquier \n o \\n en líneas limpias sin caracteres de escape
    function limpiarLineas(texto) {
      if (texto === undefined || texto === null) return [];
      const str = String(texto);
      return str
        .replace(/\\r\\n/g, '\n')
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, '\n')
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
        .split('\n');
    }

    // Helper para detectar líneas de título en las estrategias y aplicar negrita
    function esLineaEncabezado(linea) {
      if (!linea) return false;
      const l = linea.trim();
      return (
        l.startsWith('DECE') ||
        l.startsWith('REFERENCIA EXTERNA') ||
        l.includes('Estrategias implementadas') ||
        l.includes('Resultados esperados') ||
        l.startsWith('Fiscalía:') ||
        l.startsWith('Distrito')
      );
    }

    const TABLE_BORDER_STYLE = {
      style: BorderStyle.SINGLE,
      size: 4,
      color: '000000'
    };
    const TABLE_BORDERS = {
      top: TABLE_BORDER_STYLE,
      bottom: TABLE_BORDER_STYLE,
      left: TABLE_BORDER_STYLE,
      right: TABLE_BORDER_STYLE,
      insideHorizontal: TABLE_BORDER_STYLE,
      insideVertical: TABLE_BORDER_STYLE
    };

    const SUBTLE_BORDER = {
      style: BorderStyle.SINGLE,
      size: 2,
      color: 'CCCCCC'
    };
    const DIAGNOSTICO_BORDERS = {
      top: SUBTLE_BORDER,
      bottom: SUBTLE_BORDER,
      left: SUBTLE_BORDER,
      right: SUBTLE_BORDER,
      insideHorizontal: SUBTLE_BORDER,
      insideVertical: SUBTLE_BORDER
    };

    // Márgenes internos de celda cómodos (top/bottom: 80, left/right: 120 twips)
    const cellMargin = { top: 80, bottom: 80, left: 120, right: 120 };

    // Creador seguro de filas de tabla que evita que se corten en el borde inferior
    function createTableRow(opts) {
      return new TableRow({
        cantSplit: true,
        ...opts
      });
    }

    function createSectionHeader(title) {
      return new Paragraph({
        spacing: { before: 140, after: 80 },
        children: [
          new TextRun({
            text: title,
            bold: true,
            underline: {},
            font: FONT_FAMILY,
            size: 22
          })
        ]
      });
    }

    function createFieldPara(boldLabel, normalVal, spacingAfter = 70) {
      return new Paragraph({
        spacing: { after: spacingAfter, line: 240 },
        children: [
          new TextRun({ text: boldLabel, bold: true, font: FONT_FAMILY, size: 22 }),
          new TextRun({ text: ' ' + (normalVal || 'N/A'), font: FONT_FAMILY, size: 22 })
        ]
      });
    }

    // ========================================================
    // HEADER: IMAGEN MEMBRETADA HORIZONTAL FLOTANTE (297mm x 210mm)
    // ========================================================
    let docHeaders = undefined;
    const fondoDataUrl = window.OFFLINE_ASSETS?.fondoMembrete;
    if (fondoDataUrl) {
      try {
        const fondoBytes = base64ToUint8Array(fondoDataUrl);
        if (fondoBytes) {
          docHeaders = {
            default: new Header({
              children: [
                new Paragraph({
                  children: [
                    new ImageRun({
                      data: fondoBytes,
                      transformation: {
                        width: 1123, // 297mm a 96dpi (A4 Horizontal)
                        height: 794  // 210mm a 96dpi (A4 Horizontal)
                      },
                      floating: {
                        horizontalPosition: {
                          relative: HorizontalPositionRelativeFrom.PAGE,
                          offset: 0
                        },
                        verticalPosition: {
                          relative: VerticalPositionRelativeFrom.PAGE,
                          offset: 0
                        },
                        behindDocument: true,
                        allowOverlap: true
                      }
                    })
                  ]
                })
              ]
            })
          };
        }
      } catch (err) {
        console.warn('Error al adjuntar imagen en el encabezado de Word:', err);
      }
    }

    const docChildren = [];

    // ==========================================
    // TÍTULO DEL DOCUMENTO
    // ==========================================
    docChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 40, after: 140 },
        children: [
          new TextRun({
            text: 'PLAN DE ACOMPAÑAMIENTO Y RESTITUCIÓN',
            bold: true,
            font: FONT_FAMILY,
            size: 25
          })
        ]
      })
    );

    // ==========================================
    // SECCIÓN 1: DIAGNÓSTICO (TABLA LIMPIA 2 COLUMNAS 70% / 30%)
    // ==========================================
    docChildren.push(createSectionHeader('1.- DIAGNÓSTICO'));

    const rowsDiag = [
      createTableRow({
        children: [
          new TableCell({
            width: { size: 70, type: WidthType.PERCENTAGE },
            margins: cellMargin,
            children: [
              new Paragraph({
                spacing: { line: 230 },
                children: [
                  new TextRun({ text: 'Institución educativa: ', bold: true, font: FONT_FAMILY, size: 20 }),
                  new TextRun({ text: config.nombre_ie || 'Escuela de Educación Básica Fiscal “Lucía Albán de Romero”', font: FONT_FAMILY, size: 20 })
                ]
              })
            ]
          }),
          new TableCell({
            width: { size: 30, type: WidthType.PERCENTAGE },
            margins: cellMargin,
            children: [
              new Paragraph({
                spacing: { line: 230 },
                children: [
                  new TextRun({ text: 'Código AMIE: ', bold: true, font: FONT_FAMILY, size: 20 }),
                  new TextRun({ text: config.amie || '17h00448', font: FONT_FAMILY, size: 20 })
                ]
              })
            ]
          })
        ]
      }),
      createTableRow({
        children: [
          new TableCell({
            width: { size: 70, type: WidthType.PERCENTAGE },
            margins: cellMargin,
            children: [
              new Paragraph({
                spacing: { line: 230 },
                children: [
                  new TextRun({ text: 'Tipo de sostenimiento de la I.E: ', bold: true, font: FONT_FAMILY, size: 20 }),
                  new TextRun({ text: config.sostenimiento || 'Fiscal', font: FONT_FAMILY, size: 20 })
                ]
              })
            ]
          }),
          new TableCell({
            width: { size: 30, type: WidthType.PERCENTAGE },
            margins: cellMargin,
            children: [
              new Paragraph({
                spacing: { line: 230 },
                children: [
                  new TextRun({ text: 'Fecha de Elaboración: ', bold: true, font: FONT_FAMILY, size: 20 }),
                  new TextRun({ text: plan.fecha_elaboracion_texto || '03 de septiembre de 2026', font: FONT_FAMILY, size: 20 })
                ]
              })
            ]
          })
        ]
      }),
      createTableRow({
        children: [
          new TableCell({
            width: { size: 70, type: WidthType.PERCENTAGE },
            margins: cellMargin,
            children: [
              new Paragraph({
                spacing: { line: 230 },
                children: [
                  new TextRun({ text: 'Dirección Institucional: ', bold: true, font: FONT_FAMILY, size: 20 }),
                  new TextRun({ text: config.direccion || 'La Ecuatoriana, Joaquín Enríquez S46a e Ignacio Lecumberry', font: FONT_FAMILY, size: 20 })
                ]
              })
            ]
          }),
          new TableCell({
            width: { size: 30, type: WidthType.PERCENTAGE },
            margins: cellMargin,
            children: [
              new Paragraph({
                spacing: { line: 230 },
                children: [
                  new TextRun({ text: 'Teléfono institucional: ', bold: true, font: FONT_FAMILY, size: 20 }),
                  new TextRun({ text: config.telefono_ie || '02-2694311', font: FONT_FAMILY, size: 20 })
                ]
              })
            ]
          })
        ]
      }),
      createTableRow({
        children: [
          new TableCell({
            width: { size: 70, type: WidthType.PERCENTAGE },
            margins: cellMargin,
            children: [
              new Paragraph({
                spacing: { line: 230 },
                children: [
                  new TextRun({ text: 'Provincia, cantón, parroquia: ', bold: true, font: FONT_FAMILY, size: 20 }),
                  new TextRun({ text: config.provincia_canton_parroquia || 'Pichincha, Quito, La Ecuatoriana', font: FONT_FAMILY, size: 20 })
                ]
              })
            ]
          }),
          new TableCell({
            width: { size: 30, type: WidthType.PERCENTAGE },
            margins: cellMargin,
            children: [
              new Paragraph({
                spacing: { line: 230 },
                children: [
                  new TextRun({ text: 'Teléfono autoridad: ', bold: true, font: FONT_FAMILY, size: 20 }),
                  new TextRun({ text: config.telefono_autoridad || '099 261 4044', font: FONT_FAMILY, size: 20 })
                ]
              })
            ]
          })
        ]
      }),
      createTableRow({
        children: [
          new TableCell({
            width: { size: 70, type: WidthType.PERCENTAGE },
            margins: cellMargin,
            children: [
              new Paragraph({
                spacing: { line: 230 },
                children: [
                  new TextRun({ text: 'Nombre de la autoridad: ', bold: true, font: FONT_FAMILY, size: 20 }),
                  new TextRun({ text: config.autoridad || 'Msc. Lorena Karina Armas Castillo', font: FONT_FAMILY, size: 20 })
                ]
              })
            ]
          }),
          new TableCell({
            width: { size: 30, type: WidthType.PERCENTAGE },
            margins: cellMargin,
            children: [
              new Paragraph({
                spacing: { line: 230 },
                children: [
                  new TextRun({ text: 'Correo institucional: ', bold: true, font: FONT_FAMILY, size: 20 }),
                  new TextRun({ text: config.email_ie || '17H00448@gmail.com', font: FONT_FAMILY, size: 20 })
                ]
              })
            ]
          })
        ]
      })
    ];

    docChildren.push(new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: DIAGNOSTICO_BORDERS,
      rows: rowsDiag
    }));

    // ==========================================
    // SECCIÓN 2: RELATO DEL CASO (PÁRRAFOS SIN \n LITERALES)
    // ==========================================
    docChildren.push(createSectionHeader('2.- DESCRIBIR BREVEMENTE EL CASO, MENCIONAR INFORMACIÓN RELEVANTE'));
    
    const relatoLineas = limpiarLineas(plan.relato_final).filter(l => l.trim() !== '');
    if (relatoLineas.length === 0) {
      docChildren.push(new Paragraph({
        spacing: { after: 100 },
        children: [new TextRun({ text: 'No se ha redactado el relato del caso.', font: FONT_FAMILY, size: 22 })]
      }));
    } else {
      relatoLineas.forEach(linea => {
        docChildren.push(new Paragraph({
          spacing: { after: 80, line: 240 },
          alignment: AlignmentType.JUSTIFIED,
          children: [
            new TextRun({ text: linea.trim(), font: FONT_FAMILY, size: 22 })
          ]
        }));
      });
    }

    // ==========================================
    // SECCIÓN 3: FACTORES DE RIESGO (TABLA 3 COLUMNAS)
    // ==========================================
    docChildren.push(createSectionHeader('3.-FACTORES DE RIESGO:'));

    const indItems = (plan.factores_riesgo?.individual || []).concat(plan.factores_riesgo?.individual_extra ? [plan.factores_riesgo.individual_extra] : []);
    const famItems = (plan.factores_riesgo?.familiar || []).concat(plan.factores_riesgo?.familiar_extra ? [plan.factores_riesgo.familiar_extra] : []);
    const escItems = (plan.factores_riesgo?.escolar || []).concat(plan.factores_riesgo?.escolar_extra ? [plan.factores_riesgo.escolar_extra] : []);

    function formatListToParas(items) {
      if (!items || items.length === 0) {
        return [new Paragraph({ children: [new TextRun({ text: 'Ninguno registrado', font: FONT_FAMILY, size: 20 })] })];
      }
      return items.map(it => new Paragraph({
        spacing: { after: 30, line: 210 },
        children: [
          new TextRun({ text: '• ' + it, font: FONT_FAMILY, size: 20 })
        ]
      }));
    }

    docChildren.push(new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: TABLE_BORDERS,
      rows: [
        createTableRow({
          tableHeader: true,
          children: [
            new TableCell({
              width: { size: 33, type: WidthType.PERCENTAGE },
              shading: { fill: 'EFEFEF' },
              margins: cellMargin,
              children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'INDIVIDUAL', bold: true, font: FONT_FAMILY, size: 20 })] })]
            }),
            new TableCell({
              width: { size: 34, type: WidthType.PERCENTAGE },
              shading: { fill: 'EFEFEF' },
              margins: cellMargin,
              children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'FAMILIAR', bold: true, font: FONT_FAMILY, size: 20 })] })]
            }),
            new TableCell({
              width: { size: 33, type: WidthType.PERCENTAGE },
              shading: { fill: 'EFEFEF' },
              margins: cellMargin,
              children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'ESCOLAR', bold: true, font: FONT_FAMILY, size: 20 })] })]
            })
          ]
        }),
        createTableRow({
          children: [
            new TableCell({ margins: cellMargin, children: formatListToParas(indItems) }),
            new TableCell({ margins: cellMargin, children: formatListToParas(famItems) }),
            new TableCell({ margins: cellMargin, children: formatListToParas(escItems) })
          ]
        })
      ]
    }));

    // ==========================================
    // SECCIÓN 4: SITUACIÓN DE VIOLENCIA REPORTADA
    // ==========================================
    docChildren.push(new Paragraph({ spacing: { before: 120 } }));
    docChildren.push(createSectionHeader('4.- PRESUNTA SITUACIÓN DE VIOLENCIA REPORTADA'));

    const tipoSel = plan.situacion_violencia?.tipo || '';
    const modSel = plan.situacion_violencia?.modalidad || '';
    const modOtro = plan.situacion_violencia?.modalidad_otro || '';

    function checkMark(cond) {
      return cond ? '[ X ]' : '[   ]';
    }

    docChildren.push(new Paragraph({
      spacing: { after: 25, line: 240 },
      children: [
        new TextRun({ text: 'Tipo de violencia: ', bold: true, font: FONT_FAMILY, size: 22 }),
        new TextRun({ text: 'Física ', font: FONT_FAMILY, size: 22 }),
        new TextRun({ text: checkMark(tipoSel === 'Física'), bold: tipoSel === 'Física', font: FONT_FAMILY, size: 22 }),
        new TextRun({ text: '    Psicológica ', font: FONT_FAMILY, size: 22 }),
        new TextRun({ text: checkMark(tipoSel === 'Psicológica'), bold: tipoSel === 'Psicológica', font: FONT_FAMILY, size: 22 }),
        new TextRun({ text: '    Sexual ', font: FONT_FAMILY, size: 22 }),
        new TextRun({ text: checkMark(tipoSel === 'Sexual'), bold: tipoSel === 'Sexual', font: FONT_FAMILY, size: 22 }),
        new TextRun({ text: '    Negligencia ', font: FONT_FAMILY, size: 22 }),
        new TextRun({ text: checkMark(tipoSel === 'Negligencia'), bold: tipoSel === 'Negligencia', font: FONT_FAMILY, size: 22 }),
        new TextRun({ text: '    Virtual ', font: FONT_FAMILY, size: 22 }),
        new TextRun({ text: checkMark(tipoSel === 'Virtual'), bold: tipoSel === 'Virtual', font: FONT_FAMILY, size: 22 })
      ]
    }));

    docChildren.push(new Paragraph({
      spacing: { after: 60 },
      children: [new TextRun({ text: '(Marcar una X)', italics: true, font: FONT_FAMILY, size: 18 })]
    }));

    docChildren.push(new Paragraph({
      spacing: { after: 25, line: 240 },
      children: [
        new TextRun({ text: 'Modalidad de violencia: ', bold: true, font: FONT_FAMILY, size: 22 }),
        new TextRun({ text: 'Institucional ', font: FONT_FAMILY, size: 22 }),
        new TextRun({ text: checkMark(modSel === 'Institucional'), bold: modSel === 'Institucional', font: FONT_FAMILY, size: 22 }),
        new TextRun({ text: '    Intrafamiliar ', font: FONT_FAMILY, size: 22 }),
        new TextRun({ text: checkMark(modSel === 'Intrafamiliar'), bold: modSel === 'Intrafamiliar', font: FONT_FAMILY, size: 22 }),
        new TextRun({ text: '    Entre pares ', font: FONT_FAMILY, size: 22 }),
        new TextRun({ text: checkMark(modSel === 'Entre pares'), bold: modSel === 'Entre pares', font: FONT_FAMILY, size: 22 }),
        new TextRun({ text: '    Otros: ', font: FONT_FAMILY, size: 22 }),
        new TextRun({ text: checkMark(modSel === 'Otros'), bold: modSel === 'Otros', font: FONT_FAMILY, size: 22 }),
        new TextRun({ text: modSel === 'Otros' && modOtro ? '  ' + modOtro : '  _______________________', font: FONT_FAMILY, size: 22 })
      ]
    }));

    docChildren.push(new Paragraph({
      spacing: { after: 80 },
      children: [new TextRun({ text: '(Marcar una X)', italics: true, font: FONT_FAMILY, size: 18 })]
    }));

    docChildren.push(new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: TABLE_BORDERS,
      rows: [
        createTableRow({
          children: [
            new TableCell({
              width: { size: 70, type: WidthType.PERCENTAGE },
              margins: cellMargin,
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: 'Relación de la víctima con la presunta persona agresora. (Por ejemplo: docente, autoridad de la IE, estudiante, personal de limpieza, familiar, pareja, etc.).',
                      font: FONT_FAMILY,
                      size: 20
                    })
                  ]
                })
              ]
            }),
            new TableCell({
              width: { size: 30, type: WidthType.PERCENTAGE },
              margins: cellMargin,
              verticalAlign: VerticalAlign.CENTER,
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text: plan.situacion_violencia?.relacion_agresor || plan.implicado?.cargo_relacion || 'Abuelo materno',
                      bold: true,
                      font: FONT_FAMILY,
                      size: 20
                    })
                  ]
                })
              ]
            })
          ]
        })
      ]
    }));

    // ==========================================
    // SECCIÓN 5: DATOS DE LA VÍCTIMA (EDAD CON "AÑOS")
    // ==========================================
    docChildren.push(new Paragraph({ spacing: { before: 100 } }));
    docChildren.push(createSectionHeader('5.- N° DE PRESUNTAS VÍCTIMAS: 1'));
    
    docChildren.push(createFieldPara('DATOS DE LA VÍCTIMA:', plan.estudiante?.iniciales || 'C.Ch.S.A.'));
    
    const edadExacta = (plan.estudiante?.edad || '5').replace(/[^0-9]/g, '') + ' años';
    docChildren.push(new Paragraph({
      spacing: { after: 60, line: 240 },
      children: [
        new TextRun({ text: 'EDAD: ', bold: true, font: FONT_FAMILY, size: 22 }),
        new TextRun({ text: edadExacta, font: FONT_FAMILY, size: 22 }),
        new TextRun({ text: '                                                                                                            SEXO: ', bold: true, font: FONT_FAMILY, size: 22 }),
        new TextRun({ text: plan.estudiante?.sexo || 'Mujer', font: FONT_FAMILY, size: 22 })
      ]
    }));

    const nivelTxt = `${plan.estudiante?.grado_curso || 'Preparatoria'}, Paralelo “${plan.estudiante?.paralelo || 'B'}” de la Jornada ${plan.estudiante?.jornada || 'Matutina'}`;
    docChildren.push(createFieldPara('NIVEL DE INSTRUCCIÓN DE LA VÍCTIMA:', nivelTxt, 120));

    // ==========================================
    // SECCIÓN 6: DATOS DE LA PERSONA IMPLICADA
    // ==========================================
    docChildren.push(createSectionHeader('6.- DATOS DE LA PRESUNTA PERSONA IMPLICADA'));
    docChildren.push(createFieldPara('NOMBRE Y APELLIDOS:', plan.implicado?.nombre || 'José Antonio Chachalo Sandoval'));
    
    const edadImp = (plan.implicado?.edad || '64').toString().replace(/[^0-9]/g, '');
    docChildren.push(new Paragraph({
      spacing: { after: 60, line: 240 },
      children: [
        new TextRun({ text: 'EDAD: ', bold: true, font: FONT_FAMILY, size: 22 }),
        new TextRun({ text: edadImp ? edadImp + ' años' : 'N/A', font: FONT_FAMILY, size: 22 }),
        new TextRun({ text: '                                                                                         SEXO: ', bold: true, font: FONT_FAMILY, size: 22 }),
        new TextRun({ text: plan.implicado?.sexo || 'Hombre', font: FONT_FAMILY, size: 22 })
      ]
    }));

    docChildren.push(createFieldPara('CARGO, FUNCIÓN O ACTIVIDAD DE LA PRESUNTA PERSONA IMPLICADA:', plan.implicado?.cargo_relacion || 'Abuelo materno', 140));

    // ==========================================
    // SECCIÓN 7: ACOMPAÑAMIENTO LEGAL (ANCHOS HORIZONTALES Y N/A)
    // Instancias: 22%, Fecha: 13%, N° Denuncia: 17%, Medidas: 26%, Estado: 14%, Total: 8%
    // ==========================================
    docChildren.push(createSectionHeader('7.- ACOMPAÑAMIENTO LEGAL'));

    const rowsLegal = [
      createTableRow({
        tableHeader: true,
        children: [
          new TableCell({
            width: { size: 22, type: WidthType.PERCENTAGE },
            shading: { fill: 'EFEFEF' },
            margins: cellMargin,
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'INSTANCIAS ADMINISTRATIVAS Y JUDICIALES', bold: true, font: FONT_FAMILY, size: 20 })] })]
          }),
          new TableCell({
            width: { size: 13, type: WidthType.PERCENTAGE },
            shading: { fill: 'EFEFEF' },
            margins: cellMargin,
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'FECHA DE DENUNCIA', bold: true, font: FONT_FAMILY, size: 20 })] })]
          }),
          new TableCell({
            width: { size: 17, type: WidthType.PERCENTAGE },
            shading: { fill: 'EFEFEF' },
            margins: cellMargin,
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'N° DE DENUNCIA', bold: true, font: FONT_FAMILY, size: 20 })] })]
          }),
          new TableCell({
            width: { size: 26, type: WidthType.PERCENTAGE },
            shading: { fill: 'EFEFEF' },
            margins: cellMargin,
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'MEDIDAS ADOPTADAS', bold: true, font: FONT_FAMILY, size: 20 })] })]
          }),
          new TableCell({
            width: { size: 14, type: WidthType.PERCENTAGE },
            shading: { fill: 'EFEFEF' },
            margins: cellMargin,
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'ESTADO ACTUAL', bold: true, font: FONT_FAMILY, size: 20 })] })]
          }),
          new TableCell({
            width: { size: 8, type: WidthType.PERCENTAGE },
            shading: { fill: 'EFEFEF' },
            margins: cellMargin,
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'TOTAL', bold: true, font: FONT_FAMILY, size: 20 })] })]
          })
        ]
      })
    ];

    (plan.acompanamiento_legal || []).forEach(item => {
      const isNA = item.es_na === true || formatNA(item.fecha) === 'N/A' && formatNA(item.num_denuncia) === 'N/A';
      rowsLegal.push(
        createTableRow({
          children: [
            new TableCell({ width: { size: 22, type: WidthType.PERCENTAGE }, margins: cellMargin, children: [new Paragraph({ children: [new TextRun({ text: item.instancia || '', bold: true, font: FONT_FAMILY, size: 20 })] })] }),
            new TableCell({ width: { size: 13, type: WidthType.PERCENTAGE }, margins: cellMargin, children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: isNA ? 'N/A' : formatNA(item.fecha), font: FONT_FAMILY, size: 20 })] })] }),
            new TableCell({ width: { size: 17, type: WidthType.PERCENTAGE }, margins: cellMargin, children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: isNA ? 'N/A' : formatNA(item.num_denuncia), font: FONT_FAMILY, size: 20 })] })] }),
            new TableCell({ width: { size: 26, type: WidthType.PERCENTAGE }, margins: cellMargin, children: [new Paragraph({ children: [new TextRun({ text: isNA ? 'N/A' : formatNA(item.medidas), font: FONT_FAMILY, size: 20 })] })] }),
            new TableCell({ width: { size: 14, type: WidthType.PERCENTAGE }, margins: cellMargin, children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: isNA ? 'N/A' : formatNA(item.estado), font: FONT_FAMILY, size: 20 })] })] }),
            new TableCell({ width: { size: 8, type: WidthType.PERCENTAGE }, margins: cellMargin, children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: isNA ? '0' : (item.total !== undefined ? item.total : '1') + '', bold: true, font: FONT_FAMILY, size: 20 })] })] })
          ]
        })
      );
    });

    docChildren.push(new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: TABLE_BORDERS,
      rows: rowsLegal
    }));

    // ==========================================
    // SECCIÓN 8: OBJETIVOS Y ALCANCE
    // ==========================================
    docChildren.push(new Paragraph({ spacing: { before: 120 } }));
    docChildren.push(createSectionHeader('8.- OBJETIVOS Y ALCANCE.'));

    docChildren.push(new Paragraph({
      spacing: { after: 40 },
      children: [new TextRun({ text: 'OBJETIVO GENERAL:', bold: true, font: FONT_FAMILY, size: 22 })]
    }));
    docChildren.push(new Paragraph({
      spacing: { after: 80, line: 240 },
      alignment: AlignmentType.JUSTIFIED,
      children: [new TextRun({ text: plan.objetivo_general || '', font: FONT_FAMILY, size: 22 })]
    }));

    docChildren.push(new Paragraph({
      spacing: { after: 40 },
      children: [new TextRun({ text: 'OBJETIVOS ESPECÍFICOS:', bold: true, font: FONT_FAMILY, size: 22 })]
    }));
    (plan.objetivos_especificos || []).forEach(obj => {
      docChildren.push(new Paragraph({
        spacing: { after: 40, line: 220 },
        children: [new TextRun({ text: '• ' + obj, font: FONT_FAMILY, size: 22 })]
      }));
    });

    docChildren.push(new Paragraph({
      spacing: { before: 60, after: 40 },
      children: [new TextRun({ text: 'ALCANCE:', bold: true, font: FONT_FAMILY, size: 22 })]
    }));
    docChildren.push(new Paragraph({
      spacing: { after: 140, line: 240 },
      alignment: AlignmentType.JUSTIFIED,
      children: [new TextRun({ text: plan.alcance || '', font: FONT_FAMILY, size: 22 })]
    }));

    // ==========================================
    // SECCIÓN 9: MATRIZ DE ACCIONES DE ACOMPAÑAMIENTO
    // Anchos: Proceso (18%), Quienes/Estrategias (44%), N° personas (10%), Fecha inicio (12%), Fecha fin (16%)
    // RowSpan 2 en Acompañamiento Psicológico a Víctimas (DECE + Referencia Externa)
    // ==========================================
    docChildren.push(createSectionHeader('9.- PLAN DE ACOMPAÑAMIENTO Y RESTITUCIÓN'));
    docChildren.push(new Paragraph({
      spacing: { after: 60 },
      children: [new TextRun({ text: 'ACCIONES DE ACOMPAÑAMIENTO Y RESTITUCIÓN:', bold: true, font: FONT_FAMILY, size: 22 })]
    }));

    const rowsAcciones = [
      createTableRow({
        tableHeader: true,
        children: [
          new TableCell({
            width: { size: 18, type: WidthType.PERCENTAGE },
            shading: { fill: 'EFEFEF' },
            margins: cellMargin,
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'Proceso implementado', bold: true, font: FONT_FAMILY, size: 20 })] })]
          }),
          new TableCell({
            width: { size: 44, type: WidthType.PERCENTAGE },
            shading: { fill: 'EFEFEF' },
            margins: cellMargin,
            children: [
              new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: '¿Quiénes ejecutarán? y Estrategias', bold: true, font: FONT_FAMILY, size: 20 })] }),
              new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: '(mencione la institución)', font: FONT_FAMILY, size: 18 })] })
            ]
          }),
          new TableCell({
            width: { size: 10, type: WidthType.PERCENTAGE },
            shading: { fill: 'EFEFEF' },
            margins: cellMargin,
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'N° de personas', bold: true, font: FONT_FAMILY, size: 20 })] })]
          }),
          new TableCell({
            width: { size: 12, type: WidthType.PERCENTAGE },
            shading: { fill: 'EFEFEF' },
            margins: cellMargin,
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'Fecha de inicio', bold: true, font: FONT_FAMILY, size: 20 })] })]
          }),
          new TableCell({
            width: { size: 16, type: WidthType.PERCENTAGE },
            shading: { fill: 'EFEFEF' },
            margins: cellMargin,
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'Fecha de finalización', bold: true, font: FONT_FAMILY, size: 20 })] })]
          })
        ]
      })
    ];

    // Iterar acciones con rowSpan en Acompañamiento Psicológico a Víctimas y limpieza estricta de saltos de línea
    const accionesList = plan.matriz_acciones || [];
    for (let i = 0; i < accionesList.length; i++) {
      const acc = accionesList[i];
      const isPsicologicoVictimaDECE = (acc.proceso || '').toLowerCase().includes('psicológico a la o a las víctimas') && !((acc.proceso || '').includes('REFERENCIA'));
      const nextAcc = accionesList[i + 1];
      const nextIsReferencia = nextAcc && ((nextAcc.proceso || '').includes('REFERENCIA') || (nextAcc.quienes || '').includes('REFERENCIA'));

      function formatQuienesParas(txt) {
        const lineas = limpiarLineas(txt);
        if (lineas.length === 0) {
          return [new Paragraph({ children: [new TextRun({ text: '', font: FONT_FAMILY, size: 20 })] })];
        }
        return lineas.map(l => {
          const isBold = esLineaEncabezado(l);
          return new Paragraph({
            spacing: { before: isBold ? 30 : 0, after: 15, line: 220 },
            children: [new TextRun({ text: l, bold: isBold, font: FONT_FAMILY, size: 20 })]
          });
        });
      }

      const inicioParas = limpiarLineas(acc.fecha_inicio).map(l => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 10, line: 220 }, children: [new TextRun({ text: l, font: FONT_FAMILY, size: 20 })] }));
      const finParas = limpiarLineas(acc.fecha_fin).map(l => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 10, line: 220 }, children: [new TextRun({ text: l, font: FONT_FAMILY, size: 20 })] }));

      if (isPsicologicoVictimaDECE && nextIsReferencia) {
        // Fila 1: Acompañamiento psicológico con rowSpan 2 en Columna 1
        rowsAcciones.push(
          createTableRow({
            children: [
              new TableCell({
                width: { size: 18, type: WidthType.PERCENTAGE },
                margins: cellMargin,
                rowSpan: 2,
                verticalMerge: VerticalMergeType.RESTART,
                children: [new Paragraph({ children: [new TextRun({ text: 'Acompañamiento psicológico a la o a las víctimas', bold: true, font: FONT_FAMILY, size: 20 })] })]
              }),
              new TableCell({ width: { size: 44, type: WidthType.PERCENTAGE }, margins: cellMargin, children: formatQuienesParas(acc.quienes) }),
              new TableCell({ width: { size: 10, type: WidthType.PERCENTAGE }, margins: cellMargin, children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: acc.num_personas || '1', font: FONT_FAMILY, size: 20 })] })] }),
              new TableCell({ width: { size: 12, type: WidthType.PERCENTAGE }, margins: cellMargin, children: inicioParas }),
              new TableCell({ width: { size: 16, type: WidthType.PERCENTAGE }, margins: cellMargin, children: finParas })
            ]
          })
        );

        // Fila 2: Sub-fila de Referencia Externa (Columna 1 fusionada hacia arriba con VerticalMergeType.CONTINUE)
        const nextInicioParas = limpiarLineas(nextAcc.fecha_inicio).map(l => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 10, line: 220 }, children: [new TextRun({ text: l, font: FONT_FAMILY, size: 20 })] }));
        const nextFinParas = limpiarLineas(nextAcc.fecha_fin).map(l => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 10, line: 220 }, children: [new TextRun({ text: l, font: FONT_FAMILY, size: 20 })] }));

        rowsAcciones.push(
          createTableRow({
            children: [
              new TableCell({
                width: { size: 18, type: WidthType.PERCENTAGE },
                margins: cellMargin,
                verticalMerge: VerticalMergeType.CONTINUE,
                children: []
              }),
              new TableCell({ width: { size: 44, type: WidthType.PERCENTAGE }, margins: cellMargin, children: formatQuienesParas(nextAcc.quienes) }),
              new TableCell({ width: { size: 10, type: WidthType.PERCENTAGE }, margins: cellMargin, children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: nextAcc.num_personas || '1', font: FONT_FAMILY, size: 20 })] })] }),
              new TableCell({ width: { size: 12, type: WidthType.PERCENTAGE }, margins: cellMargin, children: nextInicioParas }),
              new TableCell({ width: { size: 16, type: WidthType.PERCENTAGE }, margins: cellMargin, children: nextFinParas })
            ]
          })
        );

        i++; // Saltar la fila de referencia ya procesada como sub-fila
      } else {
        // Fila normal
        rowsAcciones.push(
          createTableRow({
            children: [
              new TableCell({ width: { size: 18, type: WidthType.PERCENTAGE }, margins: cellMargin, children: [new Paragraph({ children: [new TextRun({ text: acc.proceso || '', bold: true, font: FONT_FAMILY, size: 20 })] })] }),
              new TableCell({ width: { size: 44, type: WidthType.PERCENTAGE }, margins: cellMargin, children: formatQuienesParas(acc.quienes) }),
              new TableCell({ width: { size: 10, type: WidthType.PERCENTAGE }, margins: cellMargin, children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: acc.num_personas || '1', font: FONT_FAMILY, size: 20 })] })] }),
              new TableCell({ width: { size: 12, type: WidthType.PERCENTAGE }, margins: cellMargin, children: inicioParas }),
              new TableCell({ width: { size: 16, type: WidthType.PERCENTAGE }, margins: cellMargin, children: finParas })
            ]
          })
        );
      }
    }

    docChildren.push(new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: TABLE_BORDERS,
      rows: rowsAcciones
    }));

    // ==========================================
    // BLOQUE DE FIRMAS OFICIALES (3 COLUMNAS HORIZONTALES SIN \n EN TEXTRUN)
    // ==========================================
    docChildren.push(new Paragraph({ spacing: { before: 140 } }));
    
    const firmas = plan.firmas || {};
    docChildren.push(new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: TABLE_BORDERS,
      rows: [
        createTableRow({
          children: [
            new TableCell({
              width: { size: 33, type: WidthType.PERCENTAGE },
              margins: cellMargin,
              children: [
                new Paragraph({ children: [new TextRun({ text: 'Elaborado por:', bold: true, font: FONT_FAMILY, size: 20 })] }),
                new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: 'DECE Institucional', font: FONT_FAMILY, size: 20 })] }),
                new Paragraph({ children: [new TextRun({ text: 'Nombre:', bold: true, font: FONT_FAMILY, size: 20 })] }),
                new Paragraph({ spacing: { after: 180 }, children: [new TextRun({ text: firmas.dece_nombre || config.analista_dece || 'Lcda. Diana Beatriz Andrade Parra', font: FONT_FAMILY, size: 20 })] }),
                new Paragraph({ spacing: { before: 200 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: '__________________________', font: FONT_FAMILY, size: 20 })] }),
                new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'Firma', bold: true, font: FONT_FAMILY, size: 20 })] })
              ]
            }),
            new TableCell({
              width: { size: 34, type: WidthType.PERCENTAGE },
              margins: cellMargin,
              children: [
                new Paragraph({ children: [new TextRun({ text: 'Revisado por:', bold: true, font: FONT_FAMILY, size: 20 })] }),
                new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: 'Autoridad Educativa', font: FONT_FAMILY, size: 20 })] }),
                new Paragraph({ children: [new TextRun({ text: 'Nombre:', bold: true, font: FONT_FAMILY, size: 20 })] }),
                new Paragraph({ spacing: { after: 180 }, children: [new TextRun({ text: firmas.autoridad_nombre || config.autoridad || 'Msc. Lorena Karina Armas Castillo', font: FONT_FAMILY, size: 20 })] }),
                new Paragraph({ spacing: { before: 200 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: '__________________________', font: FONT_FAMILY, size: 20 })] }),
                new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'Firma', bold: true, font: FONT_FAMILY, size: 20 })] })
              ]
            }),
            new TableCell({
              width: { size: 33, type: WidthType.PERCENTAGE },
              margins: cellMargin,
              children: [
                new Paragraph({ children: [new TextRun({ text: 'Aprobado por:', bold: true, font: FONT_FAMILY, size: 20 })] }),
                new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: 'Profesional de apoyo al DECE', font: FONT_FAMILY, size: 20 })] }),
                new Paragraph({ children: [new TextRun({ text: 'Nombre:', bold: true, font: FONT_FAMILY, size: 20 })] }),
                new Paragraph({ spacing: { after: 180 }, children: [new TextRun({ text: firmas.distrito_nombre || config.apoyo_distrital || 'DECE de Apoyo al Distrito 17D07 – Quitumbe', font: FONT_FAMILY, size: 20 })] }),
                new Paragraph({ spacing: { before: 200 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: '__________________________', font: FONT_FAMILY, size: 20 })] }),
                new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'Firma', bold: true, font: FONT_FAMILY, size: 20 })] })
              ]
            })
          ]
        })
      ]
    }));

    // ==========================================
    // ANEXOS (CADA IMAGEN EN SU PROPIA PÁGINA HORIZONTAL A4)
    // ==========================================
    const anexos = plan.anexos || [];
    if (anexos.length > 0) {
      for (let i = 0; i < anexos.length; i++) {
        const anexo = anexos[i];
        if (!anexo.dataUrl) continue;

        // Salto de página antes de cada anexo
        docChildren.push(new Paragraph({
          children: [new PageBreak()]
        }));

        if (i === 0) {
          docChildren.push(new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 20, after: 30 },
            children: [
              new TextRun({
                text: 'ANEXOS: DOCUMENTOS DE RESPALDO Y DERIVACIÓN',
                bold: true,
                font: FONT_FAMILY,
                size: 22
              })
            ]
          }));
        }

        docChildren.push(new Paragraph({
          spacing: { before: 40, after: 60 },
          children: [
            new TextRun({
              text: `${i + 1}.- ${anexo.titulo || 'Documento de Respaldo'}`,
              bold: true,
              font: FONT_FAMILY,
              size: 20
            })
          ]
        }));

        try {
          const imgBytes = base64ToUint8Array(anexo.dataUrl);
          const dims = await getImageDimensions(anexo.dataUrl);

          // Ancho y alto seguros en A4 Horizontal (máximo 14cm de alto = aprox 520px a 96dpi)
          const maxW = 750; // px
          const maxH = 480; // px (~13cm)
          const ratio = dims.height / dims.width;

          let targetWidth = maxW;
          let targetHeight = Math.round(targetWidth * ratio);
          if (targetHeight > maxH) {
            targetHeight = maxH;
            targetWidth = Math.round(targetHeight / ratio);
          }

          docChildren.push(new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 80 },
            children: [
              new ImageRun({
                data: imgBytes,
                transformation: {
                  width: targetWidth,
                  height: targetHeight
                }
              })
            ]
          }));
        } catch (imgErr) {
          console.error('Error insertando imagen de anexo en Word:', imgErr);
        }
      }
    }

    // ========================================================
    // CREAR DOCUMENTO WORD (A4 LANDSCAPE EXACTO CON MÁRGENES SEGUROS)
    // Ancho: 297mm (16838 twips), Alto: 210mm (11906 twips)
    // ========================================================
    const docOptions = {
      sections: [
        {
          properties: {
            page: {
              size: {
                width: 11906,  // docx.js invierte width y height automáticamente al estar en LANDSCAPE
                height: 16838,
                orientation: PageOrientation.LANDSCAPE
              },
              margin: {
                top: 1474,     // 2.6cm seguro
                bottom: 1474,  // 2.6cm seguro
                left: 1020,    // 1.8cm seguro
                right: 1020,   // 1.8cm seguro
                header: 0,
                footer: 0
              }
            }
          },
          headers: docHeaders,
          children: docChildren
        }
      ]
    };

    const doc = new Document(docOptions);

    const blob = await Packer.toBlob(doc);
    const iniciales = (plan.estudiante?.iniciales || 'Caso').replace(/[^a-zA-Z0-9._-]/g, '_');
    const fecha = (plan.fecha_elaboracion || new Date().toISOString().split('T')[0]);
    const fileName = `PLAN_ACOMPANAMIENTO_${iniciales}_${fecha}.docx`;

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
      }, 1000);
    }
  }

  window.DECE_DocxExporter = {
    exportarPlanDocx
  };

})(window);
