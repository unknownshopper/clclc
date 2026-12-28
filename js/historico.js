function asegurarHistoricoCargado() {
    if (typeof renderHistorico === 'function') return Promise.resolve();
    if (window.__cargandoHistoricoPromise) return window.__cargandoHistoricoPromise;

    const bust = window.__historicoCacheBust || (window.__historicoCacheBust = Date.now());

    const cargarScript = (src) => new Promise((resolve, reject) => {
        try {
            const s = document.createElement('script');
            s.src = src;
            s.async = true;
            s.onload = () => resolve();
            s.onerror = () => reject(new Error('No se pudo cargar ' + src));
            document.head.appendChild(s);
        } catch (e) {
            reject(e);
        }
    });

    window.__cargandoHistoricoPromise = cargarScript(`data/historico.js?v=${bust}`)
        .catch((e) => {
            window.__cargandoHistoricoPromise = null;
            throw e;
        });

    return window.__cargandoHistoricoPromise;
}

function renderHistoricoFallback() {
    const container = document.getElementById('historico');
    if (!container) return;

    const corteFinKPI = (window.kpiCorte && window.kpiCorte.MES_KPI_FIN) ? window.kpiCorte.MES_KPI_FIN : '2026-05';

    const obtenerMesesUltimos = (n = 12) => {
        const meses = [];
        const ahora = new Date();
        for (let i = n - 1; i >= 0; i--) {
            const fecha = new Date(ahora.getFullYear(), ahora.getMonth() - i, 1);
            const año = fecha.getFullYear();
            const mes = (fecha.getMonth() + 1).toString().padStart(2, '0');
            meses.push(`${año}-${mes}`);
        }
        return meses;
    };

    const calcularKPIGlobalMesConFiltros = (mes) => {
        if (typeof obtenerEvaluacionesDelMes !== 'function') return { kpi: 0, count: 0 };
        if (typeof filtrarDatosPorRol !== 'function') return { kpi: 0, count: 0 };
        const todas = obtenerEvaluacionesDelMes(mes) || [];
        const filtradas = filtrarDatosPorRol(todas) || [];
        const count = filtradas.length;
        if (count === 0) return { kpi: 0, count: 0 };
        const sum = filtradas.reduce((acc, ev) => acc + ((ev.kpi || 0) * 100), 0);
        return { kpi: Math.round(sum / count), count };
    };

    const calcularKPI2GlobalMesConFiltros = (mes) => {
        if (typeof obtenerEvaluacionesDelMes !== 'function') return { kpi: 0, count: 0 };
        if (typeof filtrarDatosPorRol !== 'function') return { kpi: 0, count: 0 };
        const todas = obtenerEvaluacionesDelMes(mes) || [];
        const filtradas = filtrarDatosPorRol(todas) || [];
        const kpi2Utils = window.kpi2Utils || null;
        let sum = 0;
        let count = 0;
        filtradas.forEach(ev => {
            const evBase = ev.evaluacion || null;
            const evParaKPI2 = (evBase && evBase.modalidades && evBase.modalidades.kpi2)
                ? evBase.modalidades.kpi2
                : (evBase && evBase._kpi2 ? evBase._kpi2 : evBase);
            const kpi2 = (kpi2Utils && typeof kpi2Utils.calcularKPI2 === 'function')
                ? kpi2Utils.calcularKPI2(ev.entidadId, ev.tipo, evParaKPI2)
                : null;
            if (typeof kpi2 === 'number') {
                sum += (kpi2 * 100);
                count += 1;
            }
        });
        if (count === 0) return { kpi: 0, count: 0 };
        return { kpi: Math.round(sum / count), count };
    };

    const debeMostrarKPI = (mes) => {
        if (typeof window.debeMostrarKPI === 'function') return window.debeMostrarKPI(mes);
        const m = (mes || '').toString().trim();
        return !!m && m <= corteFinKPI;
    };

    const meses = obtenerMesesUltimos(12);
    const resultados = meses.map(m => {
        const r1 = debeMostrarKPI(m) ? calcularKPIGlobalMesConFiltros(m) : { kpi: null, count: 0 };
        const r2 = calcularKPI2GlobalMesConFiltros(m);
        return {
            mes: m,
            label: (typeof formatearMesLegible === 'function' ? formatearMesLegible(m) : m),
            res: r1,
            res2: r2
        };
    });

    const labelsC = resultados.map(r => r.label);
    const datosC1 = resultados.map(r => (r.res && r.res.count > 0 && typeof r.res.kpi === 'number' ? r.res.kpi : null));
    const datosC2 = resultados.map(r => (r.res2 && r.res2.count > 0 && typeof r.res2.kpi === 'number' ? r.res2.kpi : null));
    const countsC1 = resultados.map(r => (r.res && r.res.count > 0) ? r.res.count : 0);
    const countsC2 = resultados.map(r => (r.res2 && r.res2.count > 0) ? r.res2.count : 0);

    container.innerHTML = `
        <div style="margin-bottom: 20px;">
            <h2 style="color:#0077cc; text-align:center;">Histórico - Resultados Globales por Mes</h2>
            <p style="text-align:center; color:#666;">Comparación de KPI vs KPI2 (según permisos) de todas las entidades evaluadas</p>
        </div>
        <div style="margin-top: 18px; background: white; padding: 20px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
            <canvas id="graficoHistoricoComparacion" width="800" height="420" style="max-width:100%;"></canvas>
        </div>
    `;

    const canvasC = document.getElementById('graficoHistoricoComparacion');
    if (!canvasC) return;

    if (!labelsC.length) return;

    if (!window.Chart) return;

    const ctxC = canvasC.getContext('2d');
    const valoresC = [...datosC1, ...datosC2].filter(v => typeof v === 'number' && Number.isFinite(v));
    const minC = valoresC.length ? Math.min(...valoresC) : 0;
    const maxC = valoresC.length ? Math.max(...valoresC) : 100;
    const paddingC = 5;
    const yMinC = Math.max(0, Math.floor((minC - paddingC) / 5) * 5);
    const yMaxC = Math.min(100, Math.ceil((maxC + paddingC) / 5) * 5);

    new Chart(ctxC, {
        type: 'line',
        data: {
            labels: labelsC,
            datasets: [
                {
                    label: 'KPI Global (%)',
                    data: datosC1,
                    borderColor: '#0a84ff',
                    backgroundColor: 'rgba(10,132,255,0.08)',
                    pointBackgroundColor: '#0a84ff',
                    pointBorderColor: '#ffffff',
                    pointBorderWidth: 2,
                    pointRadius: 5,
                    pointHoverRadius: 8,
                    borderWidth: 3,
                    cubicInterpolationMode: 'monotone',
                    tension: 0.35,
                    fill: false,
                },
                {
                    label: 'KPI2 Global (%)',
                    data: datosC2,
                    borderColor: '#a855f7',
                    backgroundColor: 'rgba(168,85,247,0.08)',
                    pointBackgroundColor: '#a855f7',
                    pointBorderColor: '#ffffff',
                    pointBorderWidth: 2,
                    pointRadius: 5,
                    pointHoverRadius: 8,
                    borderWidth: 3,
                    cubicInterpolationMode: 'monotone',
                    tension: 0.35,
                    fill: false,
                },
                {
                    label: 'Meta 95%',
                    data: new Array(labelsC.length).fill(95),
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
                    labels: { color: '#2c3e50', usePointStyle: true, pointStyle: 'circle' }
                },
                tooltip: {
                    mode: 'index',
                    intersect: false,
                    callbacks: {
                        title: (items) => items[0]?.label || '',
                        label: (c) => {
                            const idx = c.dataIndex;
                            const val = c.parsed.y;
                            const cnt = c.datasetIndex === 0 ? countsC1[idx] : countsC2[idx];
                            return ` ${val}%  ·  ${cnt} evals`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: { color: '#6b7280' }
                },
                y: {
                    min: yMinC,
                    max: yMaxC,
                    grid: { color: 'rgba(0,0,0,0.06)' },
                    ticks: { color: '#6b7280', callback: (v) => v + '%' }
                }
            },
            interaction: { mode: 'nearest', intersect: false },
            animation: { duration: 800, easing: 'easeOutQuart' }
        }
    });
}
