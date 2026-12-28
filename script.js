// Función para cambiar vista
function cambiarVista(vista) {
    try {
        const rol = (window.usuarioActual && window.usuarioActual.rol) ? String(window.usuarioActual.rol).toLowerCase() : '';
        if (rol === 'franquicias' && vista === 'evaluaciones') {
            vista = 'franquicias';
        }
        if (vista === 'ponderancias' && rol !== 'admin') {
            vista = 'dashboard';
        }
    } catch (e) {}

    // Actualizar botones de navegación
    document.querySelectorAll('.tab-btn').forEach(button => {
        button.classList.remove('active');
    });
    document.querySelector(`[data-section="${vista}"]`)?.classList.add('active');

    try {
        const mainEl = document.querySelector('main');
        if (mainEl) {
            if (vista === 'matriz' || vista === 'ponderancias') {
                mainEl.classList.add('matriz-fullwidth');
            } else {
                mainEl.classList.remove('matriz-fullwidth');
            }
        }
    } catch (e) {}
    
    // Ocultar todas las secciones
    document.querySelectorAll('.tab-section').forEach(seccion => {
        seccion.style.display = 'none';
    });
    
    // Mostrar sección seleccionada
    const seccionActiva = document.getElementById(vista);
    if (seccionActiva) {
        seccionActiva.style.display = 'block';
    }

    try {
        moverSelectorMesAGlobal();
    } catch (e) {
        console.warn('No se pudo mover el selector de mes:', e);
    }
    
    window.vistaActual = vista;
    
    // Renderizar contenido según la vista
    switch(vista) {
        case 'dashboard':
            renderDashboard();
            break;
        case 'ponderancias':
            if (typeof renderPonderancias === 'function') {
                renderPonderancias();
            }
            break;
        case 'evaluaciones':
            renderEvaluaciones();
            break;
        case 'franquicias':
            renderEvaluacionesFranquicias();
            break;
        case 'matriz':
            renderMatriz();
            break;
        case 'graficas':
            renderGraficas();
            break;
        case 'historico':
            asegurarHistoricoCargado()
                .then(() => {
                    if (typeof renderHistorico === 'function') {
                        renderHistorico();
                    } else {
                        try {
                            renderHistoricoFallback();
                        } catch (e) {
                            console.warn('renderHistorico no está disponible. Asegúrate de incluir data/historico.js.');
                        }
                    }
                })
                .catch((e) => {
                    console.warn('No se pudo cargar el módulo histórico:', e);
                    try {
                        renderHistoricoFallback();
                    } catch (e2) {}
                });
            break;
        case 'competencia':
            renderCompetencia();
            if (typeof cargarCompetenciaPublicada === 'function') {
                cargarCompetenciaPublicada();
            }
            if (window.firebaseDB && typeof window.firebaseDB.cargarEvaluaciones === 'function') {
                window.firebaseDB.cargarEvaluaciones(window.mesSeleccionado)
                    .then(evaluacionesFirebase => {
                        if (typeof integrarDatosFirebase === 'function') {
                            integrarDatosFirebase(evaluacionesFirebase);
                        }
                        if (typeof renderCompetencia === 'function') {
                            renderCompetencia();
                        }
                    })
                    .catch(e => console.warn('No se pudieron recargar evaluaciones de competencia:', e));
            }
            break;
    }
}

function moverSelectorMesAGlobal() {
    const host = document.getElementById('mesSelectorGlobalHost');
    const selector = document.getElementById('mes-selector');
    if (!host || !selector) return;

    const contenedor = selector.closest('.mes-selector-container');
    if (!contenedor) return;

    // Evitar trabajo si ya está en el host
    if (contenedor.parentElement === host) return;

    host.appendChild(contenedor);
}

function moverSelectorMesASeccion(vista) {
    const selector = document.getElementById('mes-selector');
    if (!selector) return;

    const contenedorActual = selector.closest('.mes-selector-container');
    if (!contenedorActual) return;

    const host = document.querySelector(`#${vista} [data-mes-selector-host="${vista}"]`);
    if (!host) return;

    if (contenedorActual === host) return;

    // Mover todo el contenedor para conservar label y estilos
    host.replaceWith(contenedorActual);
    contenedorActual.setAttribute('data-mes-selector-host', vista);
}

function formatearFechaHoraCorta(valor) {
    try {
        if (!valor) return '—';

        let d = null;
        if (valor instanceof Date) {
            d = valor;
        } else if (typeof valor === 'string') {
            const parsed = new Date(valor);
            if (!isNaN(parsed.getTime())) d = parsed;
        } else if (typeof valor === 'number') {
            // Asumir milisegundos (Date.now())
            const parsed = new Date(valor);
            if (!isNaN(parsed.getTime())) d = parsed;
        } else if (typeof valor === 'object') {
            if (typeof valor.toDate === 'function') {
                const parsed = valor.toDate();
                if (parsed instanceof Date && !isNaN(parsed.getTime())) d = parsed;
            } else if (typeof valor.seconds === 'number') {
                const parsed = new Date(valor.seconds * 1000);
                if (!isNaN(parsed.getTime())) d = parsed;
            }
        }

        if (!d) return String(valor);

        const pad2 = (n) => String(n).padStart(2, '0');
        const dd = pad2(d.getDate());
        const mm = pad2(d.getMonth() + 1);
        const yy = pad2(d.getFullYear() % 100);
        const HH = pad2(d.getHours());
        const MM = pad2(d.getMinutes());
        return `${dd}/${mm}/${yy} ${HH}:${MM}`;
    } catch (e) {
        return String(valor);
    }
}

function aplicarCompatibilidadExistencia() {
    try {
        const MES_EXISTENCIA_DESDE = '2026-03';
        const PARAM_ID = 'existencia';
        const PESO = 5;
        const penalizar = new Set(['altabrisa', 'pista']);
        const tipos = ['sucursales', 'franquicias', 'competencia'];

        if (!window.evaluaciones) return;

        tipos.forEach(tipoEntidad => {
            const mapa = window.evaluaciones[tipoEntidad];
            if (!mapa) return;
            Object.keys(mapa).forEach(entidadId => {
                const porMes = mapa[entidadId];
                if (!porMes) return;
                Object.keys(porMes).forEach(mes => {
                    if (!mes || mes < MES_EXISTENCIA_DESDE) return;
                    const ev = porMes[mes];
                    if (!ev) return;

                    if (ev.__existenciaPatched) return;
                    if (!ev.parametros) ev.parametros = {};

                    if (ev.parametros[PARAM_ID] === undefined) {
                        ev.parametros[PARAM_ID] = penalizar.has(entidadId) ? 0 : PESO;
                    }

                    ev.__existenciaPatched = true;
                });
            });
        });
    } catch (e) {
        console.warn('Compatibilidad Existencia falló:', e);
    }
}


// Inicialización cuando se carga el DOM
document.addEventListener('DOMContentLoaded', async function() {
    console.log('Iniciando aplicación...');
    
    // Establecer mes actual como predeterminado para el dashboard
    window.mesSeleccionado = typeof obtenerMesActual === 'function' ? obtenerMesActual() : obtenerMesAnterior();

    let ultimoMesConDatos = null;
    
    // Inicializar estructura de evaluaciones si no existe
    if (!window.evaluaciones) {
        window.evaluaciones = { sucursales: {}, franquicias: {}, competencia: {} };
    }
    
    // Cargar evaluaciones desde Firebase primero
    if (window.firebaseDB) {
        try {
            console.log('Cargando evaluaciones desde Firebase...');
            const evaluacionesFirebase = await window.firebaseDB.cargarEvaluaciones();
            console.log('Evaluaciones cargadas desde Firebase exitosamente');
            
            // Integrar datos de Firebase en estructura local
            integrarDatosFirebase(evaluacionesFirebase);

            try {
                aplicarCompatibilidadExistencia();
            } catch (e) {}
            
            // DEBUG: Mostrar qué meses tienen datos reales
            console.log('=== DEBUG: MESES CON DATOS REALES ===');
            const mesesConDatos = new Set();
            
            // Revisar sucursales
            if (window.evaluaciones.sucursales) {
                Object.keys(window.evaluaciones.sucursales).forEach(sucursalId => {
                    Object.keys(window.evaluaciones.sucursales[sucursalId]).forEach(mes => {
                        mesesConDatos.add(mes);
                    });
                });
            }
            
            // Revisar franquicias
            if (window.evaluaciones.franquicias) {
                Object.keys(window.evaluaciones.franquicias).forEach(franquiciaId => {
                    Object.keys(window.evaluaciones.franquicias[franquiciaId]).forEach(mes => {
                        mesesConDatos.add(mes);
                    });
                });
            }
            
            const mesesOrdenados = Array.from(mesesConDatos).sort();
            ultimoMesConDatos = mesesOrdenados.length > 0 ? mesesOrdenados[mesesOrdenados.length - 1] : null;
            console.log('Meses con datos reales en Firebase:', mesesOrdenados);
            console.log('Mes seleccionado actualmente:', window.mesSeleccionado);
            
        } catch (error) {
            console.error('Error cargando desde Firebase:', error);
        }
    }
    
    // Si el mes en curso no tiene evaluaciones pero sí hay datos en otros meses, caer al último mes con datos
    const evaluacionesExistentes = obtenerEvaluacionesDelMes(window.mesSeleccionado);
    if (evaluacionesExistentes.length === 0 && ultimoMesConDatos) {
        console.log(`Mes ${window.mesSeleccionado} sin datos. Cambiando automáticamente al último mes con datos: ${ultimoMesConDatos}`);
        window.mesSeleccionado = ultimoMesConDatos;
    }

    // Generar datos de muestra solo si no hay datos en ningún mes y la función existe
    const evaluacionesTrasFallback = obtenerEvaluacionesDelMes(window.mesSeleccionado);
    if (evaluacionesTrasFallback.length === 0) {
        console.log('No hay evaluaciones para el mes seleccionado.');
        if (typeof generarDatosEjemplo === 'function') {
            console.log('Generando datos de muestra...');
            generarDatosEjemplo();
        }
    } else {
        console.log(`Encontradas ${evaluacionesTrasFallback.length} evaluaciones existentes para ${window.mesSeleccionado}`);
    }
    
    // Poblar selector de mes
    poblarSelectorMes();
    
    // Configurar navegación
    configurarNavegacion();
    
    // Verificar autenticación
    const autenticado = verificarAutenticacion();
    
    if (autenticado) {
        // Si está autenticado, mostrar dashboard y asegurar selector en mes actual
        cambiarVista('dashboard');
        // aplicarRestriccionesPorRol();
        console.log(`Sistema inicializado para usuario: ${usuarioActual.nombre} (${usuarioActual.rol})`);
    } else {
        // Si no está autenticado, solo mostrar login
        console.log('Usuario no autenticado, mostrando login');
    }
});

// Función para configurar la navegación
function configurarNavegacion() {
    document.querySelectorAll('.tab-btn').forEach(button => {
        button.addEventListener('click', function() {
            const vista = this.getAttribute('data-section');
            cambiarVista(vista);
        });
    });
    console.log('Navegación configurada');
}

// Función para actualizar el dashboard
function actualizarDashboard() {
    if (!window.mesSeleccionado) {
        console.error('No hay mes seleccionado');
        return;
    }
    
    console.log('Actualizando dashboard para mes:', window.mesSeleccionado);
    
    // Obtener evaluaciones del mes y aplicar filtro por rol
    const todasLasEvaluaciones = obtenerEvaluacionesDelMes(window.mesSeleccionado);
    const evaluacionesFiltradas = filtrarDatosPorRol(todasLasEvaluaciones);
    
    console.log(`Evaluaciones totales: ${todasLasEvaluaciones.length}, Filtradas por rol: ${evaluacionesFiltradas.length}`);
    
    // Calcular estadísticas basadas en datos filtrados
    const stats = calcularEstadisticas(evaluacionesFiltradas);
    
    // Actualizar tarjetas de estadísticas
    actualizarTarjetasEstadisticas(stats);
    
    // Actualizar tabla de ranking
    actualizarTablaRanking(evaluacionesFiltradas);
    
    // Actualizar distribución de rendimiento
    actualizarDistribucionRendimiento(evaluacionesFiltradas);
    
    console.log('Dashboard actualizado con restricciones de rol:', usuarioActual?.rol);
}
