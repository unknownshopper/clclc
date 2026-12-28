// ===== FUNCIONES DE ACCIONES PARA EVALUACIONES =====

// Función para ver una evaluación
function verEvaluacion(entidadId, tipo, modalidad = 'kpi') {
    const base = obtenerEvaluacion(entidadId, tipo, window.mesSeleccionado);
    if (!base) {
        alert('Evaluación no encontrada');
        return;
    }

    try {
        const existente = document.getElementById('modalVerEvaluacion');
        if (existente) existente.remove();
    } catch (e) {}

    const mod = modalidad ? String(modalidad).toLowerCase().trim() : 'kpi';
    const evaluacion = (mod === 'kpi')
        ? (base.modalidades && base.modalidades.kpi ? base.modalidades.kpi : base)
        : (base.modalidades && base.modalidades[mod] ? base.modalidades[mod] : (base[`_${mod}`] || null));

    // Si aún no existe un payload guardado para la modalidad solicitada (p.ej. KPI2 en transición),
    // permitir visualizar una versión derivada desde el KPI legacy para no ocultar el botón.
    // Esto no altera datos guardados; solo afecta visualización.
    const evaluacionFinal = evaluacion || {
        modalidad: mod,
        parametros: (base && base.parametros) ? base.parametros : {},
        totalObtenido: base?.totalObtenido || 0,
        totalMaximo: base?.totalMaximo || 0,
        kpi: base?.kpi || 0,
        estado: base?.estado || 'Sin evaluar',
        estadoPublicacion: base?.estadoPublicacion || 'borrador',
        mes: base?.mes || window.mesSeleccionado,
        fechaPublicacion: base?.fechaPublicacion || null,
        fechaCreacion: base?.fechaCreacion || null,
        timestamp: base?.timestamp || null,
        videoUrl: base?.videoUrl || null
    };
    
    const entidad = (tipo === 'sucursal')
        ? window.sucursales.find(s => s.id === entidadId)
        : (tipo === 'franquicia')
            ? window.franquicias.find(f => f.id === entidadId)
            : null;
    
    const nombreEntidad = entidad ? entidad.nombre : entidadId;
    
    // Crear modal para mostrar detalles de la evaluación
    const totalObtenido = evaluacionFinal.totalObtenido || 0;
    const totalMaximo = evaluacionFinal.totalMaximo || 0;

    const kpi2Utils = window.kpi2Utils || null;
    const evalParaKPI2 = (base && base.modalidades && base.modalidades.kpi2)
        ? base.modalidades.kpi2
        : evaluacionFinal;
    const kpi2Calculado = (mod === 'kpi2' && kpi2Utils && typeof kpi2Utils.calcularKPI2 === 'function')
        ? kpi2Utils.calcularKPI2(entidadId, tipo, evalParaKPI2)
        : null;
    const modelosEval = (kpi2Utils && typeof kpi2Utils.getModelosEvaluacion === 'function')
        ? kpi2Utils.getModelosEvaluacion(evalParaKPI2, entidadId, tipo)
        : null;
    const detalleKPI2 = (mod === 'kpi2' && kpi2Utils && typeof kpi2Utils.calcularDetalleKPI2 === 'function')
        ? kpi2Utils.calcularDetalleKPI2(entidadId, tipo, evalParaKPI2)
        : null;
    const totalObtenidoMostrar = detalleKPI2 ? detalleKPI2.totalObt : totalObtenido;
    const totalMaximoMostrar = detalleKPI2 ? detalleKPI2.totalMax : totalMaximo;

    // Use the stored KPI value for consistency with the table
    const kpiPorcentaje = (mod === 'kpi2' && typeof kpi2Calculado === 'number')
        ? (kpi2Calculado * 100)
        : (evaluacionFinal.kpi ? (evaluacionFinal.kpi * 100) : (totalMaximo > 0 ? (totalObtenido / totalMaximo) * 100 : 0));
    const estado = kpiPorcentaje >= 95 ? 'Excelente' : kpiPorcentaje >= 90 ? 'Bueno' : 'Necesita mejora';

    const fechaCorta = formatearFechaHoraCorta(
        evaluacionFinal.fechaCreacion || evaluacionFinal.created_at || evaluacionFinal.timestamp || null
    );
    
    console.log(`Ver evaluación: ${entidadId} (${tipo})`);
    console.log(`Total obtenido: ${totalObtenido}, Total máximo: ${totalMaximo}, KPI: ${kpiPorcentaje.toFixed(1)}%`);
    console.log(`KPI almacenado: ${evaluacionFinal.kpi}, KPI calculado: ${kpiPorcentaje}`);

    const obtenerParametrosParaMostrar = () => {
        try {
            if (mod !== 'kpi2') {
                return Object.entries(evaluacionFinal.parametros || {});
            }

            const mes = window.mesSeleccionado;
            let parametrosAplicables = Array.isArray(window.parametros) ? window.parametros.slice() : [];

            // Filtrar por vigencia (excepto soloKPI2) para que el modal KPI2 muestre
            // parámetros nuevos aunque el mes sea anterior (p.ej. menciona_promociones).
            parametrosAplicables = parametrosAplicables.filter(p => {
                if (!p) return false;
                if (p.soloKPI2 && (!p.vigenteDesde || !mes || mes >= p.vigenteDesde)) return true;
                return (typeof window.parametroVigenteEnMes === 'function')
                    ? window.parametroVigenteEnMes(p, mes)
                    : (!p.vigenteDesde || (!!mes && mes >= p.vigenteDesde));
            });

            // Filtrar por aplicación a entidad (misma regla que la Matriz y calcularKPI2)
            if (tipo === 'sucursal' || tipo === 'franquicia') {
                parametrosAplicables = parametrosAplicables.filter(p => parametroAplicaAEntidad(p, tipo, entidadId, modelosEval));
            }

            // Los parámetros excluidos (celdas negras de la Matriz) no son auditables
            // para esta entidad: no deben listarse en el detalle.
            const excluidosIds = (typeof obtenerIdsParametrosExcluidos === 'function')
                ? obtenerIdsParametrosExcluidos(entidadId, tipo)
                : [];
            if (excluidosIds.length) {
                parametrosAplicables = parametrosAplicables.filter(p =>
                    !excluidosIds.includes(String(p.id || '').toLowerCase().replace(/[-_]/g, ''))
                );
            }

            return parametrosAplicables.map(p => {
                const existe = !!(evaluacionFinal.parametros && evaluacionFinal.parametros[p.id] !== undefined);
                if (!existe) {
                    if (p.id === 'mencion_promociones' && tipo === 'sucursal') {
                        const vPromo = (entidadId !== 'walmart-carrizal') ? (Number(p.peso) || 0) : 0;
                        return [p.id, vPromo];
                    }
                    // Franquicias KPI2: si falta el parámetro, asumir que cumple (full points)
                    // para mantener el esquema "todo cumple y se descuenta".
                    if (tipo === 'franquicia') {
                        return [p.id, Number(p.peso) || 0];
                    }
                    if (p.soloKPI2) {
                        return [p.id, null];
                    }
                }
                const v = existe ? evaluacionFinal.parametros[p.id] : null;
                return [p.id, v];
            });
        } catch (e) {
            return Object.entries(evaluacionFinal.parametros || {});
        }
    };

    const parametrosParaMostrar = obtenerParametrosParaMostrar();
    const totalFilasParametros = parametrosParaMostrar.length;
    const totalParametrosContados = parametrosParaMostrar.filter(([, v]) => v !== null && v !== undefined).length;
    const catalogoVigente = (window.parametros || []).filter(p =>
        !p.bono && ((typeof window.parametroVigenteEnMes === 'function')
            ? window.parametroVigenteEnMes(p, window.mesSeleccionado)
            : (!p.vigenteDesde || (window.mesSeleccionado && window.mesSeleccionado >= p.vigenteDesde)))
    ).length;
    const noAplican = Math.max(0, catalogoVigente - totalFilasParametros);
    const noCapturados = Math.max(0, totalFilasParametros - totalParametrosContados);
    
    let detallesHtml = `
        <div class="modal" id="modalVerEvaluacion" style="display: block; z-index: 10000; overflow-y: auto;">
            <div class="modal-content" style="max-width: 800px; margin: 3vh auto; background: white; border-radius: 8px; box-shadow: 0 4px 20px rgba(0,0,0,0.3); display: flex; flex-direction: column; max-height: 94vh;">
                <div class="modal-header" style="padding: 20px; border-bottom: 1px solid #eee; display: flex; justify-content: space-between; align-items: center; flex-shrink: 0;">
                    <h2 style="margin: 0; color: #333;"><i class="fas fa-eye"></i> Detalles de Evaluación</h2>
                    <button onclick="cerrarModalVerEvaluacion()" class="btn-close" style="background: none; border: none; font-size: 24px; cursor: pointer; color: #999;">&times;</button>
                </div>
                <div class="modal-body" style="padding: 20px; overflow-y: auto; flex: 1 1 auto; min-height: 0;">
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 20px;">
                        <div>
                            <h3 style="color: #555; margin-bottom: 15px;">Información General</h3>
                            <p><strong>Entidad:</strong> ${nombreEntidad}</p>
                            <p><strong>Tipo:</strong> ${tipo ? (String(tipo).charAt(0).toUpperCase() + String(tipo).slice(1)) : ''}</p>
                            ${(mod === 'kpi2' && modelosEval && modelosEval.length) ? `<p><strong>Modelo evaluado:</strong> ${modelosEval.join(' + ')}</p>` : ''}
                            <p><strong>Mes:</strong> ${formatearMesLegible(window.mesSeleccionado)}</p>
                            <p><strong>Fecha:</strong> ${fechaCorta}</p>
                        </div>
                        <div>
                            <h3 style="color: #555; margin-bottom: 15px;">Resultados</h3>
                            <p><strong>KPI:</strong> <span style="color: ${kpiPorcentaje >= 95 ? '#28a745' : kpiPorcentaje >= 90 ? '#ffc107' : '#dc3545'}; font-weight: bold; font-size: 18px;">${kpiPorcentaje.toFixed(1)}%</span></p>
                            <p><strong>Estado:</strong> <span style="color: ${kpiPorcentaje >= 95 ? '#28a745' : kpiPorcentaje >= 90 ? '#ffc107' : '#dc3545'}; font-weight: bold;">${estado}</span></p>
                            <p><strong>Total Obtenido:</strong> ${totalObtenidoMostrar}</p>
                            <p><strong>Total Máximo:</strong> ${totalMaximoMostrar}</p>
                            <p><strong>Parámetros contados:</strong> ${totalParametrosContados}/${catalogoVigente}</p>
                            ${(detalleKPI2 && detalleKPI2.bono > 0) ? `<p style="color:#b8860b;"><strong><i class="fas fa-star"></i> Actitud de servicio (bono):</strong> +${detalleKPI2.bono} pts — ${(evalParaKPI2.bonoActitud && evalParaKPI2.bonoActitud.otorgadoPor) || 'Dirección de Operaciones'}</p>` : ''}
                        </div>
                    </div>
                    
                    <h3 style="color: #555; margin-bottom: 8px;">Parámetros Evaluados</h3>
                    <p style="margin: 0 0 12px 0; font-size: 13px; color: #6c757d;">
                        ${totalParametrosContados} de ${catalogoVigente} parámetros del catálogo cuentan en el KPI de esta entidad${noAplican > 0 ? ` · ${noAplican} no aplican (excluidos)` : ''}${noCapturados > 0 ? ` · ${noCapturados} sin capturar (omitidos del KPI)` : ''}
                    </p>
                    <div style="max-height: 400px; overflow-y: auto; border: 1px solid #ddd; border-radius: 8px;">
                        <table style="width: 100%; border-collapse: collapse;">
                            <thead>
                                <tr style="background: #f8f9fa;">
                                    <th style="padding: 12px; text-align: center; border-bottom: 1px solid #eee; position: sticky; top: 0; background: #f8f9fa; z-index: 2; box-shadow: 0 1px 0 rgba(0,0,0,0.08); width: 40px;">#</th>
                                    <th style="padding: 12px; text-align: left; border-bottom: 1px solid #eee; position: sticky; top: 0; background: #f8f9fa; z-index: 2; box-shadow: 0 1px 0 rgba(0,0,0,0.08);">Parámetro</th>
                                    <th style="padding: 12px; text-align: center; border-bottom: 1px solid #eee; position: sticky; top: 0; background: #f8f9fa; z-index: 2; box-shadow: 0 1px 0 rgba(0,0,0,0.08);">Estado</th>
                                    <th style="padding: 12px; text-align: center; border-bottom: 1px solid #eee; position: sticky; top: 0; background: #f8f9fa; z-index: 2; box-shadow: 0 1px 0 rgba(0,0,0,0.08);">Peso</th>
                                    ${mod === 'kpi2' ? '<th style="padding: 12px; text-align: left; border-bottom: 1px solid #eee; position: sticky; top: 0; background: #f8f9fa; z-index: 2; box-shadow: 0 1px 0 rgba(0,0,0,0.08);">Observación</th>' : ''}
                                </tr>
                            </thead>
                            <tbody>
                                ${parametrosParaMostrar.map(([paramId, valor], idx) => {
                                    const param = window.parametros?.find(p => p.id === paramId);
                                    const nombreParam = param ? param.nombre : paramId;
                                    const peso = (mod === 'kpi2' && kpi2Utils && typeof kpi2Utils.getPesoKPI2Param === 'function' && param)
                                        ? kpi2Utils.getPesoKPI2Param(param, entidadId, tipo, (evalParaKPI2 && evalParaKPI2.mes) || window.mesSeleccionado, modelosEval)
                                        : (param ? param.peso : valor);
                                    const noCapturado = (valor === null || valor === undefined);
                                    const cumple = !noCapturado && (Number(valor) > 0);
                                    const obs = (mod === 'kpi2' && evaluacionFinal && evaluacionFinal.observaciones && typeof evaluacionFinal.observaciones === 'object')
                                        ? (evaluacionFinal.observaciones[paramId] || '')
                                        : '';
                                    
                                    return `
                                        <tr style="border-bottom: 1px solid #f0f0f0;">
                                            <td style="padding: 10px; text-align: center; color: #6c757d; font-weight: bold;">${idx + 1}</td>
                                            <td style="padding: 10px;">${nombreParam}</td>
                                            <td style="padding: 10px; text-align: center;">
                                                ${noCapturado
                                                    ? `<span style="background: #e9ecef; color: #495057; padding: 4px 8px; border-radius: 12px; font-size: 12px; font-weight: bold;">— No capturado</span>`
                                                    : `<span style="background: ${cumple ? '#d4edda' : '#f8d7da'}; color: ${cumple ? '#155724' : '#721c24'}; padding: 4px 8px; border-radius: 12px; font-size: 12px; font-weight: bold;">${cumple ? '✓ Cumple' : '✗ No cumple'}</span>`}
                                            </td>
                                            <td style="padding: 10px; text-align: center; font-weight: bold;">${peso}</td>
                                            ${mod === 'kpi2' ? `<td style="padding: 10px; color: #2d3e50;">${(!noCapturado && !cumple && obs) ? obs : ''}</td>` : ''}
                                        </tr>
                                    `;
                                }).join('')}
                            </tbody>
                        </table>
                    </div>
                    
                    <!-- Leyenda de estados -->
                    <div style="margin-top: 15px; padding: 15px; background: linear-gradient(135deg, #f8f9fa 0%, #e9ecef 100%); border-radius: 8px; border: 1px solid #dee2e6;">
                        <h4 style="margin: 0; color: #495057; font-size: 14px; font-weight: 600;">
                            <i class="fas fa-info-circle" style="margin-right: 8px; color: #6c757d;"></i>
                            Leyenda de Estados
                        </h4>
                        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; font-size: 12px;">
                            <div style="display: flex; align-items: center; gap: 8px;">
                                <span style="font-size: 14px;">✓</span>
                                <span style="color: #28a745; font-weight: 600;">Cumple</span>
                                <span style="color: #6c757d;">- Puntaje máximo obtenido</span>
                            </div>
                            <div style="display: flex; align-items: center; gap: 8px;">
                                <span style="font-size: 14px;">✗</span>
                                <span style="color: #dc3545; font-weight: 600;">No cumple</span>
                                <span style="color: #6c757d;">- Sin puntaje obtenido</span>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="modal-footer" style="padding: 20px; border-top: 1px solid #eee; background: #f8f9fa; border-radius: 0 0 8px 8px; display: flex; justify-content: space-between; align-items: center; flex-shrink: 0;">
                    <div style="font-size: 12px; color: #6c757d;">
                        <i class="fas fa-calendar-alt" style="margin-right: 5px;"></i>
                        Evaluación del ${formatearMesLegible(window.mesSeleccionado)}
                    </div>
                    <div style="display: flex; gap: 10px;">
                        <button onclick="descargarEvaluacionPDF('${entidadId}', '${tipo}', '${mod}')"
                                style="background: linear-gradient(135deg, #2d3e50 0%, #1a252f 100%); color: white; border: none; padding: 10px 20px; border-radius: 6px; cursor: pointer; font-weight: 600;">
                            <i class="fas fa-file-pdf"></i>Descargar PDF
                        </button>
                        ${tienePermiso('editar') ? `
                        <button onclick="editarEvaluacion('${entidadId}', '${tipo}')" 
                                style="background: linear-gradient(135deg, #007bff 0%, #0056b3 100%); color: white; border: none; padding: 10px 20px; border-radius: 6px; cursor: pointer; font-weight: 600; transition: all 0.2s ease; box-shadow: 0 2px 4px rgba(0,123,255,0.3);"
                                onmouseover="this.style.transform='translateY(-1px)'; this.style.boxShadow='0 4px 8px rgba(0,123,255,0.4)'"
                                onmouseout="this.style.transform='translateY(0)'; this.style.boxShadow='0 2px 4px rgba(0,123,255,0.3)'">
                            <i class="fas fa-edit"></i>Editar
                        </button>
                        ` : ''}
                        <button onclick="cerrarModalVerEvaluacion()" 
                                style="background: linear-gradient(135deg, #6c757d 0%, #495057 100%); color: white; border: none; padding: 10px 20px; border-radius: 6px; cursor: pointer; font-weight: 600; transition: all 0.2s ease; box-shadow: 0 2px 4px rgba(108,117,125,0.3);"
                                onmouseover="this.style.transform='translateY(-1px)'; this.style.boxShadow='0 4px 8px rgba(108,117,125,0.4)'"
                                onmouseout="this.style.transform='translateY(0)'; this.style.boxShadow='0 2px 4px rgba(108,117,125,0.3)'">
                            <i class="fas fa-times"></i>Cerrar
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    console.log('Creando modal HTML...');
    document.body.insertAdjacentHTML('beforeend', detallesHtml);
    
    // Verificar que el modal se creó y forzar su visibilidad
    const modal = document.getElementById('modalVerEvaluacion');
    console.log('Modal creado:', modal);
    
    if (modal) {
        modal.style.display = 'block';
        modal.style.zIndex = '99999';
        modal.style.position = 'fixed';
        modal.style.top = '0';
        modal.style.left = '0';
        modal.style.width = '100%';
        modal.style.height = '100%';
        modal.style.backgroundColor = 'rgba(0,0,0,0.5)';
        console.log('Modal forzado a ser visible');
    } else {
        console.error('Modal no se pudo crear');
    }
}

// Descarga la evaluación como documento PDF (ventana de impresión).
// Documento COMPLETO: lista todo el catálogo vigente del mes, incluyendo los
// parámetros que no aplican a la entidad (marcados "No aplica") — nada oculto.
function descargarEvaluacionPDF(entidadId, tipo, mod) {
    const mes = window.mesSeleccionado;
    const base = (typeof obtenerEvaluacion === 'function')
        ? obtenerEvaluacion(entidadId, tipo, mes)
        : (tipo === 'sucursal'
            ? window.evaluaciones?.sucursales?.[entidadId]?.[mes]
            : window.evaluaciones?.franquicias?.[entidadId]?.[mes]);
    if (!base) { alert('No se encontró la evaluación.'); return; }

    const kpi2Utils = window.kpi2Utils || null;
    const esKpi2 = mod === 'kpi2';
    const evalParaKPI2 = (base.modalidades && base.modalidades.kpi2) ? base.modalidades.kpi2
        : (base._kpi2 ? base._kpi2 : base);
    const ev = esKpi2 ? evalParaKPI2 : base;
    const modelos = (kpi2Utils && typeof kpi2Utils.getModelosEvaluacion === 'function')
        ? kpi2Utils.getModelosEvaluacion(ev, entidadId, tipo) : [];
    const detalle = (esKpi2 && kpi2Utils && typeof kpi2Utils.calcularDetalleKPI2 === 'function')
        ? kpi2Utils.calcularDetalleKPI2(entidadId, tipo, ev) : null;
    const kpiPct = detalle ? (detalle.kpi * 100) : ((ev.kpi || 0) * 100);
    const entidad = (tipo === 'sucursal' ? window.sucursales : window.franquicias || [])
        .find(e => e.id === entidadId);
    const nombreEntidad = entidad ? entidad.nombre : entidadId;
    const observaciones = (ev.observaciones && typeof ev.observaciones === 'object') ? ev.observaciones : {};
    const excluidosIds = (typeof obtenerIdsParametrosExcluidos === 'function')
        ? obtenerIdsParametrosExcluidos(entidadId, tipo) : [];

    // Catálogo completo vigente en el mes + parámetros capturados fuera de catálogo.
    const mesEval = ev.mes || mes;
    const catalogo = (window.parametros || []).filter(p =>
        p && !p.bono && (typeof window.parametroVigenteEnMes === 'function'
            ? window.parametroVigenteEnMes(p, mesEval)
            : (!p.vigenteDesde || mesEval >= p.vigenteDesde)));
    const enCatalogo = new Set(catalogo.map(p => p.id));
    const extraCapturados = Object.keys(ev.parametros || {}).filter(id => !enCatalogo.has(id));

    const filasPorCategoria = {};
    catalogo.forEach(p => {
        const cid = p.categoriaId || 'otros';
        (filasPorCategoria[cid] = filasPorCategoria[cid] || []).push(p);
    });

    const estadoDe = (p) => {
        const idNorm = String(p.id).toLowerCase().replace(/[-_]/g, '');
        const aplica = !excluidosIds.includes(idNorm)
            && (typeof parametroAplicaAEntidad !== 'function' || parametroAplicaAEntidad(p, tipo, entidadId, modelos));
        if (!aplica) return { txt: 'No aplica', cls: 'na' };
        const v = ev.parametros ? ev.parametros[p.id] : undefined;
        if (v === undefined) return { txt: 'Sin capturar', cls: 'nc' };
        return (Number(v) > 0) ? { txt: 'Cumple', cls: 'ok' } : { txt: 'No cumple', cls: 'bad' };
    };

    // El peso se muestra siempre (aunque el parámetro no aplique a la entidad):
    // es el valor con que contaría si aplicara.
    const pesoDe = (p) => (esKpi2 && kpi2Utils && typeof kpi2Utils.getPesoKPI2Param === 'function'
            ? kpi2Utils.getPesoKPI2Param(p, entidadId, tipo, mesEval, modelos)
            : (Number(p.peso) || 0));

    const ahora = new Date();
    const logoUrl = `${location.origin}/logch.png`;
    const confidencial = 'Documento confidencial — Uso interno de Café La Cabaña y The Unknown Shopper.';
    const bonoInfo = (ev.bonoActitud && ev.bonoActitud.otorgado) ? ev.bonoActitud : null;

    let html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Evaluación ${nombreEntidad} — ${mesEval}</title>
        <style>
            body { font-family: Arial, sans-serif; color: #222; padding: 24px 30px 60px; font-size: 12px; }
            .encabezado { display: flex; align-items: center; gap: 16px; border-bottom: 3px solid #0077cc; padding-bottom: 12px; }
            .encabezado img { height: 60px; }
            .encabezado .tit { flex: 1; }
            .encabezado h1 { font-size: 19px; color: #2d3e50; margin: 0 0 2px; }
            .encabezado .sub { color: #0077cc; font-size: 12px; font-weight: bold; }
            .meta { display: flex; flex-wrap: wrap; gap: 6px 26px; color: #555; font-size: 11px; margin: 10px 0 14px; }
            .meta b { color: #2d3e50; }
            .resumen { background: #eef4fb; border: 1px solid #d6e2ef; border-radius: 6px; padding: 10px 14px; margin-bottom: 14px; font-size: 13px; }
            .resumen .kpi { font-size: 20px; font-weight: bold; color: ${kpiPct >= 95 ? '#1e7e34' : kpiPct >= 90 ? '#b8860b' : '#bd2130'}; }
            .bono { color: #b8860b; font-weight: bold; }
            .bloque { page-break-inside: avoid; break-inside: avoid; margin-top: 14px; }
            h2 { font-size: 12px; color: #2d3e50; background: #eef4fb; border: 1px solid #d6e2ef; padding: 5px 8px; margin: 0; page-break-after: avoid; }
            table { border-collapse: collapse; width: 100%; page-break-inside: auto; }
            thead { display: table-header-group; }
            th { background: #2d3e50; color: #fff; padding: 4px 6px; border: 1px solid #b9c4d0; font-size: 10px; text-align: left; }
            td { padding: 4px 6px; border: 1px solid #ddd; font-size: 10.5px; vertical-align: top; }
            .st { font-weight: bold; white-space: nowrap; }
            .ok { color: #1e7e34; } .bad { color: #bd2130; } .nc { color: #856404; } .na { color: #999; }
            tr.na-row td { color: #999; background: #fafafa; }
            .pie { position: fixed; bottom: 0; left: 0; right: 0; border-top: 2px solid #0077cc; background: #fff; padding: 6px 0; text-align: center; font-size: 9px; color: #666; }
            .aviso { background: #fdf3d7; border: 1px solid #e8c96a; border-radius: 6px; padding: 7px 12px; font-size: 9.5px; color: #7a5d00; text-align: center; margin-bottom: 12px; }
        </style></head><body>
        <div class="encabezado">
            <img src="${logoUrl}" alt="Café La Cabaña" onerror="this.style.display='none'">
            <div class="tit"><h1>Evaluación de Desempeño</h1><div class="sub">Documento oficial de auditoría — Sistema de Evaluaciones</div></div>
        </div>
        <div class="meta">
            <span><b>Entidad:</b> ${nombreEntidad}</span>
            <span><b>Tipo:</b> ${tipo}</span>
            <span><b>Mes evaluado:</b> ${formatearMesLegible(mesEval)}</span>
            ${modelos.length ? `<span><b>Modelo evaluado:</b> ${modelos.join(' + ')}</span>` : ''}
            <span><b>Modalidad:</b> ${esKpi2 ? 'KPI2' : 'KPI'}</span>
            <span><b>Emitido:</b> ${ahora.toLocaleString('es-MX')}</span>
        </div>
        <div class="aviso">${confidencial}</div>
        <div class="resumen">
            <span class="kpi">${kpiPct.toFixed(1)}%</span> &nbsp;·&nbsp;
            Obtenido: <b>${detalle ? detalle.totalObt : (ev.totalObtenido || 0)}</b> / Máximo: <b>${detalle ? detalle.totalMax : (ev.totalMaximo || 0)}</b>
            ${bonoInfo ? ` &nbsp;·&nbsp; <span class="bono">★ Bono Actitud de servicio: +${detalle && detalle.bono ? detalle.bono : ''} pts (${bonoInfo.otorgadoPor || 'Dirección de Operaciones'})</span>` : ''}
        </div>`;

    // Solo parámetros que aplican a la entidad (los "No aplica" no se listan).
    const catOrden = Object.keys(filasPorCategoria).sort((a, b) =>
        filasPorCategoria[b].length - filasPorCategoria[a].length);
    let num = 0;
    catOrden.forEach(cid => {
        const filasVisibles = filasPorCategoria[cid]
            .map(p => ({ p, st: estadoDe(p) }))
            .filter(f => f.st.cls !== 'na');
        if (!filasVisibles.length) return;
        const nombre = (typeof getCategoriaName === 'function') ? getCategoriaName(cid) : cid;
        html += `<div class="bloque"><h2>${nombre}</h2><table><thead><tr>
            <th style="width:24px">#</th><th>Parámetro</th><th style="width:90px">Estado</th>
            <th style="width:50px">Peso</th><th style="width:32%">Observación</th></tr></thead><tbody>`;
        filasVisibles.forEach(({ p, st }) => {
            num++;
            const obs = (st.cls === 'bad' && observaciones[p.id]) ? observaciones[p.id] : '';
            html += `<tr>
                <td>${num}</td><td><b>${p.nombre}</b><br><span style="font-size:9px;color:#888">${p.descripcion || ''}</span></td>
                <td class="st ${st.cls}">${st.txt}</td><td style="text-align:center">${pesoDe(p)}</td><td>${obs}</td></tr>`;
        });
        html += `</tbody></table></div>`;
    });

    if (extraCapturados.length) {
        html += `<div class="bloque"><h2>Parámetros capturados fuera del catálogo actual</h2><table><thead><tr><th>ID</th><th>Valor</th></tr></thead><tbody>`;
        extraCapturados.forEach(id => { html += `<tr><td>${id}</td><td>${ev.parametros[id]}</td></tr>`; });
        html += `</tbody></table></div>`;
    }

    html += `<div class="pie">${confidencial}<br>${nombreEntidad} · ${formatearMesLegible(mesEval)} · Emitido el ${ahora.toLocaleString('es-MX')}</div></body></html>`;

    const w = window.open('', '_blank');
    if (!w) { alert('El navegador bloqueó la ventana. Permite ventanas emergentes.'); return; }
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 500);
}

// Función para cerrar modal de ver evaluación
function cerrarModalVerEvaluacion() {
    const modal = document.getElementById('modalVerEvaluacion');
    if (modal) {
        modal.remove();
    }
}
