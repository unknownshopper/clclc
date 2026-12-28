// Función para renderizar evaluaciones
async function renderEvaluacionesBase({
    containerId,
    titulo,
    tipoFiltro
}) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const kpi2Utils = window.kpi2Utils || null;
    const debeMostrarKPI2 = (mes) => {
        if (kpi2Utils && typeof kpi2Utils.debeMostrarKPI2 === 'function') return kpi2Utils.debeMostrarKPI2(mes);
        return !!mes && mes >= '2026-02';
    };
    const calcularKPI2 = (entidadId, tipo, evaluacionLocal) => {
        if (kpi2Utils && typeof kpi2Utils.calcularKPI2 === 'function') return kpi2Utils.calcularKPI2(entidadId, tipo, evaluacionLocal);
        return null;
    };

    const listarPuntosAMejorarKPI2 = (entidadId, tipo, evaluacionLocal) => {
        try {
            if (!evaluacionLocal || !evaluacionLocal.parametros || !Array.isArray(window.parametros)) return [];

            const mesEval = evaluacionLocal.mes || window.mesSeleccionado || null;

            let parametrosExcluidos = [];
            if (tipo === 'sucursal' && window.parametrosExcluidosPorSucursal && window.parametrosExcluidosPorSucursal[entidadId]) {
                parametrosExcluidos = window.parametrosExcluidosPorSucursal[entidadId]
                    .map(nombre => {
                        const param = window.parametros.find(p =>
                            p.nombre.trim().toLowerCase() === String(nombre || '').trim().toLowerCase()
                        );
                        return param ? param.id.toLowerCase().replace(/[-_]/g, '') : null;
                    })
                    .filter(id => id !== null);
            } else if (tipo === 'franquicia' && window.parametrosExcluidosPorFranquicia && window.parametrosExcluidosPorFranquicia[entidadId]) {
                parametrosExcluidos = window.parametrosExcluidosPorFranquicia[entidadId]
                    .map(nombre => {
                        const param = window.parametros.find(p =>
                            p.nombre.trim().toLowerCase() === String(nombre || '').trim().toLowerCase()
                        );
                        return param ? param.id.toLowerCase().replace(/[-_]/g, '') : null;
                    })
                    .filter(id => id !== null);
            }

            let parametrosAplicables = window.parametros.filter(param =>
                !parametrosExcluidos.includes(String(param.id || '').toLowerCase().replace(/[-_]/g, ''))
            );

            if (mesEval) {
                parametrosAplicables = parametrosAplicables.filter(p =>
                    (typeof window.parametroVigenteEnMes === 'function')
                        ? window.parametroVigenteEnMes(p, mesEval)
                        : (!p.vigenteDesde || mesEval >= p.vigenteDesde)
                );
            }

            if (tipo === 'sucursal') {
                parametrosAplicables = parametrosAplicables.filter(p => p.aplicaATodas || (p.aplicaASucursales && p.aplicaASucursales.includes(entidadId)));
            } else if (tipo === 'franquicia') {
                parametrosAplicables = parametrosAplicables.filter(p => p.aplicaATodas || (p.aplicaAFranquicias && p.aplicaAFranquicias.includes(entidadId)));
            }

            const malos = [];
            parametrosAplicables.forEach(param => {
                const id = param.id;
                const pesoOriginal = Number(param.peso) || 0;
                if (pesoOriginal <= 0) return;

                const valorExiste = evaluacionLocal.parametros[id] !== undefined;
                if (!valorExiste) return;

                const valor = Number(evaluacionLocal.parametros[id] ?? 0) || 0;
                const ratio = (param && param.tipo === 'booleano')
                    ? (valor > 0 ? 1 : 0)
                    : Math.max(0, Math.min(1, valor / pesoOriginal));

                if (ratio < 1) {
                    const obs = (evaluacionLocal.observaciones && typeof evaluacionLocal.observaciones === 'object')
                        ? String(evaluacionLocal.observaciones[id] || '').trim()
                        : '';
                    malos.push({ nombre: param.nombre || id, observacion: obs });
                }
            });

            return malos;
        } catch (e) {
            return [];
        }
    };
    
    // Cargar evaluaciones desde Firebase si está disponible
    if (window.firebaseDB) {
        try {
            await window.firebaseDB.cargarEvaluaciones();
        } catch (error) {
            console.error('Error cargando evaluaciones desde Firebase:', error);
        }
    }
    
    // Obtener evaluaciones del mes y aplicar filtro por rol
    const todasLasEvaluaciones = obtenerEvaluacionesDelMes(window.mesSeleccionado);
    let evaluacionesFiltradas = filtrarDatosPorRol(todasLasEvaluaciones);

    // Forzar vista por tipo (evitar mezclar sucursales con franquicias aquí)
    if (tipoFiltro) {
        evaluacionesFiltradas = (evaluacionesFiltradas || []).filter(ev => ev && ev.tipo === tipoFiltro);
    }
    
    console.log(`Evaluaciones - Total: ${todasLasEvaluaciones.length}, Filtradas: ${evaluacionesFiltradas.length}`);
    
    const borradoresCount = evaluacionesFiltradas.filter(ev => (ev.estadoPublicacion || 'borrador') !== 'publicado').length;

    let html = `
        <div style="margin-bottom: 20px;">
            <h2 style="color: #0077cc; margin-bottom: 10px; text-align: center;">
                ${titulo} - ${formatearMesLegible(window.mesSeleccionado)}
            </h2>
            ${tienePermiso('crear') ? `
            <div style="text-align: center; margin-bottom: 20px;">
                <button onclick="abrirModalNuevaEvaluacion()" style="background: #28a745; color: white; border: none; padding: 10px 20px; border-radius: 5px; cursor: pointer; font-size: 16px;">
                    <i class="fas fa-plus"></i> Nueva Evaluación
                </button>
                ${tienePermiso('publicar') && borradoresCount > 0 ? `
                <button onclick="publicarTodasEvaluaciones('${tipoFiltro}', this)" style="background: #0077cc; color: white; border: none; padding: 10px 20px; border-radius: 5px; cursor: pointer; font-size: 16px; margin-left: 10px;">
                    <i class="fas fa-share"></i> Publicar todas (${borradoresCount})
                </button>
                ` : ''}
            </div>
            ` : ''}
            <p style="text-align: center; color: #666; margin-bottom: 20px;">
                Total de evaluaciones: ${evaluacionesFiltradas.length} (Rol: ${usuarioActual?.rol || 'N/A'})
            </p>
        </div>
    `;
    
    if (evaluacionesFiltradas.length === 0) {
        html += `
            <div style="text-align: center; padding: 40px; color: #666; background: #f8f9fa; border-radius: 8px;">
                <i class="fas fa-inbox" style="font-size: 3rem; color: #ccc; margin-bottom: 1rem;"></i>
                <h3>No hay evaluaciones para ${formatearMesLegible(window.mesSeleccionado)}</h3>
                <p>No se encontraron evaluaciones con sus permisos actuales.</p>
                ${tienePermiso('crear') ? '<button onclick="abrirModalNuevaEvaluacion()" class="btn btn-primary"><i class="fas fa-plus"></i> Nueva Evaluación</button>' : ''}
            </div>
        `;
    } else {
        if (!window.evaluacionesOrden || typeof window.evaluacionesOrden !== 'object') {
            window.evaluacionesOrden = { campo: null, dir: 'asc' };
        }

        const ordenar = (campo) => {
            const c = String(campo || '').toLowerCase().trim();
            const actual = window.evaluacionesOrden || { campo: null, dir: 'asc' };
            const mismoCampo = actual.campo === c;
            window.evaluacionesOrden = {
                campo: c,
                dir: mismoCampo ? (actual.dir === 'asc' ? 'desc' : 'asc') : 'asc'
            };
            if (containerId === 'franquicias') {
                renderEvaluacionesFranquicias();
            } else {
                renderEvaluaciones();
            }
        };
        window.ordenarEvaluacionesPor = ordenar;

        const orden = window.evaluacionesOrden || { campo: null, dir: 'asc' };
        const debeKPI2 = debeMostrarKPI2(window.mesSeleccionado);
        const soloKPI2 = (typeof window.debeUsarSoloKPI2 === 'function') ? window.debeUsarSoloKPI2(window.mesSeleccionado) : false;
        const kpiPermitido = (typeof window.debeMostrarKPI === 'function') ? window.debeMostrarKPI(window.mesSeleccionado) : true;
        const campoActivo = soloKPI2
            ? 'kpi2'
            : (orden.campo === 'kpi2')
                ? 'kpi2'
                : (orden.campo === 'kpi')
                    ? 'kpi'
                    : (debeKPI2 ? 'kpi2' : 'kpi');
        const arrow = (campo) => {
            if (!orden || orden.campo !== campo) return '';
            return orden.dir === 'asc' ? ' ▲' : ' ▼';
        };

        if (orden.campo === 'entidad') {
            evaluacionesFiltradas = evaluacionesFiltradas
                .slice()
                .sort((a, b) => {
                    const dir = (orden.dir === 'desc') ? -1 : 1;
                    const an = String(a.entidad || '').toLowerCase();
                    const bn = String(b.entidad || '').toLowerCase();
                    return an.localeCompare(bn, 'es', { sensitivity: 'base' }) * dir;
                });
        } else if ((orden.campo === 'kpi' && !soloKPI2) || (orden.campo === 'kpi2' && debeKPI2) || (soloKPI2 && debeKPI2)) {
            evaluacionesFiltradas = evaluacionesFiltradas
                .map((e) => {
                    let kpi2v = null;
                    if (debeKPI2) {
                        const evalLocal = typeof obtenerEvaluacion === 'function'
                            ? obtenerEvaluacion(e.entidadId, e.tipo, window.mesSeleccionado)
                            : null;
                        const evalParaKPI2 = (evalLocal && evalLocal.modalidades && evalLocal.modalidades.kpi2)
                            ? evalLocal.modalidades.kpi2
                            : (evalLocal && evalLocal._kpi2 ? evalLocal._kpi2 : evalLocal);
                        const k2 = calcularKPI2(e.entidadId, e.tipo, evalParaKPI2);
                        kpi2v = (typeof k2 === 'number' && !Number.isNaN(k2)) ? (k2 * 100) : null;
                    }
                    return { ...e, __kpi2v: kpi2v };
                })
                .sort((a, b) => {
                    const dir = (orden.dir === 'desc') ? -1 : 1;
                    const av = (!soloKPI2 && orden.campo === 'kpi')
                        ? (((a.kpi || 0) * 100))
                        : (typeof a.__kpi2v === 'number' ? a.__kpi2v : Number.POSITIVE_INFINITY);
                    const bv = (!soloKPI2 && orden.campo === 'kpi')
                        ? (((b.kpi || 0) * 100))
                        : (typeof b.__kpi2v === 'number' ? b.__kpi2v : Number.POSITIVE_INFINITY);
                    if (av < bv) return -1 * dir;
                    if (av > bv) return 1 * dir;
                    return 0;
                });
        }

        const opKPI = (campoActivo === 'kpi') ? '1' : '0.35';
        const opKPI2 = (campoActivo === 'kpi2') ? '1' : '0.35';

        // Vigencia y permiso del bono "Actitud de servicio"
        const paramBono = (window.parametros || []).find(p => p && p.id === 'actitud_servicio');
        const bonoVigente = !paramBono || !paramBono.vigenteDesde
            || !window.mesSeleccionado || window.mesSeleccionado >= paramBono.vigenteDesde;
        const usuarioPuedeBono = typeof puedeOtorgarBono === 'function' && puedeOtorgarBono();

        html += `
            <div style="background: white; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
                <table class="evaluaciones-table" style="width: 100%; border-collapse: collapse;">
                    <thead>
                        <tr style="background: #0077cc; color: white;">
                            <th style="padding: 12px; text-align: left; border-bottom: 1px solid #ddd;">Tipo</th>
                            <th style="padding: 12px; text-align: left; border-bottom: 1px solid #ddd; cursor:pointer; user-select:none;" onclick="ordenarEvaluacionesPor('entidad')" title="Ordenar por Entidad">Entidad${arrow('entidad')}</th>
                            ${(!soloKPI2 && kpiPermitido) ? `<th style="padding: 12px; text-align: center; border-bottom: 1px solid #ddd; cursor:pointer; user-select:none; opacity:${opKPI};" onclick="ordenarEvaluacionesPor('kpi')" title="Ordenar por KPI">KPI${arrow('kpi')}</th>` : ''}
                            ${debeMostrarKPI2(window.mesSeleccionado) ? `<th style="padding: 12px; text-align: center; border-bottom: 1px solid #ddd; cursor:pointer; user-select:none; opacity:${opKPI2};" onclick="ordenarEvaluacionesPor('kpi2')" title="Ordenar por KPI2">KPI2${arrow('kpi2')}</th>` : ''}
                            <th style="padding: 12px; text-align: center; border-bottom: 1px solid #ddd;">Estado</th>
                            ${(tienePermiso('admin'))
                                ? `<th style="padding: 12px; text-align: center; border-bottom: 1px solid #ddd;">Publicación</th>`
                                : `<th style="padding: 12px; text-align: left; border-bottom: 1px solid #ddd;">Puntos a mejorar</th>`
                            }
                            <th style="padding: 12px; text-align: center; border-bottom: 1px solid #ddd;">Fecha</th>
                            ${tienePermiso('ver') || tienePermiso('editar') || tienePermiso('eliminar') || tienePermiso('publicar') ? '<th style="padding: 12px; text-align: center; border-bottom: 1px solid #ddd;">Acciones</th>' : ''}
                        </tr>
                    </thead>
                    <tbody>
        `;
        
        evaluacionesFiltradas.forEach((evaluacion, index) => {
            const kpiPorcentaje = ((evaluacion.kpi || 0) * 100).toFixed(1);
            const soloKPI2 = (typeof window.debeUsarSoloKPI2 === 'function') ? window.debeUsarSoloKPI2(window.mesSeleccionado) : false;
            const kpiPermitido = (typeof window.debeMostrarKPI === 'function') ? window.debeMostrarKPI(window.mesSeleccionado) : true;
            const bgColor = index % 2 === 0 ? '#f8f9fa' : 'white';
            
            // Formatear tipo para mostrar
            let tipoMostrar = 'Sucursal';
            if (evaluacion.tipo === 'franquicia') tipoMostrar = 'Franquicia';
            else if (evaluacion.tipo === 'competencia') tipoMostrar = 'Competencia';

            // Para video y KPI2 usamos el registro local/actual (si existe)
            const evalLocal = typeof obtenerEvaluacion === 'function'
                ? obtenerEvaluacion(evaluacion.entidadId, evaluacion.tipo, window.mesSeleccionado)
                : null;

            // Estado de publicación
            const estadoPublicacion = (evalLocal && evalLocal.estadoPublicacion)
                ? evalLocal.estadoPublicacion
                : (evaluacion.estadoPublicacion || 'borrador');
            const esBorrador = estadoPublicacion === 'borrador';
            const esPublicado = estadoPublicacion === 'publicado';
            const adminPuedeEscribir = !!window.firebaseAdminAuthenticated;
            const linksMes = window.videoLinks?.[window.mesSeleccionado] || {};
            const hasVideo = !!((evalLocal && evalLocal.videoUrl) || linksMes[evaluacion.entidadId]);

            const mostrarOjoKPI2 = !tienePermiso('admin');

            const evalParaKPI2 = (evalLocal && evalLocal.modalidades && evalLocal.modalidades.kpi2)
                ? evalLocal.modalidades.kpi2
                : (evalLocal && evalLocal._kpi2 ? evalLocal._kpi2 : evalLocal);
            const kpi2 = debeMostrarKPI2(window.mesSeleccionado) ? calcularKPI2(evaluacion.entidadId, evaluacion.tipo, evalParaKPI2) : null;
            const kpi2Porcentaje = (typeof kpi2 === 'number') ? (kpi2 * 100).toFixed(1) : null;

            // Bono "Actitud de servicio" (vive en el documento KPI2)
            const evKpi2Bono = (evalLocal && evalLocal.modalidades && evalLocal.modalidades.kpi2)
                ? evalLocal.modalidades.kpi2
                : (evalLocal && evalLocal._kpi2 ? evalLocal._kpi2 : null);
            const bonoInfo = (evKpi2Bono && evKpi2Bono.bonoActitud && evKpi2Bono.bonoActitud.otorgado) ? evKpi2Bono.bonoActitud : null;
            const puedeBono = usuarioPuedeBono && bonoVigente && evKpi2Bono && evKpi2Bono.firebaseId;

            const puntosMalos = (!tienePermiso('admin') && debeMostrarKPI2(window.mesSeleccionado))
                ? listarPuntosAMejorarKPI2(evaluacion.entidadId, evaluacion.tipo, evalParaKPI2)
                : [];
            const escTexto = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            const puntosMalosTexto = (puntosMalos && puntosMalos.length)
                ? (puntosMalos.map(p => {
                    const nombre = escTexto(p.nombre || '');
                    const obs = escTexto(p.observacion || '');
                    return obs
                        ? `${nombre}<br><span style="color:#888; font-style: italic;">— ${obs}</span>`
                        : nombre;
                }).join('<br>'))
                : '—';

            const kpiNum = parseFloat(kpiPorcentaje);
            const kpi2Num = (kpi2Porcentaje !== null) ? parseFloat(kpi2Porcentaje) : null;

            const valorActivo = (campoActivo === 'kpi2') ? kpi2Num : kpiNum;
            const estadoActivo = (typeof valorActivo === 'number' && !Number.isNaN(valorActivo))
                ? (valorActivo >= 95 ? 'Excelente' : valorActivo >= 90 ? 'Bueno' : 'Necesita mejora')
                : '—';
            const estadoColor = (estadoActivo === 'Excelente') ? '#28a745' : (estadoActivo === 'Bueno') ? '#ffc107' : (estadoActivo === 'Necesita mejora') ? '#dc3545' : '#666';

            html += `
                <tr style="background: ${bgColor};">
                    <td style="padding: 12px; border-bottom: 1px solid #ddd;">
                        <span style="background: ${evaluacion.tipo === 'sucursal' ? '#007bff' : evaluacion.tipo === 'franquicia' ? '#6f42c1' : '#dc3545'}; color: white; padding: 4px 8px; border-radius: 12px; font-size: 12px; font-weight: bold; margin-right: 10px;">
                            ${tipoMostrar}
                        </span>
                    </td>
                    <td style="padding: 12px; border-bottom: 1px solid #ddd; font-weight: 500;">
                        ${evaluacion.entidad}
                    </td>
                    ${(!soloKPI2 && kpiPermitido) ? `
                    <td style="padding: 12px; border-bottom: 1px solid #ddd; text-align: center; font-weight: bold; color: ${estadoColor}; font-size: 16px; opacity:${opKPI};">
                        ${kpiPorcentaje}%
                    </td>
                    ` : ''}
                    ${debeMostrarKPI2(window.mesSeleccionado) ? `
                    <td style="padding: 12px; border-bottom: 1px solid #ddd; text-align: center; font-weight: bold; color: ${kpi2Porcentaje !== null ? (parseFloat(kpi2Porcentaje) >= 95 ? '#28a745' : parseFloat(kpi2Porcentaje) >= 90 ? '#ffc107' : '#dc3545') : '#2d3e50'}; font-size: 16px; opacity:${opKPI2};" title="KPI2 usa ponderación competitividad (PONDERA IA).">
                        ${kpi2Porcentaje !== null ? (kpi2Porcentaje + '%') : '—'}${bonoInfo ? ` <span title="Bono Actitud de servicio — ${bonoInfo.otorgadoPor || 'Dirección de Operaciones'}" style="color:#b8860b;">★</span>` : ''}
                    </td>
                    ` : ''}
                    <td style="padding: 12px; border-bottom: 1px solid #ddd; text-align: center;">
                        <span style="color: ${estadoColor}; font-weight: bold;">
                            ${estadoActivo}
                        </span>
                    </td>
                    ${(tienePermiso('admin')) ? `
                    <td style="padding: 12px; border-bottom: 1px solid #ddd; text-align: center;">
                        <span class="estado-publicacion ${esBorrador ? 'estado-borrador' : 'estado-publicado'}">
                            ${esBorrador ? 'Borrador' : 'Publicado'}
                        </span>
                    </td>
                    ` : `
                    <td style="padding: 12px; border-bottom: 1px solid #ddd; text-align: left; font-size: 12px; color:#2d3e50; line-height: 1.25;">
                        ${puntosMalosTexto}
                    </td>
                    `}
                    <td style="padding: 12px; border-bottom: 1px solid #ddd; text-align: center; color: #666;">
                        ${evaluacion.fecha}
                    </td>
                    ${tienePermiso('ver') || tienePermiso('editar') || tienePermiso('eliminar') || tienePermiso('publicar') ? `
                    <td style="padding: 12px; border-bottom: 1px solid #ddd; text-align: center;">
                        <div class="action-buttons" style="display: flex; gap: 5px; justify-content: center; flex-wrap: wrap;">
                            <button onclick="verEvaluacion('${evaluacion.entidadId}', '${evaluacion.tipo}', '${(soloKPI2 || !kpiPermitido) ? 'kpi2' : 'kpi'}')" 
                                    class="btn-action btn-view" 
                                    title="Ver evaluación"
                                    style="background:${(soloKPI2 || !kpiPermitido) ? '#a855f7' : '#0a84ff'};color:#fff;">
                                <i class="fas fa-eye"></i>
                            </button>
                            <button onclick="manejarVideo('${evaluacion.entidadId}', '${evaluacion.tipo}')"
                                    class="btn-action btn-video"
                                    title="${hasVideo ? 'Ver video de evaluación' : 'Agregar enlace de video'}"
                                    style="${hasVideo ? 'background:#28a745;color:#fff;' : 'background:#6c757d;color:#fff;'}">
                                <i class="fas fa-video"></i>
                            </button>
                            ${puedeBono ? `
                            <button onclick="toggleBonoActitud('${evaluacion.entidadId}', '${evaluacion.tipo}')"
                                    class="btn-action btn-bono"
                                    title="${bonoInfo ? 'Quitar bono Actitud de servicio' : 'Otorgar bono Actitud de servicio'}"
                                    style="background:${bonoInfo ? '#b8860b' : '#e0a800'};color:#fff;${bonoInfo ? 'box-shadow:0 0 0 2px #ffe8a3 inset;' : ''}">
                                <i class="fas fa-star"></i>
                            </button>
                            ` : ''}
                            ${(usuarioActual?.rol === 'admin') ? `
                            <button 
                                    onclick="${adminPuedeEscribir ? `editarEvaluacion('${evaluacion.entidadId}', '${evaluacion.tipo}', 'kpi2')` : `alert('Para editar necesitas iniciar sesión como admin con Firebase Auth (email admin).')`}" 
                                    class="btn-action btn-edit" 
                                    title="${adminPuedeEscribir ? 'Editar KPI2' : 'Requiere autenticación Firebase admin'}"
                                    style="background:#a855f7;color:#fff;${adminPuedeEscribir ? '' : 'opacity:0.45;cursor:not-allowed;'}">
                                <i class="fas fa-edit"></i>
                            </button>
                            <button 
                                    onclick="${adminPuedeEscribir ? `eliminarEvaluacion('${evaluacion.entidadId}', '${evaluacion.tipo}')` : `alert('Para eliminar necesitas iniciar sesión como admin con Firebase Auth (email admin).')`}" 
                                    class="btn-action btn-delete" 
                                    title="${adminPuedeEscribir ? 'Eliminar evaluación' : 'Requiere autenticación Firebase admin'}"
                                    style="${adminPuedeEscribir ? '' : 'opacity:0.45;cursor:not-allowed;'}">
                                <i class="fas fa-trash"></i>
                            </button>
                            ` : ''}
                            ${(usuarioActual?.rol === 'admin') ? `
                            <button
                                    onclick="${adminPuedeEscribir ? `publicarEvaluacion('${evaluacion.entidadId}', '${evaluacion.tipo}')` : `alert('Para publicar/despublicar necesitas iniciar sesión como admin con Firebase Auth (email admin).')`}" 
                                    class="btn-action ${esPublicado ? 'btn-unpublish' : 'btn-publish'}" 
                                    title="${adminPuedeEscribir ? (esPublicado ? 'Despublicar evaluación' : 'Publicar evaluación') : 'Requiere autenticación Firebase admin'}"
                                    style="${esPublicado ? 'background:#ffc107;color:#2d3e50;' : 'background:#28a745;color:#fff;'};${adminPuedeEscribir ? '' : 'opacity:0.45;cursor:not-allowed;'}">
                                <i class="fas ${esPublicado ? 'fa-undo' : 'fa-share'}"></i>
                            </button>
                            ` : ''}
                        </div>
                    </td>
                    ` : ''}
                </tr>
            `;
        });
        
        html += `
                    </tbody>
                </table>
            </div>
        `;
    }
    
    container.innerHTML = html;
    
    // Aplicar restricciones de rol después de renderizar
    // aplicarRestriccionesPorRol();
}

async function renderEvaluaciones() {
    return renderEvaluacionesBase({
        containerId: 'evaluaciones',
        titulo: 'Evaluaciones (Sucursales)',
        tipoFiltro: 'sucursal'
    });
}

async function renderEvaluacionesFranquicias() {
    return renderEvaluacionesBase({
        containerId: 'franquicias',
        titulo: 'Evaluaciones (Franquicias)',
        tipoFiltro: 'franquicia'
    });
}

// Función para mostrar evaluaciones
function mostrarEvaluaciones() {
    const container = document.getElementById('evaluaciones-container');
    if (!container) {
        console.error('Container de evaluaciones no encontrado');
        return;
    }
    
    // Obtener evaluaciones del mes y aplicar filtro por rol
    const todasLasEvaluaciones = obtenerEvaluacionesDelMes(window.mesSeleccionado);
    const evaluacionesFiltradas = filtrarDatosPorRol(todasLasEvaluaciones);
    
    console.log(`Mostrando evaluaciones filtradas por rol ${usuarioActual?.rol}: ${evaluacionesFiltradas.length} de ${todasLasEvaluaciones.length}`);
    
    if (evaluacionesFiltradas.length === 0) {
        container.innerHTML = `
            <div class="no-data">
                <i class="fas fa-inbox" style="font-size: 3rem; color: #ccc; margin-bottom: 1rem;"></i>
                <h3>No hay evaluaciones disponibles</h3>
                <p>No se encontraron evaluaciones para ${window.mesSeleccionado} con sus permisos actuales.</p>
                ${tienePermiso('crear') ? '<button onclick="abrirModalNuevaEvaluacion()" class="btn btn-primary"><i class="fas fa-plus"></i> Nueva Evaluación</button>' : ''}
            </div>
        `;
        return;
    }
    
    let html = `
        <div class="evaluaciones-header">
            <h2>Evaluaciones de ${window.mesSeleccionado}</h2>
            ${tienePermiso('crear') ? '<button onclick="abrirModalNuevaEvaluacion()" class="btn btn-primary"><i class="fas fa-plus"></i> Nueva Evaluación</button>' : ''}
        </div>
        <div class="evaluaciones-grid">
    `;
    
    // Vigencia del bono "Actitud de servicio" (del catálogo)
    const paramBono = (window.parametros || []).find(p => p && p.id === 'actitud_servicio');
    const bonoVigente = !paramBono || !paramBono.vigenteDesde
        || !window.mesSeleccionado || window.mesSeleccionado >= paramBono.vigenteDesde;
    const usuarioPuedeBono = typeof puedeOtorgarBono === 'function' && puedeOtorgarBono();

    evaluacionesFiltradas.forEach(evaluacion => {
        const porcentaje = ((evaluacion.kpi || 0) * 100).toFixed(1);
        const estadoClass = evaluacion.estado === 'Excelente' ? 'excelente' :
                           evaluacion.estado === 'Bueno' ? 'bueno' : 'mejora';

        // El bono vive en el documento de la modalidad KPI2
        const evBase = evaluacion.evaluacion || null;
        const evKpi2 = (evBase && evBase.modalidades && evBase.modalidades.kpi2)
            ? evBase.modalidades.kpi2
            : (evBase && evBase._kpi2 ? evBase._kpi2 : null);
        const bonoInfo = (evKpi2 && evKpi2.bonoActitud && evKpi2.bonoActitud.otorgado) ? evKpi2.bonoActitud : null;
        let bonoPts = 0;
        if (bonoInfo && window.kpi2Utils && typeof window.kpi2Utils.calcularDetalleKPI2 === 'function') {
            try {
                const detBono = window.kpi2Utils.calcularDetalleKPI2(evaluacion.entidadId, evaluacion.tipo, evKpi2);
                if (detBono && typeof detBono.bono === 'number') bonoPts = detBono.bono;
            } catch (e) {}
        }
        const puedeBono = usuarioPuedeBono && bonoVigente && evKpi2 && evKpi2.firebaseId;

        html += `
            <div class="evaluacion-card ${estadoClass}">
                <div class="evaluacion-header">
                    <h3>${evaluacion.entidad}</h3>
                    <span class="tipo-badge">${evaluacion.tipo}</span>
                </div>
                <div class="evaluacion-content">
                    <div class="kpi-display">
                        <span class="kpi-value">${porcentaje}%</span>
                        <span class="kpi-label">KPI</span>
                        ${bonoInfo ? `<span class="bono-badge" title="Bono Actitud de servicio — otorgado por ${bonoInfo.otorgadoPor || 'Dirección de Operaciones'}"><i class="fas fa-star"></i> +${bonoPts} bono</span>` : ''}
                    </div>
                    <div class="evaluacion-details">
                        <p><strong>Estado:</strong> ${evaluacion.estado}</p>
                        <p><strong>Fecha:</strong> ${evaluacion.fecha}</p>
                    </div>
                </div>
                ${tienePermiso('editar') || tienePermiso('eliminar') || tienePermiso('publicar') || puedeBono ? `
                <div class="evaluacion-actions">
                    ${tienePermiso('editar') ? `
                    <button class="btn btn-secondary btn-editar" onclick="editarEvaluacion('${evaluacion.entidadId}', '${evaluacion.tipo}')" title="Editar evaluación">
                                <i class="fas fa-edit"></i>
                            </button>
                            ` : ''}
                            ${tienePermiso('eliminar') ? `
                            <button class="btn btn-danger btn-eliminar" onclick="eliminarEvaluacion('${evaluacion.entidadId}', '${evaluacion.tipo}')" title="Eliminar evaluación">
                                <i class="fas fa-trash"></i>
                            </button>
                            ` : ''}
                            ${tienePermiso('publicar') ? `
                            <button class="btn ${((evaluacion.estadoPublicacion || 'borrador') === 'publicado') ? 'btn-warning' : 'btn-success'} btn-publicar" onclick="publicarEvaluacion('${evaluacion.entidadId}', '${evaluacion.tipo}')" title="${((evaluacion.estadoPublicacion || 'borrador') === 'publicado') ? 'Despublicar evaluación' : 'Publicar evaluación'}">
                                <i class="fas ${((evaluacion.estadoPublicacion || 'borrador') === 'publicado') ? 'fa-undo' : 'fa-share'}"></i>
                            </button>
                            ` : ''}
                            ${puedeBono ? `
                            <button class="btn btn-bono ${bonoInfo ? 'btn-bono-activo' : ''}" onclick="toggleBonoActitud('${evaluacion.entidadId}', '${evaluacion.tipo}')" title="${bonoInfo ? 'Quitar bono Actitud de servicio' : 'Otorgar bono Actitud de servicio'}">
                                <i class="fas fa-star"></i>
                            </button>
                            ` : ''}
                            ${(tienePermiso('editar') || tienePermiso('eliminar') || tienePermiso('publicar')) ? `
                            <button onclick="verVideo('${evaluacion.entidadId}', '${evaluacion.tipo}')"
                                    class="btn btn-video"
                                    title="Ver video de evaluación">
                                <i class="fas fa-video"></i>
                            </button>
                            ` : ''}
                        </div>
                        ` : ''}
            </div>
        `;
    });
    
    html += '</div>';
    container.innerHTML = html;
    
    // Aplicar restricciones de rol después de renderizar
    // aplicarRestriccionesPorRol();
}


// Función auxiliar para obtener una evaluación específica
function obtenerEvaluacion(entidadId, tipo, mes) {
    // Mapear tipos correctamente a las estructuras de datos
    let tipoEntidad;
    switch(tipo) {
        case 'sucursal':
            tipoEntidad = 'sucursales';
            break;
        case 'franquicia':
            tipoEntidad = 'franquicias';
            break;
        case 'competencia':
            tipoEntidad = 'competencia';
            break;
        default:
            console.error('Tipo de entidad no reconocido:', tipo);
            return null;
    }
    
    return window.evaluaciones?.[tipoEntidad]?.[entidadId]?.[mes];
}

// Función para obtener evaluaciones de un mes específico
function obtenerEvaluacionesDelMes(mes) {
    const evaluacionesDelMes = [];
    
    if (!mes || !window.evaluaciones) {
        console.log('No hay mes seleccionado o evaluaciones disponibles');
        return evaluacionesDelMes;
    }
    
    // Recopilar evaluaciones de sucursales
    if (window.evaluaciones.sucursales) {
        Object.keys(window.evaluaciones.sucursales).forEach(sucursalId => {
            const evaluacion = window.evaluaciones.sucursales[sucursalId][mes];
            if (evaluacion) {
                const sucursal = window.sucursales?.find(s => s.id === sucursalId);
                if (sucursal) {
                    // KPI2 es la fuente oficial cuando existe la modalidad; si no, cálculo legacy
                    let kpiPorcentaje = null;
                    try {
                        const evBase = evaluacion || null;
                        const evKpi2 = (evBase && evBase.modalidades && evBase.modalidades.kpi2)
                            ? evBase.modalidades.kpi2
                            : (evBase && evBase._kpi2 ? evBase._kpi2 : null);
                        if (evKpi2 && window.kpi2Utils && typeof window.kpi2Utils.calcularKPI2 === 'function') {
                            const k2 = window.kpi2Utils.calcularKPI2(sucursalId, 'sucursal', evKpi2);
                            if (typeof k2 === 'number') kpiPorcentaje = Math.round(k2 * 100);
                        }
                        if (typeof kpiPorcentaje !== 'number' || !Number.isFinite(kpiPorcentaje)) {
                            const evParaKPI = (evBase && evBase.modalidades && evBase.modalidades.kpi)
                                ? evBase.modalidades.kpi
                                : (evKpi2 || evBase);
                            if (typeof calcularPorcentajeEvaluacion === 'function' && evParaKPI) {
                                kpiPorcentaje = calcularPorcentajeEvaluacion(sucursalId, 'sucursal', evParaKPI);
                            }
                        }
                    } catch (e) {
                        kpiPorcentaje = null;
                    }
                    if (typeof kpiPorcentaje !== 'number' || !Number.isFinite(kpiPorcentaje)) {
                        const totalObtenido = evaluacion.totalObtenido || 0;
                        const totalMaximo = evaluacion.totalMaximo || 0;
                        kpiPorcentaje = totalMaximo > 0
                            ? Math.round((totalObtenido / totalMaximo) * 100)
                            : 0;
                    }
                    
                    // Obtener fecha de created_at o fechaCreacion
                    const fechaFormateada = formatearFechaHoraCorta(
                        evaluacion.created_at || evaluacion.fechaCreacion || evaluacion.fechaPublicacion || evaluacion.timestamp || null
                    );
                    
                    evaluacionesDelMes.push({
                        tipo: 'sucursal',
                        entidad: sucursal.nombre,
                        entidadId: sucursalId,
                        kpi: kpiPorcentaje / 100, // Guardar como decimal para consistencia
                        estado: kpiPorcentaje >= 95 ? 'Excelente' : kpiPorcentaje >= 90 ? 'Bueno' : 'Necesita Mejora',
                        fecha: fechaFormateada,
                        estadoPublicacion: evaluacion.estadoPublicacion || 'borrador',
                        fechaPublicacion: evaluacion.fechaPublicacion,
                        evaluacion: evaluacion
                    });
                }
            }
        });
    }
    
    // Recopilar evaluaciones de franquicias
    if (window.evaluaciones.franquicias) {
        Object.keys(window.evaluaciones.franquicias).forEach(franquiciaId => {
            const evaluacion = window.evaluaciones.franquicias[franquiciaId][mes];
            if (evaluacion) {
                const franquicia = window.franquicias?.find(f => f.id === franquiciaId);
                if (franquicia || true) { // Procesar todas las evaluaciones
                    const nombreFranquicia = franquicia ? franquicia.nombre : franquiciaId;
                    
                    // KPI2 es la fuente oficial cuando existe la modalidad; si no, cálculo legacy
                    let kpiPorcentaje = null;
                    try {
                        const evBase = evaluacion || null;
                        const evKpi2 = (evBase && evBase.modalidades && evBase.modalidades.kpi2)
                            ? evBase.modalidades.kpi2
                            : (evBase && evBase._kpi2 ? evBase._kpi2 : null);
                        if (evKpi2 && window.kpi2Utils && typeof window.kpi2Utils.calcularKPI2 === 'function') {
                            const k2 = window.kpi2Utils.calcularKPI2(franquiciaId, 'franquicia', evKpi2);
                            if (typeof k2 === 'number') kpiPorcentaje = Math.round(k2 * 100);
                        }
                        if (typeof kpiPorcentaje !== 'number' || !Number.isFinite(kpiPorcentaje)) {
                            const evParaKPI = (evBase && evBase.modalidades && evBase.modalidades.kpi)
                                ? evBase.modalidades.kpi
                                : (evKpi2 || evBase);
                            if (typeof calcularPorcentajeEvaluacion === 'function' && evParaKPI) {
                                kpiPorcentaje = calcularPorcentajeEvaluacion(franquiciaId, 'franquicia', evParaKPI);
                            }
                        }
                    } catch (e) {
                        kpiPorcentaje = null;
                    }
                    if (typeof kpiPorcentaje !== 'number' || !Number.isFinite(kpiPorcentaje)) {
                        const totalObtenido = evaluacion.totalObtenido || 0;
                        const totalMaximo = evaluacion.totalMaximo || 0;
                        kpiPorcentaje = totalMaximo > 0
                            ? Math.round((totalObtenido / totalMaximo) * 100)
                            : 0;
                    }
                    
                    // Obtener fecha de created_at o fechaCreacion
                    const fechaFormateada = formatearFechaHoraCorta(
                        evaluacion.created_at || evaluacion.fechaCreacion || evaluacion.fechaPublicacion || evaluacion.timestamp || null
                    );
                    
                    evaluacionesDelMes.push({
                        tipo: 'franquicia',
                        entidad: nombreFranquicia,
                        entidadId: franquiciaId,
                        kpi: kpiPorcentaje / 100,
                        estado: kpiPorcentaje >= 95 ? 'Excelente' : kpiPorcentaje >= 90 ? 'Bueno' : 'Necesita Mejora',
                        fecha: fechaFormateada,
                        estadoPublicacion: evaluacion.estadoPublicacion || 'borrador',
                        fechaPublicacion: evaluacion.fechaPublicacion || null,
                        evaluacion: evaluacion
                    });
                }
            }
        });
    }
    
    // Recopilar evaluaciones de competencia
    if (window.evaluaciones.competencia) {
        Object.keys(window.evaluaciones.competencia).forEach(competenciaId => {
            const evaluacion = window.evaluaciones.competencia[competenciaId][mes];
            if (evaluacion) {
                const competencia = window.competencia?.find(c => c.id === competenciaId);
                if (competencia) {
                    // Calcular KPI directamente de los totales almacenados
                    let kpiPorcentaje = null;
                    try {
                        const evBase = evaluacion || null;
                        const evParaKPI = (evBase && evBase.modalidades && evBase.modalidades.kpi)
                            ? evBase.modalidades.kpi
                            : (evBase && evBase.modalidades && evBase.modalidades.kpi2)
                                ? evBase.modalidades.kpi2
                                : (evBase && evBase._kpi2 ? evBase._kpi2 : evBase);
                        if (typeof calcularPorcentajeEvaluacion === 'function' && evParaKPI) {
                            kpiPorcentaje = calcularPorcentajeEvaluacion(competenciaId, 'competencia', evParaKPI);
                        }
                    } catch (e) {
                        kpiPorcentaje = null;
                    }
                    if (typeof kpiPorcentaje !== 'number' || !Number.isFinite(kpiPorcentaje)) {
                        const totalObtenido = evaluacion.totalObtenido || 0;
                        const totalMaximo = evaluacion.totalMaximo || 0;
                        kpiPorcentaje = totalMaximo > 0
                            ? Math.round((totalObtenido / totalMaximo) * 100)
                            : 0;
                    }
                    
                    // Obtener fecha de created_at o fechaCreacion
                    const fechaFormateada = formatearFechaHoraCorta(
                        evaluacion.created_at || evaluacion.fechaCreacion || evaluacion.fechaPublicacion || evaluacion.timestamp || null
                    );
                    
                    evaluacionesDelMes.push({
                        tipo: 'competencia',
                        entidad: competencia.nombre,
                        entidadId: competenciaId,
                        kpi: kpiPorcentaje / 100, // Guardar como decimal para consistencia
                        estado: kpiPorcentaje >= 95 ? 'Excelente' : kpiPorcentaje >= 90 ? 'Bueno' : 'Necesita Mejora',
                        fecha: fechaFormateada,
                        estadoPublicacion: evaluacion.estadoPublicacion || 'borrador',
                        fechaPublicacion: evaluacion.fechaPublicacion,
                        evaluacion: evaluacion
                    });
                }
            }
        });
    }
    
    // Ordenar por KPI ascendente (peor primero)
    evaluacionesDelMes.sort((a, b) => a.kpi - b.kpi);
    
    console.log(`Obtenidas ${evaluacionesDelMes.length} evaluaciones para ${mes}`);
    return evaluacionesDelMes;
}

// Función para validar que los botones de acción funcionen correctamente
function validarBotonesAccion() {
    const botonesVer = document.querySelectorAll('.btn-view');
    const botonesEditar = document.querySelectorAll('.btn-edit, .btn-editar');
    const botonesEliminar = document.querySelectorAll('.btn-delete, .btn-eliminar');
    const botonesVideo = document.querySelectorAll('.btn-video');
    
    console.log('=== VALIDACIÓN DE BOTONES DE ACCIÓN ===');
    console.log(`Botones Ver: ${botonesVer.length}`);
    console.log(`Botones Editar: ${botonesEditar.length}`);
    console.log(`Botones Eliminar: ${botonesEliminar.length}`);
    console.log(`Botones Video: ${botonesVideo.length}`);
    console.log(`Usuario actual: ${usuarioActual?.nombre} (${usuarioActual?.rol})`);
    
    // Verificar que los botones tengan los onclick correctos
    botonesEditar.forEach((btn, index) => {
        const onclick = btn.getAttribute('onclick');
        console.log(`Botón Editar ${index + 1}: ${onclick}`);
    });
    
    botonesEliminar.forEach((btn, index) => {
        const onclick = btn.getAttribute('onclick');
        console.log(`Botón Eliminar ${index + 1}: ${onclick}`);
    });
}

// Función para integrar datos de Firebase en la estructura local window.evaluaciones
function integrarDatosFirebase(evaluacionesFirebase) {
    if (!evaluacionesFirebase || !Array.isArray(evaluacionesFirebase)) return;
    
    console.log(`Integrando ${evaluacionesFirebase.length} evaluaciones de Firebase...`);

    const obtenerTiempoEvaluacion = (ev) => {
        if (!ev) return 0;
        const valor = ev.timestamp || ev.timestampPublicacion || ev.fechaPublicacion || ev.fechaCreacion || ev.created_at || 0;
        if (typeof valor === 'number') return valor;
        if (valor && typeof valor.toMillis === 'function') return valor.toMillis();
        if (valor && typeof valor.toDate === 'function') return valor.toDate().getTime();
        const parsed = Date.parse(valor);
        return Number.isFinite(parsed) ? parsed : 0;
    };
    
    evaluacionesFirebase.forEach(evaluacion => {
        const { tipo, entidadId, mes } = evaluacion;
        const modalidad = (evaluacion && evaluacion.modalidad) ? String(evaluacion.modalidad).toLowerCase().trim() : 'kpi';
        
        if (!tipo || !entidadId || !mes) {
            console.warn('Evaluación con datos incompletos:', evaluacion);
            return;
        }
        
        // Determinar el tipo de entidad (sucursales, franquicias o competencia)
        let tipoEntidad = 'franquicias';
        if (tipo === 'sucursal') tipoEntidad = 'sucursales';
        else if (tipo === 'franquicia') tipoEntidad = 'franquicias';
        else if (tipo === 'competencia') tipoEntidad = 'competencia';
        
        // Inicializar estructura si no existe
        if (!window.evaluaciones[tipoEntidad][entidadId]) {
            window.evaluaciones[tipoEntidad][entidadId] = {};
        }

        const convertido = {
            modalidad,
            parametros: evaluacion.parametros || {},
            totalObtenido: evaluacion.totalObtenido || 0,
            totalMaximo: evaluacion.totalMaximo || 0,
            kpi: evaluacion.kpi || 0,
            estado: evaluacion.estado || 'Sin evaluar',
            estadoPublicacion: evaluacion.estadoPublicacion || 'borrador',
            mes: mes,
            fechaPublicacion: evaluacion.fechaPublicacion ?
                (evaluacion.fechaPublicacion.toDate ? evaluacion.fechaPublicacion.toDate() : evaluacion.fechaPublicacion) : null,
            fechaCreacion: evaluacion.fechaCreacion || evaluacion.created_at || new Date().toISOString(),
            timestamp: evaluacion.timestamp || Date.now(),
            videoUrl: evaluacion.videoUrl || null,
            bonoActitud: evaluacion.bonoActitud || null,
            observaciones: (evaluacion.observaciones && typeof evaluacion.observaciones === 'object') ? evaluacion.observaciones : null,
            modelos: Array.isArray(evaluacion.modelos) ? evaluacion.modelos : null,
            firebaseId: evaluacion.id || evaluacion.firebaseId || null
        };

        const actual = window.evaluaciones[tipoEntidad][entidadId][mes] || null;
        const tiempoConvertido = obtenerTiempoEvaluacion(convertido);
        const tiempoActual = obtenerTiempoEvaluacion(actual);

        if (actual && modalidad === 'kpi' && tiempoActual > tiempoConvertido) {
            return;
        }

        // Mantener compatibilidad: el registro principal por mes sigue siendo el KPI legacy.
        // Para modalidades nuevas, anexamos bajo .modalidades sin pisar lo existente.
        if (modalidad === 'kpi') {
            const base = convertido;
            base.modalidades = { kpi: base };
            // Si ya existía algo (p.ej. llegó KPI2 primero), conservarlo.
            if (actual && actual.modalidades && typeof actual.modalidades === 'object') {
                base.modalidades = { ...actual.modalidades, kpi: base };
                if (actual.modalidades.kpi2) base.modalidades.kpi2 = actual.modalidades.kpi2;
                if (actual.modalidades.kpi3) base.modalidades.kpi3 = actual.modalidades.kpi3;
            }
            window.evaluaciones[tipoEntidad][entidadId][mes] = base;
        } else {
            // Modalidad no-legacy: adjuntar dentro del objeto del mes.
            if (actual) {
                if (!actual.modalidades || typeof actual.modalidades !== 'object') {
                    actual.modalidades = { kpi: actual };
                }
                actual.modalidades[modalidad] = convertido;
                // cache rápido opcional para UI
                actual[`_${modalidad}`] = convertido;
                // Si el documento de la modalidad viene publicado, reflejarlo en el contenedor base.
                // Esto es importante porque la UI/filtrado por rol revisa estadoPublicacion del contenedor.
                if (convertido.estadoPublicacion && convertido.estadoPublicacion !== actual.estadoPublicacion) {
                    // Solo “subimos” a publicado; nunca bajamos a borrador desde una modalidad.
                    if (convertido.estadoPublicacion === 'publicado') {
                        actual.estadoPublicacion = 'publicado';
                        if (convertido.fechaPublicacion) actual.fechaPublicacion = convertido.fechaPublicacion;
                    }
                }
                // Propagar videoUrl al contenedor base para que la UI (que lee evalActual.videoUrl)
                // lo encuentre aunque el video se haya guardado en el documento KPI2.
                if (convertido.videoUrl && (!actual.videoUrl || actual.videoUrl !== convertido.videoUrl)) {
                    actual.videoUrl = convertido.videoUrl;
                }
                window.evaluaciones[tipoEntidad][entidadId][mes] = actual;
            } else {
                // Si no hay KPI legacy, crear un contenedor mínimo.
                const contenedor = {
                    modalidad: 'kpi',
                    parametros: {},
                    totalObtenido: 0,
                    totalMaximo: 0,
                    kpi: 0,
                    estado: 'Sin evaluar',
                    estadoPublicacion: convertido.estadoPublicacion || 'borrador',
                    mes,
                    fechaPublicacion: convertido.fechaPublicacion || null,
                    fechaCreacion: new Date().toISOString(),
                    timestamp: Date.now(),
                    videoUrl: convertido.videoUrl || null,
                    modalidades: {}
                };
                contenedor.modalidades[modalidad] = convertido;
                contenedor[`_${modalidad}`] = convertido;
                window.evaluaciones[tipoEntidad][entidadId][mes] = contenedor;
            }
        }
    });
    
    console.log('Datos de Firebase integrados exitosamente');
}

// Función para verificar si una evaluación existe en Firebase
function existeEnFirebase(entidadId, tipo) {
    // Lista de franquicias que sabemos que existen en Firebase
    const franquiciasReales = ['cd-carmen', 'jalpa', 'cunduacan', 'cumuapa', 'dosbocas', 'paraiso', 'cardenas', 'citycenter', 'via2'];
    
    if (tipo === 'franquicia') {
        return franquiciasReales.includes(entidadId);
    }
    
    // Para sucursales, asumimos que todas existen (puedes ajustar si es necesario)
    return true;
}
