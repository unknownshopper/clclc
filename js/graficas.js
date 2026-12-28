// Función para renderizar gráficas
function renderGraficas() {
    console.log('Renderizando gráficas para mes:', window.mesSeleccionado);

    const rol = (window.usuarioActual && window.usuarioActual.rol)
        ? String(window.usuarioActual.rol).toLowerCase().trim()
        : '';
    const puedeVerSuc = !!(rol === 'admin' || rol === 'dg' || rol === 'dirgral' || rol === 'gop');
    const puedeVerFra = !!(rol === 'admin' || rol === 'dg' || rol === 'dirgral' || rol === 'franquicias');
    
    let html = `
        <div style="margin-bottom: 30px;">
            <h2 style="color: #0077cc; margin-bottom: 10px; text-align: center; font-size: 2rem;">
                Gráficas de Rendimiento - ${formatearMesLegible(window.mesSeleccionado)}
            </h2>
            <p style="text-align: center; color: #666; margin-bottom: 30px; font-size: 1.1rem;">
                Visualización de KPIs y tendencias
            </p>
        </div>
        
        ${puedeVerSuc ? `
        <div style="background: white; padding: 30px; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.1); margin-bottom: 30px;">
            <h3 style="text-align: center; margin-bottom: 25px; color: #2c3e50; font-size: 1.4rem; font-weight: 600;">
                📈 KPI2 por sucursal
            </h3>
            <div style="display: flex; justify-content: center; margin-bottom: 15px;">
                <canvas id="graficoKPIsComparacionSucursales" width="900" height="440" style="max-width: 100%; border-radius: 8px;"></canvas>
            </div>
            <p style="text-align: center; color: #7f8c8d; font-size: 0.9rem; margin-top: 15px;">
                KPI2 (PONDERA IA) por sucursal
            </p>
        </div>
        ` : ''}

        ${puedeVerFra ? `
        <div style="background: white; padding: 30px; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.1); margin-bottom: 30px;">
            <h3 style="text-align: center; margin-bottom: 25px; color: #2c3e50; font-size: 1.4rem; font-weight: 600;">
                📈 KPI2 por franquicia
            </h3>
            <div style="display: flex; justify-content: center; margin-bottom: 15px;">
                <canvas id="graficoKPIsComparacionFranquicias" width="900" height="440" style="max-width: 100%; border-radius: 8px;"></canvas>
            </div>
            <p style="text-align: center; color: #7f8c8d; font-size: 0.9rem; margin-top: 15px;">
                KPI2 (PONDERA IA) por franquicia
            </p>
        </div>
        ` : ''}

        <div style="background: white; padding: 25px; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.1); margin-bottom: 30px;">
            <h3 style="text-align: center; margin-bottom: 20px; color: #2c3e50; font-size: 1.3rem; font-weight: 600;">
                📌 Top drivers KPI2 (puntos perdidos)
            </h3>
            <p style="text-align: center; color: #7f8c8d; font-size: 0.9rem; margin-top: -5px; margin-bottom: 18px;">
                Parámetros que más están bajando el KPI2 en el mes seleccionado
            </p>
            <div id="topDriversKPI2"></div>
        </div>
        
        <!-- Responsive design para móviles -->
        <style>
            @media (max-width: 768px) {
                #graficoKPIsComparacion {
                    width: 100% !important;
                    height: 360px !important;
                }
            }
        </style>
    `;
    
    document.getElementById('graficas').innerHTML = html;
    
    // Generar datos para gráficas
    if (puedeVerSuc) generarGraficoKPI2PorEntidad({ tipoFiltro: 'sucursal', canvasId: 'graficoKPIsComparacionSucursales' });
    if (puedeVerFra) generarGraficoKPI2PorEntidad({ tipoFiltro: 'franquicia', canvasId: 'graficoKPIsComparacionFranquicias' });
    generarTopDriversKPI2();
}

function generarGraficoKPI2PorEntidad({ tipoFiltro, canvasId }) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;

    const kpi2Utils = window.kpi2Utils || null;
    if (!kpi2Utils || typeof kpi2Utils.calcularKPI2 !== 'function') return;

    const mes = window.mesSeleccionado;
    const tipo = String(tipoFiltro || '').toLowerCase().trim();

    const catalogo = (tipo === 'sucursal')
        ? (Array.isArray(window.sucursales) ? window.sucursales : [])
        : (Array.isArray(window.franquicias) ? window.franquicias : []);

    const entidadesActivas = catalogo.filter(e => e && e.activa);

    const labels = [];
    const data = [];

    entidadesActivas.forEach(e => {
        const entidadId = e.id;
        const nombre = e.nombre || entidadId;
        const evaluacion = (tipo === 'sucursal')
            ? window.evaluaciones?.sucursales?.[entidadId]?.[mes]
            : window.evaluaciones?.franquicias?.[entidadId]?.[mes];

        const evKpi2 = (evaluacion && evaluacion.modalidades && evaluacion.modalidades.kpi2)
            ? evaluacion.modalidades.kpi2
            : (evaluacion && evaluacion._kpi2 ? evaluacion._kpi2 : evaluacion);

        const kpi2 = (evKpi2 && evKpi2.parametros)
            ? kpi2Utils.calcularKPI2(entidadId, tipo, evKpi2)
            : 1;

        labels.push(nombre);
        data.push(Math.round((typeof kpi2 === 'number' ? kpi2 : 1) * 100));
    });

    const ctx = canvas.getContext('2d');
    try {
        window._chartsGraficasKPI2 = window._chartsGraficasKPI2 || {};
        window._chartsGraficasKPI2[canvasId]?.destroy?.();
    } catch (e) {}

    if (!labels.length || !window.Chart) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#666';
        ctx.font = '16px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('No hay entidades para graficar', canvas.width / 2, canvas.height / 2);
        return;
    }

    window._chartsGraficasKPI2 = window._chartsGraficasKPI2 || {};
    window._chartsGraficasKPI2[canvasId] = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [
                {
                    label: 'KPI2 (%)',
                    data,
                    backgroundColor: 'rgba(168,85,247,0.22)',
                    borderColor: '#a855f7',
                    borderWidth: 2,
                    borderRadius: 6,
                },
                {
                    label: 'Meta 95%',
                    data: new Array(labels.length).fill(95),
                    type: 'line',
                    borderColor: '#22c55e',
                    borderDash: [6, 6],
                    pointRadius: 0,
                    borderWidth: 2,
                    fill: false,
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: true,
                    labels: { color: '#2c3e50' }
                },
                tooltip: {
                    mode: 'index',
                    intersect: false,
                    callbacks: {
                        label: (c) => ` ${c.dataset.label}: ${c.parsed.y}%`
                    }
                }
            },
            scales: {
                x: {
                    ticks: { color: '#6b7280', maxRotation: 45, minRotation: 45 },
                    grid: { display: false }
                },
                y: {
                    min: 0,
                    max: 100,
                    ticks: { color: '#6b7280', callback: (v) => v + '%' },
                    grid: { color: 'rgba(0,0,0,0.06)' }
                }
            },
            interaction: { mode: 'nearest', intersect: false },
            animation: { duration: 800, easing: 'easeOutQuart' }
        }
    });
}

function generarTopDriversKPI2() {
    const host = document.getElementById('topDriversKPI2');
    if (!host) return;

    const kpi2Utils = window.kpi2Utils || null;
    if (!kpi2Utils || typeof kpi2Utils.getPesoKPI2 !== 'function') {
        host.innerHTML = '<div style="text-align:center; color:#666;">KPI2 no está disponible para calcular drivers</div>';
        return;
    }

    const evaluacionesFiltradas = filtrarDatosPorRol(obtenerEvaluacionesDelMes(window.mesSeleccionado));
    const drivers = new Map();
    let evaluacionesContadas = 0;

    const normKey = (s) => {
        try {
            return String(s || '')
                .toLowerCase()
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .replace(/\s+/g, '')
                .replace(/[-_]/g, '');
        } catch (e) {
            return String(s || '').toLowerCase().replace(/\s+/g, '').replace(/[-_]/g, '');
        }
    };

    evaluacionesFiltradas.forEach(e => {
        const entidadId = e.entidadId;
        const tipo = e.tipo;
        const evBase = e.evaluacion || null;
        const evLocal = (evBase && evBase.modalidades && evBase.modalidades.kpi2)
            ? evBase.modalidades.kpi2
            : evBase;
        if (!entidadId || !tipo || !evLocal) return;
        if (!window.parametros || !Array.isArray(window.parametros)) return;

        const modelosEval = (typeof kpi2Utils.getModelosEvaluacion === 'function')
            ? kpi2Utils.getModelosEvaluacion(evLocal, entidadId, tipo)
            : null;

        const parametrosExcluidos = (typeof window.obtenerIdsParametrosExcluidos === 'function')
            ? window.obtenerIdsParametrosExcluidos(entidadId, tipo)
            : ((tipo === 'sucursal' && typeof window.obtenerParametrosExcluidos === 'function')
                ? window.obtenerParametrosExcluidos(entidadId)
                : (tipo === 'franquicia' && typeof window.obtenerParametrosExcluidosFranquicia === 'function')
                    ? window.obtenerParametrosExcluidosFranquicia(entidadId)
                    : []);

        const excluidosNorm = Array.isArray(parametrosExcluidos)
            ? parametrosExcluidos.map(normKey)
            : [];

        const tipoLower = String(tipo).toLowerCase();

        const aplicaEntidad = (p) => {
            if (typeof window.parametroAplicaAEntidad === 'function') {
                return window.parametroAplicaAEntidad(p, tipoLower, entidadId, modelosEval);
            }
            if (!p) return false;
            if (p.aplicaATodas) return true;
            const hasSuc = Array.isArray(p.aplicaASucursales);
            const hasFra = Array.isArray(p.aplicaAFranquicias);
            if (!hasSuc && !hasFra) return true;
            if (tipoLower === 'sucursal') {
                if (!hasSuc) return true;
                return p.aplicaASucursales.includes(entidadId);
            }
            if (tipoLower === 'franquicia') {
                if (!hasFra) return true;
                return p.aplicaAFranquicias.includes(entidadId);
            }
            return false;
        };

        const esExcluido = (p) => {
            if (!aplicaEntidad(p)) return true;
            const idNorm = normKey(p.id);
            const nombreNorm = normKey(p.nombre);
            // Listas de exclusión vienen por nombre; comparamos por ambos para compatibilidad.
            return excluidosNorm.includes(idNorm) || (nombreNorm && excluidosNorm.includes(nombreNorm));
        };

        evaluacionesContadas++;

        window.parametros.forEach(p => {
            if (!p || esExcluido(p)) return;

            const peso2 = (typeof kpi2Utils.getPesoKPI2Param === 'function')
                ? kpi2Utils.getPesoKPI2Param(p, entidadId, tipoLower, (evLocal && evLocal.mes) || window.mesSeleccionado, modelosEval)
                : kpi2Utils.getPesoKPI2(p.id, p.peso, modelosEval && modelosEval[0], window.mesSeleccionado);
            if (!peso2 || peso2 <= 0) return;

            const pesoOriginal = Number(p.peso) || 0;
            if (pesoOriginal <= 0) return;

            const existe = !!(evLocal.parametros && evLocal.parametros[p.id] !== undefined);
            // En KPI2, un undefined suele significar "no capturado" (no es falla). No debe generar puntos perdidos.
            // Excepción: mencion_promociones tiene default por negocio.
            if (!existe) {
                if (p.id === 'mencion_promociones' && tipoLower === 'sucursal') {
                    // default: cumple para todas salvo Carrizal
                    const valorPromo = (entidadId !== 'walmart-carrizal') ? pesoOriginal : 0;
                    const ratioPromo = (p.tipo === 'booleano')
                        ? (valorPromo > 0 ? 1 : 0)
                        : Math.max(0, Math.min(1, valorPromo / pesoOriginal));
                    const perdidoPromo = peso2 * (1 - ratioPromo);
                    if (Number.isFinite(perdidoPromo) && perdidoPromo > 0) {
                        const prev = drivers.get(p.id) || { id: p.id, nombre: p.nombre || p.id, perdido: 0, casos: 0 };
                        prev.perdido += perdidoPromo;
                        prev.casos += 1;
                        drivers.set(p.id, prev);
                    }
                }
                return;
            }

            const valor = Number(evLocal.parametros[p.id] ?? 0) || 0;

            const ratio = (p.tipo === 'booleano')
                ? (valor > 0 ? 1 : 0)
                : Math.max(0, Math.min(1, valor / pesoOriginal));

            const perdido = peso2 * (1 - ratio);
            if (!Number.isFinite(perdido) || perdido <= 0) return;

            const prev = drivers.get(p.id) || { id: p.id, nombre: p.nombre || p.id, perdido: 0, casos: 0 };
            prev.perdido += perdido;
            prev.casos += 1;
            drivers.set(p.id, prev);
        });
    });

    const rows = Array.from(drivers.values())
        .sort((a, b) => b.perdido - a.perdido)
        .slice(0, 12);

    if (!rows.length) {
        host.innerHTML = '<div style="text-align:center; color:#666;">No hay suficiente información para calcular drivers</div>';
        return;
    }

    const maxPerdido = Math.max(...rows.map(r => r.perdido));

    host.innerHTML = `
        <div style="display:flex; justify-content: space-between; gap: 12px; align-items:center; margin-bottom: 12px; color:#6b7280; font-size: 12px;">
            <div><strong>Evaluaciones consideradas:</strong> ${evaluacionesContadas}</div>
            <div><strong>Top:</strong> ${rows.length} parámetros</div>
        </div>
        <div style="overflow-x:auto;">
            <table style="width:100%; border-collapse: collapse;">
                <thead>
                    <tr>
                        <th style="text-align:left; padding:10px; border-bottom:1px solid #eee;">Parámetro</th>
                        <th style="text-align:right; padding:10px; border-bottom:1px solid #eee;">Puntos perdidos</th>
                        <th style="text-align:left; padding:10px; border-bottom:1px solid #eee;">Impacto</th>
                    </tr>
                </thead>
                <tbody>
                    ${rows.map(r => {
                        const pct = maxPerdido > 0 ? Math.round((r.perdido / maxPerdido) * 100) : 0;
                        return `
                            <tr>
                                <td style="padding:10px; border-bottom:1px solid #f3f4f6;">${r.nombre}</td>
                                <td style="padding:10px; border-bottom:1px solid #f3f4f6; text-align:right; font-weight:700; color:#111827;">${r.perdido.toFixed(1)}</td>
                                <td style="padding:10px; border-bottom:1px solid #f3f4f6;">
                                    <div style="height:10px; background:#eef2ff; border-radius:999px; overflow:hidden;">
                                        <div style="width:${pct}%; height:10px; background:#a855f7;"></div>
                                    </div>
                                </td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>
        </div>
    `;
}

function generarGraficosKPI() {
    const canvas2 = document.getElementById('graficoDistribucion');
    const canvasC = document.getElementById('graficoKPIsComparacion');
    
    if (!canvas2 && !canvasC) return;

    const kpi2Utils = window.kpi2Utils || null;
    const calcularKPI2ParaGrafica = (entidadId, tipo, evaluacionLocal) => {
        if (kpi2Utils && typeof kpi2Utils.calcularKPI2 === 'function') {
            return kpi2Utils.calcularKPI2(entidadId, tipo, evaluacionLocal);
        }
        return null;
    };
    
    // Obtener datos filtrados por rol usando la función existente
    const evaluacionesFiltradas = filtrarDatosPorRol(obtenerEvaluacionesDelMes(window.mesSeleccionado));
    
    const soloKPI2 = (typeof window.debeUsarSoloKPI2 === 'function') ? window.debeUsarSoloKPI2(window.mesSeleccionado) : false;
    const kpiPermitido = (typeof window.debeMostrarKPI === 'function') ? window.debeMostrarKPI(window.mesSeleccionado) : true;

    // Obtener datos de KPIs de las evaluaciones filtradas
    let datosKPI = [];
    let datosKPI2 = [];
    let entidades = [];
    let metas = [];
    
    evaluacionesFiltradas.forEach(evaluacion => {
        const entidadId = evaluacion.entidadId;
        const tipo = evaluacion.tipo;
        const evLocal = evaluacion.evaluacion || null;
        const evParaKPI2 = (evLocal && evLocal.modalidades && evLocal.modalidades.kpi2)
            ? evLocal.modalidades.kpi2
            : (evLocal && evLocal._kpi2 ? evLocal._kpi2 : evLocal);

        const kpi2 = calcularKPI2ParaGrafica(entidadId, tipo, evParaKPI2);
        const kpi2Porcentaje = (typeof kpi2 === 'number') ? Math.round(kpi2 * 100) : null;

        let kpiPorcentaje = null;
        if (!soloKPI2 && kpiPermitido) {
            // KPI: recalcular desde parámetros para no depender de totales/kpi históricos (p.ej. cambios soloKPI2 como existencia)
            if (typeof calcularPorcentajeEvaluacion === 'function' && entidadId && tipo && evLocal) {
                try {
                    kpiPorcentaje = calcularPorcentajeEvaluacion(entidadId, tipo, evLocal);
                } catch (e) {
                    kpiPorcentaje = null;
                }
            }
            if (typeof kpiPorcentaje !== 'number' || !Number.isFinite(kpiPorcentaje)) {
                if (evaluacion.kpi !== undefined && evaluacion.kpi !== null) {
                    kpiPorcentaje = Math.round(evaluacion.kpi * 100);
                }
            }
        }

        if (soloKPI2) {
            if (kpi2Porcentaje !== null) {
                datosKPI2.push(kpi2Porcentaje);
                entidades.push(evaluacion.entidad);
                metas.push({ entidad: evaluacion.entidad, entidadId, tipo, evaluacion: evParaKPI2 });
            }
        } else {
            if (kpiPorcentaje !== null && kpiPorcentaje !== undefined) {
                datosKPI.push(kpiPorcentaje);
                datosKPI2.push(kpi2Porcentaje);
                entidades.push(evaluacion.entidad);
                metas.push({ entidad: evaluacion.entidad, entidadId, tipo, evaluacion: evParaKPI2 });
            }
        }
    });
    
    // Dibujar gráfico de distribución
    if (canvas2) {
        dibujarGraficoDistribucion(canvas2, soloKPI2 ? datosKPI2 : datosKPI);
    }

    // Dibujar gráfico comparativo KPI vs KPI2 (un solo chart)
    if (canvasC) {
        if (soloKPI2) {
            const ctxC = canvasC.getContext('2d');
            try {
                window._chartGraficasComparacion?.destroy?.();
            } catch (e) {}
            window._chartGraficasComparacion = null;

            const labelsC = entidades.slice();
            const dataC = datosKPI2.slice();

            if (!labelsC.length || !window.Chart) {
                ctxC.clearRect(0, 0, canvasC.width, canvasC.height);
                ctxC.fillStyle = '#666';
                ctxC.font = '16px Arial';
                ctxC.textAlign = 'center';
                ctxC.fillText('No hay datos suficientes para graficar KPI2', canvasC.width / 2, canvasC.height / 2);
                return;
            }

            window._chartGraficasComparacion = new Chart(ctxC, {
                type: 'bar',
                data: {
                    labels: labelsC,
                    datasets: [
                        {
                            label: 'KPI2 (%)',
                            data: dataC,
                            backgroundColor: 'rgba(168,85,247,0.22)',
                            borderColor: '#a855f7',
                            borderWidth: 2,
                            borderRadius: 6,
                        },
                        {
                            label: 'Meta 95%',
                            data: new Array(labelsC.length).fill(95),
                            type: 'line',
                            borderColor: '#22c55e',
                            borderDash: [6, 6],
                            pointRadius: 0,
                            borderWidth: 2,
                            fill: false,
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            display: true,
                            labels: { color: '#2c3e50' }
                        },
                        tooltip: {
                            mode: 'index',
                            intersect: false,
                            callbacks: {
                                label: (c) => ` ${c.dataset.label}: ${c.parsed.y}%`
                            }
                        }
                    },
                    scales: {
                        x: {
                            ticks: { color: '#6b7280', maxRotation: 45, minRotation: 45 },
                            grid: { display: false }
                        },
                        y: {
                            min: 0,
                            max: 100,
                            ticks: { color: '#6b7280', callback: (v) => v + '%' },
                            grid: { color: 'rgba(0,0,0,0.06)' }
                        }
                    },
                    interaction: { mode: 'nearest', intersect: false },
                    animation: { duration: 800, easing: 'easeOutQuart' }
                }
            });
            return;
        }

        const idxs = [];
        for (let i = 0; i < entidades.length; i++) {
            if (datosKPI[i] !== null && datosKPI[i] !== undefined && datosKPI2[i] !== null && datosKPI2[i] !== undefined) {
                idxs.push(i);
            }
        }

        const labelsC = idxs.map(i => entidades[i]);
        const dataC1 = idxs.map(i => datosKPI[i]);
        const dataC2 = idxs.map(i => datosKPI2[i]);

        const ctxC = canvasC.getContext('2d');
        if (!labelsC.length) {
            ctxC.clearRect(0, 0, canvasC.width, canvasC.height);
            ctxC.fillStyle = '#666';
            ctxC.font = '16px Arial';
            ctxC.textAlign = 'center';
            ctxC.fillText('No hay datos simultáneos (KPI y KPI2) para comparar', canvasC.width / 2, canvasC.height / 2);
        } else if (window.Chart) {
            try {
                if (window._chartGraficasComparacion) {
                    window._chartGraficasComparacion.destroy();
                }
            } catch (e) {
                window._chartGraficasComparacion = null;
            }

            window._chartGraficasComparacion = new Chart(ctxC, {
                type: 'bar',
                data: {
                    labels: labelsC,
                    datasets: [
                        {
                            label: 'KPI (%)',
                            data: dataC1,
                            backgroundColor: 'rgba(10,132,255,0.25)',
                            borderColor: '#0a84ff',
                            borderWidth: 2,
                            borderRadius: 6,
                        },
                        {
                            label: 'KPI2 (%)',
                            data: dataC2,
                            backgroundColor: 'rgba(168,85,247,0.22)',
                            borderColor: '#a855f7',
                            borderWidth: 2,
                            borderRadius: 6,
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            display: true,
                            labels: { color: '#2c3e50' }
                        },
                        tooltip: {
                            mode: 'index',
                            intersect: false,
                            callbacks: {
                                label: (c) => ` ${c.dataset.label}: ${c.parsed.y}%`
                            }
                        }
                    },
                    scales: {
                        x: {
                            ticks: { color: '#6b7280', maxRotation: 45, minRotation: 45 },
                            grid: { display: false }
                        },
                        y: {
                            min: 0,
                            max: 100,
                            ticks: { color: '#6b7280', callback: (v) => v + '%' },
                            grid: { color: 'rgba(0,0,0,0.06)' }
                        }
                    },
                    interaction: { mode: 'nearest', intersect: false },
                    animation: { duration: 800, easing: 'easeOutQuart' }
                }
            });
        } else {
            ctxC.clearRect(0, 0, canvasC.width, canvasC.height);
            ctxC.fillStyle = '#666';
            ctxC.font = '16px Arial';
            ctxC.textAlign = 'center';
            ctxC.fillText('Chart.js no está disponible para la comparación', canvasC.width / 2, canvasC.height / 2);
        }
    }
}

// Función para dibujar gráfico de barras
function dibujarGraficoBarras(canvas, labels, data, metas = []) {
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;
    
    // Limpiar canvas
    ctx.clearRect(0, 0, width, height);
    
    if (data.length === 0) {
        ctx.fillStyle = '#666';
        ctx.font = '16px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('No hay datos para mostrar', width/2, height/2);
        // Asegurar que no queden tooltips visibles
        ocultarTooltipGrafica();
        // Limpia listeners previos
        canvas.onmousemove = null;
        canvas.onmouseleave = null;
        return;
    }
    
    const maxValue = Math.max(...data, 100);
    const barWidth = (width - 60) / data.length;
    const maxBarHeight = height - 60;
    
    // Guardar rectángulos de barras para hover
    const barras = [];
    
    // Dibujar barras
    data.forEach((value, index) => {
        const barHeight = (value / maxValue) * maxBarHeight;
        const x = 30 + index * barWidth;
        const y = height - 30 - barHeight;
        
        // Color según rendimiento
        let color = '#dc3545'; // Rojo para bajo
        if (value >= 95) color = '#28a745'; // Verde para alto
        else if (value >= 90) color = '#ffc107'; // Amarillo para medio
        
        ctx.fillStyle = color;
        ctx.fillRect(x, y, barWidth - 5, barHeight);
        
        // Calcular parámetros fallidos (valor < peso), excluyendo los excluidos
        let fallidos = [];
        const meta = metas[index];
        if (meta && meta.evaluacion && meta.evaluacion.parametros && Array.isArray(window.parametros)) {
            try {
                const tipoLower = (meta.tipo || '').toLowerCase();
                const excluidos = (window.obtenerParametrosExcluidos ? window.obtenerParametrosExcluidos(meta.entidadId, tipoLower) : []) || [];
                const excluidosSet = new Set(excluidos);
                window.parametros.forEach(param => {
                    // Normalizar id para comparar con excluidos
                    const idNorm = param.id.toLowerCase().replace(/[-_]/g, '');
                    if (excluidosSet.has(idNorm)) return; // saltar excluidos
                    const valor = parseInt(meta.evaluacion.parametros[param.id] ?? 0, 10);
                    const peso = parseInt(param.peso ?? 0, 10);
                    if (peso > 0 && valor < peso) {
                        fallidos.push(param.nombre);
                    }
                });
            } catch (e) {
                console.warn('No se pudieron calcular parámetros fallidos para', meta?.entidad, e);
            }
        }
        
        // Registrar barra para detección de hover
        barras.push({
            x,
            y,
            w: barWidth - 5,
            h: barHeight,
            label: labels[index],
            value,
            color,
            fallidos
        });
        
        // Etiqueta de valor
        ctx.fillStyle = '#333';
        ctx.font = '12px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(`${value}%`, x + barWidth/2 - 2.5, y - 5);
        
        // Etiqueta de entidad (rotada)
        ctx.save();
        ctx.translate(x + barWidth/2 - 2.5, height - 10);
        ctx.rotate(-Math.PI/4);
        ctx.font = '10px Arial';
        ctx.fillText(labels[index].substring(0, 8), 0, 0);
        ctx.restore();
    });
    
    // Eje Y
    ctx.strokeStyle = '#666';
    ctx.beginPath();
    ctx.moveTo(30, 30);
    ctx.lineTo(30, height - 30);
    ctx.stroke();
    
    // Marcas del eje Y
    for (let i = 0; i <= 100; i += 20) {
        const y = height - 30 - (i / 100) * maxBarHeight;
        ctx.fillStyle = '#666';
        ctx.font = '10px Arial';
        ctx.textAlign = 'right';
        ctx.fillText(`${i}%`, 25, y + 3);
    }

    // Listeners para tooltip
    canvas.onmousemove = (e) => {
        const rect = canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const bar = barras.find(b => mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h);
        if (bar) {
            const estado = bar.value >= 95 ? 'Excelente' : bar.value >= 90 ? 'Bueno' : 'Necesita mejora';
            // Construir listado compacto de parámetros fallidos
            const totalFallidos = Array.isArray(bar.fallidos) ? bar.fallidos.length : 0;
            const lista = (bar.fallidos || []).slice(0, 4).join(', ');
            const resto = totalFallidos > 4 ? ` … (+${totalFallidos - 4})` : '';
            const html = `
                <div class="matriz-tooltip-row">
                    <div class="matriz-tooltip-icon">🏢</div>
                    <div class="matriz-tooltip-label">Entidad</div>
                    <div class="matriz-tooltip-value">${bar.label}</div>
                </div>
                <div class="matriz-tooltip-row">
                    <div class="matriz-tooltip-icon">📊</div>
                    <div class="matriz-tooltip-label">KPI</div>
                    <div class="matriz-tooltip-value">${bar.value}%</div>
                </div>
                <div class="matriz-tooltip-row">
                    <div class="matriz-tooltip-icon">📈</div>
                    <div class="matriz-tooltip-label">Estado</div>
                    <div class="matriz-tooltip-value">${estado}</div>
                </div>
                ${totalFallidos > 0 ? `
                <div class="matriz-tooltip-row">
                    <div class="matriz-tooltip-icon">❌</div>
                    <div class="matriz-tooltip-label">Fallidos</div>
                    <div class="matriz-tooltip-value">${totalFallidos} ${lista ? `— ${lista}${resto}` : ''}</div>
                </div>` : ''}
            `;
            mostrarTooltipGrafica(html, e.clientX, e.clientY);
        } else {
            ocultarTooltipGrafica();
        }
    };
    canvas.onmouseleave = () => {
        ocultarTooltipGrafica();
    };
}

// Función para dibujar gráfico de distribución (dona simple)
function dibujarGraficoDistribucion(canvas, data) {
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;
    
    ctx.clearRect(0, 0, width, height);
    
    if (data.length === 0) {
        ctx.fillStyle = '#666';
        ctx.font = '16px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('No hay datos para mostrar', width/2, height/2);
        ocultarTooltipGrafica();
        canvas.onmousemove = null;
        canvas.onmouseleave = null;
        return;
    }
    
    // Categorizar datos
    let alto = data.filter(d => d >= 95).length;
    let medio = data.filter(d => d >= 90 && d < 95).length;
    let bajo = data.filter(d => d < 90).length;
    
    const total = alto + medio + bajo;
    if (total === 0) return;
    
    const centerX = width / 2;
    const centerY = height / 2;
    const radius = Math.min(width, height) / 3;
    
    // Dibujar sectores y registrar arcos para hover
    let startAngle = 0;
    const sectores = [];
    
    // Alto (Verde)
    if (alto > 0) {
        const angle = (alto / total) * 2 * Math.PI;
        ctx.fillStyle = '#28a745';
        ctx.beginPath();
        ctx.moveTo(centerX, centerY);
        ctx.arc(centerX, centerY, radius, startAngle, startAngle + angle);
        ctx.closePath();
        ctx.fill();
        sectores.push({ start: startAngle, end: startAngle + angle, color: '#28a745', label: 'Alto (≥95%)', count: alto, percent: Math.round((alto/total)*100) });
        startAngle += angle;
    }
    
    // Medio (Amarillo)
    if (medio > 0) {
        const angle = (medio / total) * 2 * Math.PI;
        ctx.fillStyle = '#ffc107';
        ctx.beginPath();
        ctx.moveTo(centerX, centerY);
        ctx.arc(centerX, centerY, radius, startAngle, startAngle + angle);
        ctx.closePath();
        ctx.fill();
        sectores.push({ start: startAngle, end: startAngle + angle, color: '#ffc107', label: 'Medio (90–94%)', count: medio, percent: Math.round((medio/total)*100) });
        startAngle += angle;
    }
    
    // Bajo (Rojo)
    if (bajo > 0) {
        const angle = (bajo / total) * 2 * Math.PI;
        ctx.fillStyle = '#dc3545';
        ctx.beginPath();
        ctx.moveTo(centerX, centerY);
        ctx.arc(centerX, centerY, radius, startAngle, startAngle + angle);
        ctx.closePath();
        ctx.fill();
        sectores.push({ start: startAngle, end: startAngle + angle, color: '#dc3545', label: 'Bajo (<90%)', count: bajo, percent: Math.round((bajo/total)*100) });
    }
    
    // Leyenda
    ctx.font = '12px Arial';
    ctx.textAlign = 'left';
    
    ctx.fillStyle = '#28a745';
    ctx.fillRect(20, height - 60, 15, 15);
    ctx.fillStyle = '#333';
    ctx.fillText(`Alto (≥95%): ${alto}`, 40, height - 48);
    
    ctx.fillStyle = '#ffc107';
    ctx.fillRect(20, height - 40, 15, 15);
    ctx.fillStyle = '#333';
    ctx.fillText(`Medio (90-94%): ${medio}`, 40, height - 28);
    
    ctx.fillStyle = '#dc3545';
    ctx.fillRect(20, height - 20, 15, 15);
    ctx.fillStyle = '#333';
    ctx.fillText(`Bajo (<90%): ${bajo}`, 40, height - 8);

    // Listeners para tooltip del pastel
    canvas.onmousemove = (e) => {
        const rect = canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const dx = mx - centerX;
        const dy = my - centerY;
        const dist = Math.sqrt(dx*dx + dy*dy);
        if (dist > radius) { ocultarTooltipGrafica(); return; }
        let ang = Math.atan2(dy, dx);
        if (ang < 0) ang += 2*Math.PI;
        const sector = sectores.find(s => ang >= s.start && ang <= s.end);
        if (sector) {
            const html = `
                <div class="matriz-tooltip-row">
                    <div class="matriz-tooltip-icon">🧮</div>
                    <div class="matriz-tooltip-label">Categoría</div>
                    <div class="matriz-tooltip-value">${sector.label}</div>
                </div>
                <div class="matriz-tooltip-row">
                    <div class="matriz-tooltip-icon">🔢</div>
                    <div class="matriz-tooltip-label">Cantidad</div>
                    <div class="matriz-tooltip-value">${sector.count} / ${total}</div>
                </div>
                <div class="matriz-tooltip-row">
                    <div class="matriz-tooltip-icon">📈</div>
                    <div class="matriz-tooltip-label">Porcentaje</div>
                    <div class="matriz-tooltip-value">${sector.percent}%</div>
                </div>
            `;
            mostrarTooltipGrafica(html, e.clientX, e.clientY);
        } else {
            ocultarTooltipGrafica();
        }
    };
    canvas.onmouseleave = () => {
        ocultarTooltipGrafica();
    };
}

// Función para generar resumen estadístico
function generarResumenEstadistico() {
    const container = document.getElementById('resumenEstadistico');
    if (!container) return;
    
    // Recopilar todos los KPIs
    let kpis = [];
    
    const kpiDeEvaluacion = (evaluacion, entidadId, tipo) => {
        if (!evaluacion) return null;
        const evKpi2 = (evaluacion.modalidades && evaluacion.modalidades.kpi2)
            ? evaluacion.modalidades.kpi2
            : (evaluacion._kpi2 || null);
        if (evKpi2 && window.kpi2Utils && typeof window.kpi2Utils.calcularKPI2 === 'function') {
            const k2 = window.kpi2Utils.calcularKPI2(entidadId, tipo, evKpi2);
            if (typeof k2 === 'number') return Math.round(k2 * 100);
        }
        if (evaluacion.totalObtenido !== undefined && evaluacion.totalMaximo !== undefined) {
            return evaluacion.totalMaximo > 0
                ? Math.round((evaluacion.totalObtenido / evaluacion.totalMaximo) * 100) : 0;
        }
        return null;
    };

    // Sucursales
    if (window.sucursales) {
        window.sucursales.filter(s => s.activa).forEach(sucursal => {
            const kpi = kpiDeEvaluacion(
                window.evaluaciones?.sucursales?.[sucursal.id]?.[window.mesSeleccionado],
                sucursal.id, 'sucursal'
            );
            if (kpi !== null) kpis.push(kpi);
        });
    }

    // Franquicias
    if (window.franquicias) {
        window.franquicias.filter(f => f.activa).forEach(franquicia => {
            const kpi = kpiDeEvaluacion(
                window.evaluaciones?.franquicias?.[franquicia.id]?.[window.mesSeleccionado],
                franquicia.id, 'franquicia'
            );
            if (kpi !== null) kpis.push(kpi);
        });
    }
    
    if (kpis.length === 0) {
        container.innerHTML = '<p>No hay datos de evaluaciones para el período seleccionado.</p>';
        return;
    }
    
    // Calcular estadísticas
    const promedio = kpis.reduce((a, b) => a + b, 0) / kpis.length;
    const maximo = Math.max(...kpis);
    const minimo = Math.min(...kpis);
    const alto = kpis.filter(k => k >= 95).length;
    const medio = kpis.filter(k => k >= 90 && k < 95).length;
    const bajo = kpis.filter(k => k < 90).length;
    
    container.innerHTML = `
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 15px;">
            <div style="text-align: center; padding: 15px; background: #f8f9fa; border-radius: 8px;">
                <h4 style="margin: 0; color: #0077cc;">Promedio General</h4>
                <div style="font-size: 24px; font-weight: bold; color: #333;">${promedio.toFixed(1)}%</div>
            </div>
            <div style="text-align: center; padding: 15px; background: #f8f9fa; border-radius: 8px;">
                <h4 style="margin: 0; color: #28a745;">Mejor Rendimiento</h4>
                <div style="font-size: 24px; font-weight: bold; color: #333;">${maximo}%</div>
            </div>
            <div style="text-align: center; padding: 15px; background: #f8f9fa; border-radius: 8px;">
                <h4 style="margin: 0; color: #dc3545;">Menor Rendimiento</h4>
                <div style="font-size: 24px; font-weight: bold; color: #333;">${minimo}%</div>
            </div>
            <div style="text-align: center; padding: 15px; background: #f8f9fa; border-radius: 8px;">
                <h4 style="margin: 0; color: #6c757d;">Total Evaluadas</h4>
                <div style="font-size: 24px; font-weight: bold; color: #333;">${kpis.length}</div>
            </div>
        </div>
        
        <div style="margin-top: 15px; display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 15px;">
            <div style="text-align: center; padding: 10px; background: #d4edda; border-radius: 8px;">
                <strong style="color: #155724;">Alto Rendimiento</strong><br>
                <span style="font-size: 18px;">${alto} entidades (≥95%)</span>
            </div>
            <div style="text-align: center; padding: 10px; background: #fff3cd; border-radius: 8px;">
                <strong style="color: #856404;">Rendimiento Medio</strong><br>
                <span style="font-size: 18px;">${medio} entidades (90-94%)</span>
            </div>
            <div style="text-align: center; padding: 10px; background: #f8d7da; border-radius: 8px;">
                <strong style="color: #721c24;">Bajo Rendimiento</strong><br>
                <span style="font-size: 18px;">${bajo} entidades (<90%)</span>
            </div>
        </div>
    `;
}


// ====== Tooltips HTML reutilizables para gráficas (estilo matriz) ======
function obtenerTooltipGrafica() {
    if (!window.__tooltipGrafica) {
        const div = document.createElement('div');
        div.className = 'matriz-tooltip-bubble';
        div.style.position = 'fixed';
        div.style.display = 'none';
        div.style.pointerEvents = 'none';
        div.style.bottom = 'auto';
        div.style.transform = 'none';
        document.body.appendChild(div);
        window.__tooltipGrafica = div;
    }
    return window.__tooltipGrafica;
}

function mostrarTooltipGrafica(html, clientX, clientY) {
    const tt = obtenerTooltipGrafica();
    tt.innerHTML = html;
    tt.style.display = 'block';
    const offset = 12;
    let left = clientX + offset;
    let top = clientY + offset;
    // Evitar desbordes de viewport
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // Ancho/alto estimados tras setear HTML
    tt.style.left = '0px';
    tt.style.top = '0px';
    const rect = tt.getBoundingClientRect();
    if (left + rect.width > vw - 8) left = clientX - rect.width - offset;
    if (top + rect.height > vh - 8) top = clientY - rect.height - offset;
    tt.style.left = left + 'px';
    tt.style.top = top + 'px';
    tt.style.zIndex = 1000;
}

function ocultarTooltipGrafica() {
    const tt = obtenerTooltipGrafica();
    tt.style.display = 'none';
}
