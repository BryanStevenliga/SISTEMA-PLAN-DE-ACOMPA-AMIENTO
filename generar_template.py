import docx
from copy import deepcopy
import base64
import os

print("--- Iniciando creación de plantilla_limpia.docx ---")
doc = docx.Document('FORMATO PDA.docx')

# 1. CONSERVAR MÁRGENES Y ENCABEZADO ORIGINALES DE FORMATO PDA.docx
# Asegurar orientación horizontal explícita (16838 x 11906 landscape) manteniendo los márgenes originales
ORIGINAL_LEFT_MARGIN = 1560
ORIGINAL_RIGHT_MARGIN = 1417
PAGE_WIDTH = 16838
PAGE_HEIGHT = 11906
ANCHO_UTIL = PAGE_WIDTH - ORIGINAL_LEFT_MARGIN - ORIGINAL_RIGHT_MARGIN # 13861 dxa

for section in doc.sections:
    section.page_width = docx.shared.Twips(PAGE_WIDTH)
    section.page_height = docx.shared.Twips(PAGE_HEIGHT)
    section.orientation = docx.enum.section.WD_ORIENT.LANDSCAPE
    
    sectPr = section._sectPr
    pgSz = sectPr.find('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}pgSz')
    if pgSz is not None:
        pgSz.set('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}w', str(PAGE_WIDTH))
        pgSz.set('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}h', str(PAGE_HEIGHT))
        pgSz.set('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}orient', 'landscape')
    
    # Mantener pgMar original intacto (left=1560, right=1417, top=1701, header=708, etc.)

# Helper para limpiar celdas: elimina <w:numPr>, establece <w:jc w:val="left"/> y coloca etiqueta
def set_cell_clean_tag(cell, tag, align_left=True):
    p0 = cell.paragraphs[0]
    p_element = p0._element
    pPr = p_element.find('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}pPr')
    if pPr is not None:
        # Eliminar propiedades de lista nativa
        for numPr in pPr.findall('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}numPr'):
            pPr.remove(numPr)
        
        # Eliminar sangría de viñeta previa si existe
        for ind in pPr.findall('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}ind'):
            pPr.remove(ind)
            
        # Forzar alineación izquierda
        if align_left:
            for jc in pPr.findall('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}jc'):
                pPr.remove(jc)
            new_jc = docx.oxml.OxmlElement('w:jc')
            new_jc.set('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}val', 'left')
            pPr.append(new_jc)
    else:
        pPr = docx.oxml.OxmlElement('w:pPr')
        if align_left:
            new_jc = docx.oxml.OxmlElement('w:jc')
            new_jc.set('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}val', 'left')
            pPr.append(new_jc)
        p_element.insert(0, pPr)

    for child in list(p_element):
        if child != pPr:
            p_element.remove(child)
            
    tc = cell._tc
    for p in list(tc.findall('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}p'))[1:]:
        tc.remove(p)
        
    p0.text = tag

# 1. Sección 1 (Diagnóstico)
p4 = doc.paragraphs[4]
p4.runs[1].text = '{institucion}'
p4.runs[2].text = ''
p4.runs[3].text = '   '
p4.runs[4].text = 'Código AMIE: '
p4.runs[5].text = '{codigo_amie}'

p5 = doc.paragraphs[5]
p5.runs[1].text = '{sostenimiento}'

p6 = doc.paragraphs[6]
p6.runs[1].text = '{direccion}'
p6.runs[2].text = ''

p7 = doc.paragraphs[7]
p7.runs[1].text = '{ubicacion}'
p7.runs[2].text = '   '
p7.runs[3].text = ''
p7.runs[4].text = 'No. De teléfono institucional: '
p7.runs[5].text = '{telefono_ie}'

p8 = doc.paragraphs[8]
p8.runs[1].text = ' '
p8.runs[2].text = '{autoridad}'
p8.runs[3].text = '   '
p8.runs[4].text = 'No. De teléfono de la autoridad: '
p8.runs[5].text = '{telefono_autoridad}'

p9 = doc.paragraphs[9]
p9.runs[1].text = '{correo_ie}'
p9.runs[2].text = ''
p9.runs[3].text = ''

p10 = doc.paragraphs[10]
p10.runs[1].text = '{fecha_plan}'

# 2. Sección 2 (Caso)
doc.paragraphs[13].text = '{relato_caso}'
doc.paragraphs[14].text = ''
doc.paragraphs[15].text = ''
doc.paragraphs[16].text = ''

# 3. Sección 3 (Factores de riesgo)
# Dejar limpios los párrafos vacíos entre el título y la tabla (NO borrar doc.paragraphs[22] que es el título de Sección 4)
doc.paragraphs[18].text = ''
doc.paragraphs[19].text = ''
doc.paragraphs[21].text = ''

# Encontrar la tabla dentro del elemento SDT de la Sección 3
body_el = doc._body._element
sdt_el = body_el.find('.//{http://schemas.openxmlformats.org/wordprocessingml/2006/main}sdt')
tbl_sec3_el = sdt_el.find('.//{http://schemas.openxmlformats.org/wordprocessingml/2006/main}tbl')
sec3_tbl = docx.table.Table(tbl_sec3_el, doc)

# Colocar dentro de cada celda de la segunda fila sus respectivas etiquetas sin numPr y alineadas a la izquierda
set_cell_clean_tag(sec3_tbl.rows[1].cells[0], '{riesgos_individual}', align_left=True)
set_cell_clean_tag(sec3_tbl.rows[1].cells[1], '{riesgos_familiar}', align_left=True)
set_cell_clean_tag(sec3_tbl.rows[1].cells[2], '{riesgos_escolar}', align_left=True)

# 4. Sección 4 (Situación de violencia)
# Asegurar subtítulo visible y en negrita
p22 = doc.paragraphs[22]
if p22.runs:
    for r in p22.runs:
        r.bold = True

p24 = doc.paragraphs[24]
for r_idx, tag in [(2, ' {chk_fisica}'), (4, ' {chk_psicologica}'), (6, ' {chk_sexual}'), (8, ' {chk_negligencia}'), (10, ' {chk_virtual}')]:
    r = p24.runs[r_idx]
    for d in r._element.findall('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}drawing'):
        r._element.remove(d)
    r.text = tag
    r.font.size = docx.shared.Pt(14)
    r.bold = True

p26 = doc.paragraphs[26]
for r_idx, tag in [(2, ' {chk_institucional}'), (4, ' {chk_intrafamiliar}'), (6, ' {chk_pares}'), (8, ' {chk_otros}')]:
    r = p26.runs[r_idx]
    for d in r._element.findall('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}drawing'):
        r._element.remove(d)
    r.text = tag
    r.font.size = docx.shared.Pt(14)
    r.bold = True
p26.runs[9].text = '    {otros_detalle}'

t0 = doc.tables[0]
set_cell_clean_tag(t0.rows[0].cells[1], '{relacion_agresor}', align_left=True)

# 5. Sección 5 y 6 (Víctima e Implicado)
p31 = doc.paragraphs[31]
p31.add_run(' {num_victimas}')

p33 = doc.paragraphs[33]
p33.add_run('{iniciales_victima}')

p34 = doc.paragraphs[34]
p34.runs[2].text = '{edad_victima}'
p34.runs[3].text = '   '
p34.runs[4].text = ' SEXO: '
p34.runs[5].text = ''
p34.runs[6].text = '{sexo_victima}'

p35 = doc.paragraphs[35]
p35.runs[2].text = '{nivel_instruccion}'

p40 = doc.paragraphs[40]
p40.runs[1].text = ' {nombre_implicado}'

p41 = doc.paragraphs[41]
p41.runs[1].text = '  {edad_implicado}'
p41.runs[2].text = '   '
p41.runs[3].text = ' SEXO: '
p41.runs[4].text = '{sexo_implicado}'

p42 = doc.paragraphs[42]
p42.runs[1].text = ' {cargo_implicado}'

# 6. Sección 7 (Acompañamiento legal - Table 1)
t1 = doc.tables[1]
set_cell_clean_tag(t1.rows[1].cells[1], '{distrito_fecha}', align_left=False)
set_cell_clean_tag(t1.rows[1].cells[2], '{distrito_numero}', align_left=False)
set_cell_clean_tag(t1.rows[1].cells[3], '{distrito_medidas}', align_left=True)
set_cell_clean_tag(t1.rows[1].cells[4], '{distrito_estado}', align_left=False)
set_cell_clean_tag(t1.rows[1].cells[5], '{distrito_total}', align_left=False)

set_cell_clean_tag(t1.rows[2].cells[1], '{fiscalia_fecha}', align_left=False)
set_cell_clean_tag(t1.rows[2].cells[2], '{fiscalia_numero}', align_left=False)
set_cell_clean_tag(t1.rows[2].cells[3], '{fiscalia_medidas}', align_left=True)
set_cell_clean_tag(t1.rows[2].cells[4], '{fiscalia_estado}', align_left=False)
set_cell_clean_tag(t1.rows[2].cells[5], '{fiscalia_total}', align_left=False)

set_cell_clean_tag(t1.rows[3].cells[1], '{junta_fecha}', align_left=False)
set_cell_clean_tag(t1.rows[3].cells[2], '{junta_numero}', align_left=False)
set_cell_clean_tag(t1.rows[3].cells[3], '{junta_medidas}', align_left=True)
set_cell_clean_tag(t1.rows[3].cells[4], '{junta_estado}', align_left=False)
set_cell_clean_tag(t1.rows[3].cells[5], '{junta_total}', align_left=False)

row4_tr = deepcopy(t1.rows[3]._tr)
t1._tbl.append(row4_tr)
row4 = t1.rows[4]
# Limpiar cualquier sombreado residual en row4 y conservar formato de fuente de la fila anterior
ref_rPr = t1.rows[3].cells[0].paragraphs[0].runs[0]._element.find('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}rPr') if t1.rows[3].cells[0].paragraphs[0].runs else None
for c_idx in range(6):
    tcPr = row4.cells[c_idx]._tc.get_or_add_tcPr()
    for shd in tcPr.findall('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}shd'):
        tcPr.remove(shd)
set_cell_clean_tag(row4.cells[0], 'Otras instancias judiciales', align_left=True)
if ref_rPr is not None and row4.cells[0].paragraphs[0].runs:
    row4.cells[0].paragraphs[0].runs[0]._element.insert(0, deepcopy(ref_rPr))
set_cell_clean_tag(row4.cells[1], '{otras_fecha}', align_left=False)
set_cell_clean_tag(row4.cells[2], '{otras_numero}', align_left=False)
set_cell_clean_tag(row4.cells[3], '{otras_medidas}', align_left=True)
set_cell_clean_tag(row4.cells[4], '{otras_estado}', align_left=False)
set_cell_clean_tag(row4.cells[5], '{otras_total}', align_left=False)

# 7. Sección 8 (Objetivos y Alcance)
doc.paragraphs[52].text = '{objetivo_general}'
doc.paragraphs[62].text = '{alcance}'

# Limpiar <w:numPr> e <w:ind> en Objetivos Específicos y eliminar párrafos vacíos con viñetas sueltas
p55 = doc.paragraphs[55]
p55_el = p55._element
p55_pPr = p55_el.find('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}pPr')
if p55_pPr is not None:
    for tag_rm in ('numPr', 'ind', 'jc'):
        for el in p55_pPr.findall(f'{{http://schemas.openxmlformats.org/wordprocessingml/2006/main}}{tag_rm}'):
            p55_pPr.remove(el)
else:
    p55_pPr = docx.oxml.OxmlElement('w:pPr')
    p55_el.insert(0, p55_pPr)
jc_left = docx.oxml.OxmlElement('w:jc')
jc_left.set('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}val', 'left')
p55_pPr.append(jc_left)
p55.text = '{objetivos_especificos}'

for p_idx in (59, 58, 57, 56):
    p_el = doc.paragraphs[p_idx]._element
    p_el.getparent().remove(p_el)

# 8. Sección 9 (Matriz de Acciones - Table 2)
t2 = doc.tables[2]

# Limpiar encabezados de la fila azul (solo títulos en negrita y cursiva, sin paréntesis)
titulos_sec9 = [
    'Proceso implementado',
    '¿Quiénes ejecutarán?',
    'Número de personas que recibirán el acompañamiento',
    'Fecha de inicio y del acompañamiento',
    'Fecha de finalización del acompañamiento'
]
for c_idx, titulo in enumerate(titulos_sec9):
    cell = t2.rows[0].cells[c_idx]
    tc = cell._tc
    for extra_p in list(tc.findall('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}p'))[1:]:
        tc.remove(extra_p)
    p0 = cell.paragraphs[0]
    p0.text = titulo
    for r in p0.runs:
        r.bold = True
        r.italic = True

# Reducir márgenes laterales internos de celda en Sección 9 (left=70, right=70 twips)
t2_tblPr = t2._tbl.tblPr
if t2_tblPr is not None:
    for old_mar in t2_tblPr.findall('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}tblCellMar'):
        t2_tblPr.remove(old_mar)
    tblCellMar = docx.oxml.OxmlElement('w:tblCellMar')
    for side, val in [('top', '60'), ('bottom', '60'), ('left', '70'), ('right', '70')]:
        m = docx.oxml.OxmlElement(f'w:{side}')
        m.set('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}w', val)
        m.set('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}type', 'dxa')
        tblCellMar.append(m)
    t2_tblPr.append(tblCellMar)

for idx in range(1, 10):
    set_cell_clean_tag(t2.rows[idx].cells[1], f'{{ejecutores_{idx}}}', align_left=True)
    set_cell_clean_tag(t2.rows[idx].cells[2], f'{{num_personas_{idx}}}', align_left=False)
    set_cell_clean_tag(t2.rows[idx].cells[3], f'{{fecha_inicio_{idx}}}', align_left=False)
    set_cell_clean_tag(t2.rows[idx].cells[4], f'{{fecha_fin_{idx}}}', align_left=False)

# 9. Firmas (Table 3)
t3 = doc.tables[3]
t3.rows[0].cells[1].paragraphs[1].text = '{nombre_dece}'
t3.rows[1].cells[1].paragraphs[1].text = '{nombre_autoridad}'
t3.rows[2].cells[1].paragraphs[1].text = '{nombre_distrito}'

# 10. AJUSTAR ANCHO DE TODAS LAS TABLAS AL ÁREA IMPRIMIBLE (ANCHO_UTIL = 13861 dxa)
# Recorre todas las tablas (incluida la de Sección 3 dentro de SDT)
all_tbls = body_el.findall('.//{http://schemas.openxmlformats.org/wordprocessingml/2006/main}tbl')
print(f"Ajustando {len(all_tbls)} tablas al ancho util de {ANCHO_UTIL} dxa...")

for t_idx, tbl in enumerate(all_tbls):
    tblPr = tbl.find('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}tblPr')
    if tblPr is not None:
        # 1. Poner tblInd a 0 para eliminar sangrías negativas
        for tblInd in tblPr.findall('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}tblInd'):
            tblPr.remove(tblInd)
        new_tblInd = docx.oxml.OxmlElement('w:tblInd')
        new_tblInd.set('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}w', '0')
        new_tblInd.set('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}type', 'dxa')
        tblPr.append(new_tblInd)

    tblGrid = tbl.find('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}tblGrid')
    gridCols = tblGrid.findall('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}gridCol') if tblGrid is not None else []
    
    if gridCols:
        col_widths = [int(gc.get('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}w', 0)) for gc in gridCols]
        total_col_w = sum(col_widths)
        
        # Si la tabla supera el ancho útil, o si es una tabla principal (Sección 3, 7, 9) que debe ocupar el ancho disponible
        if total_col_w > ANCHO_UTIL or total_col_w > 13000:
            if tbl is t2._tbl and len(col_widths) == 5:
                # Sección 9: Primera columna al 18% del ancho total para evitar cortes de palabra
                col0_w = int(round(ANCHO_UTIL * 0.18))
                rem_w = ANCHO_UTIL - col0_w
                rem_orig = sum(col_widths[1:])
                new_col_widths = [col0_w] + [int(round(w * (rem_w / rem_orig))) for w in col_widths[1:]]
            else:
                scale_factor = ANCHO_UTIL / total_col_w
                new_col_widths = [int(round(w * scale_factor)) for w in col_widths]
            # Ajustar diferencia de redondeo en la última columna
            diff = ANCHO_UTIL - sum(new_col_widths)
            new_col_widths[-1] += diff
            
            # Aplicar a gridCol
            for i, gc in enumerate(gridCols):
                gc.set('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}w', str(new_col_widths[i]))
                
            # Aplicar a tblW
            if tblPr is not None:
                tblW = tblPr.find('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}tblW')
                if tblW is not None:
                    tblW.set('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}w', str(ANCHO_UTIL))
                    tblW.set('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}type', 'dxa')
                    
            # Actualizar tcW en cada fila de la tabla
            for tr in tbl.findall('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}tr'):
                cells = tr.findall('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}tc')
                if len(cells) == len(new_col_widths):
                    for c_i, tc in enumerate(cells):
                        tcPr = tc.get_or_add_tcPr()
                        tcW = tcPr.find('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}tcW')
                        if tcW is not None:
                            tcW.set('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}w', str(new_col_widths[c_i]))
                            tcW.set('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}type', 'dxa')
            print(f"  Tabla {t_idx} ajustada: {total_col_w} -> {ANCHO_UTIL} dxa. Columnas: {new_col_widths}")

doc.save('plantilla_limpia.docx')
print("plantilla_limpia.docx generada y ajustada con éxito.")

# 11. Generar template.js en Base64 con asignación global clásica sin export
with open('plantilla_limpia.docx', 'rb') as f:
    b64 = base64.b64encode(f.read()).decode('ascii')

print(f"Base64 generado, longitud: {len(b64)}")

with open('template.js', 'w', encoding='utf-8') as f:
    f.write('window.TEMPLATE_DOCX_BASE64 = "' + b64 + '";\n')

print("template.js exportado con éxito (100% compatible con file://).")
