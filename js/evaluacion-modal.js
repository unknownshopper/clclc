function abrirModalNuevaEvaluacion() {
    const modal = document.getElementById('modal-nueva-evaluacion');
    const selectEntidad = document.getElementById('select-entidad-evaluacion');
    const parametrosContainer = document.getElementById('parametros-evaluacion-container');
    const totalPuntosDiv = document.getElementById('total-puntos-evaluacion');
    const btnGuardar = document.getElementById('btn-guardar-evaluacion');
    
    if (!modal || !selectEntidad) {
        console.error('Modal o elementos no encontrados');
        return;
    }
    
    // Limpiar contenido previo
    selectEntidad.innerHTML = '<option value="">Selecciona una opción</option>';
    parametrosContainer.innerHTML = '';
    totalPuntosDiv.textContent = 'Total de puntos: 0';
    btnGuardar.style.display = 'none';
    
    // Poblar selector con sucursales y franquicias
    if (window.sucursales) {
        window.sucursales.filter(s => s.activa).forEach(sucursal => {
            const option = document.createElement('option');
            option.value = `sucursal-${sucursal.id}`;
            option.textContent = `${sucursal.nombre} (Sucursal)`;
            selectEntidad.appendChild(option);
        });
    }
    
    if (window.franquicias) {
        window.franquicias.filter(f => f.activa).forEach(franquicia => {
            const option = document.createElement('option');
            option.value = `franquicia-${franquicia.id}`;
            option.textContent = `${franquicia.nombre} (Franquicia)`;
            selectEntidad.appendChild(option);
        });
    }
    
    // Event listener para cambio de entidad
    selectEntidad.addEventListener('change', function() {
        cargarParametrosEvaluacion(this.value);
    });
    
    // Mostrar modal
    modal.style.display = 'flex';
    
    // Por default, capturamos en KPI2 (KPI legacy se mantiene para lectura/auditoría)
    window.modoEdicion = { activo: false, modalidad: 'kpi2' };
}

// Cambio de modelo evaluado (selector + checkbox "incluye Móvil"):
// recalcula la lista de parámetros y las ponderaciones mostradas.
function cambiarModeloEvaluacion() {
    const sel = document.getElementById('select-modelo-evaluacion');
    const chk = document.getElementById('chk-eval-movil');
    const principal = (sel && sel.value) || 'Cafetería';
    const ms = [principal];
    if (chk && chk.checked && principal !== 'Móvil' && !ms.includes('Móvil')) ms.push('Móvil');
    window.__evalModelos = ms;
    const wrapChk = document.getElementById('eval-movil-wrap');
    if (wrapChk) wrapChk.style.display = (principal === 'Móvil') ? 'none' : 'flex';
    const ent = document.getElementById('select-entidad-evaluacion');
    if (ent && ent.value) cargarParametrosEvaluacion(ent.value);
}

// Función para cargar parámetros según la entidad seleccionada
function cargarParametrosEvaluacion(entidadValue) {
    const parametrosContainer = document.getElementById('parametros-evaluacion-container');
    const totalPuntosDiv = document.getElementById('total-puntos-evaluacion');
    const btnGuardar = document.getElementById('btn-guardar-evaluacion');
    
    if (!entidadValue) {
        parametrosContainer.innerHTML = '';
        totalPuntosDiv.textContent = 'Total de puntos: 0';
        btnGuardar.style.display = 'none';
        return;
    }
    
    // Extraer tipo y ID de la entidad (corregir para IDs con guiones)
    const firstDashIndex = entidadValue.indexOf('-');
    const tipo = entidadValue.substring(0, firstDashIndex);
    const entidadId = entidadValue.substring(firstDashIndex + 1);
    
    console.log(`Cargando parámetros para ${tipo}: ${entidadId}`);

    // === Modelo evaluado (queda guardado en el doc KPI2) ===
    // Por defecto los modelos de la entidad; en edición, los guardados en la eval.
    const selModelo = document.getElementById('select-modelo-evaluacion');
    const chkMovil = document.getElementById('chk-eval-movil');
    const wrapModelo = document.getElementById('eval-modelo-wrap');
    const wrapChkMovil = document.getElementById('eval-movil-wrap');
    if (window.__evalModelosEntidad !== entidadValue) {
        window.__evalModelosEntidad = entidadValue;
        const guardados = (window.modoEdicion && window.modoEdicion.activo && Array.isArray(window.modoEdicion.modelosPrecarga))
            ? window.modoEdicion.modelosPrecarga
            : null;
        window.__evalModelos = (guardados && window.normalizarModelos(guardados).length)
            ? window.normalizarModelos(guardados)
            : (window.getModelosEntidad ? window.getModelosEntidad(entidadId, tipo) : []);
        if (selModelo && window.__evalModelos[0]) selModelo.value = window.__evalModelos[0];
        if (chkMovil) chkMovil.checked = window.__evalModelos.length > 1 && window.__evalModelos.includes('Móvil');
    }
    const modelosEval = (Array.isArray(window.__evalModelos) && window.__evalModelos.length)
        ? window.__evalModelos
        : (window.getModelosEntidad ? window.getModelosEntidad(entidadId, tipo) : []);
    if (wrapModelo) wrapModelo.style.display = 'block';
    if (wrapChkMovil && selModelo) wrapChkMovil.style.display = (selModelo.value === 'Móvil') ? 'none' : 'flex';

    // Obtener parámetros aplicables - SOLUCIÓN SIMPLE Y CORRECTA
    let parametrosAplicables;
    
    // Usar TODOS los parámetros para ambos tipos (sucursales y franquicias)
    // Las exclusiones se encargarán de filtrar los que no aplican
    parametrosAplicables = window.parametros.slice(); // Copia de todos los parámetros

    // Filtrar por vigencia de parámetros (p.ej. parámetros nuevos desde cierto mes)
    try {
        const mes = window.mesSeleccionado;
        parametrosAplicables = parametrosAplicables.filter(p => {
            if (!p) return false;
            // En edición KPI2 permitimos mostrar parámetros soloKPI2 aunque el mes sea anterior,
            // para poder capturarlos sin dejar el modal incompleto.
            const modEdicion = (window.modoEdicion && window.modoEdicion.activo && window.modoEdicion.modalidad)
                ? String(window.modoEdicion.modalidad).toLowerCase().trim()
                : 'kpi';
            if (modEdicion === 'kpi2' && p.soloKPI2 && (!p.vigenteDesde || !mes || mes >= p.vigenteDesde)) return true;
            return (typeof window.parametroVigenteEnMes === 'function')
                ? window.parametroVigenteEnMes(p, mes)
                : (!p.vigenteDesde || (!!mes && mes >= p.vigenteDesde));
        });
    } catch (e) {}

    console.log(`Usando todos los parámetros para ${tipo}: ${entidadId} (${parametrosAplicables.length} parámetros)`);
    
    console.log('Lista de parámetros antes de exclusiones:', parametrosAplicables.map(p => p.nombre));
    
    // Verificar si existen las exclusiones
    console.log('Verificando exclusiones...');
    console.log('window.parametrosExcluidosPorSucursal existe:', !!window.parametrosExcluidosPorSucursal);
    console.log('window.parametrosExcluidosPorFranquicia existe:', !!window.parametrosExcluidosPorFranquicia);
    
    // Regla única de aplicabilidad (compartida con Matriz y KPI2): aplica si no
    // está excluido y pasa parametroAplicaAEntidad. Con override de Firestore
    // (configuracion/ponderanciasKPI2) la lista de excluidos ES la aplicabilidad.
    const excluidosIds = (typeof obtenerIdsParametrosExcluidos === 'function')
        ? obtenerIdsParametrosExcluidos(entidadId, tipo)
        : [];
    const parametrosAntesDelFiltro = parametrosAplicables.length;
    parametrosAplicables = parametrosAplicables.filter(p => {
        const idN = String(p.id || '').toLowerCase().replace(/[-_]/g, '');
        if (excluidosIds.includes(idN)) return false;
        if (typeof parametroAplicaAEntidad === 'function' && !parametroAplicaAEntidad(p, tipo, entidadId, modelosEval)) return false;
        return true;
    });
    console.log(`Parámetros filtrados para ${tipo} ${entidadId}: ${parametrosAntesDelFiltro} -> ${parametrosAplicables.length}`);
    
    const modalidadForm = (window.modoEdicion && window.modoEdicion.modalidad)
        ? String(window.modoEdicion.modalidad).toLowerCase().trim()
        : 'kpi';

    // Generar formulario de parámetros
    let html = '<div style="max-height: 400px; overflow-y: auto; margin: 10px 0;">';
    
    // Agregar botón "Seleccionar Todo" al inicio
    html += `
        <div style="margin-bottom: 15px; padding: 10px; background: #f0f8ff; border: 1px solid #0077cc; border-radius: 5px; text-align: center; position: relative; cursor: help;" 
               title="Marcar/desmarcar todos los parámetros">
            <button id="btn-seleccionar-todo" onclick="toggleSeleccionarTodo()" 
                    style="background: #0077cc; color: white; border: none; padding: 8px 16px; border-radius: 4px; cursor: pointer; font-weight: bold;">
                ↺ Reset (Todo cumple)
            </button>
            <span style="margin-left: 10px; font-size: 12px; color: #666;">
                Restablece todos los parámetros como "Cumple"
            </span>
        </div>
    `;
    
    // Agrupar por categoría
    const categorias = {};
    parametrosAplicables.forEach(param => {
        if (!categorias[param.categoriaId]) {
            categorias[param.categoriaId] = [];
        }
        categorias[param.categoriaId].push(param);
    });
    
    let numeroParametro = 1;
    
    // Ordenar categorías por suma de ponderancias (desc)
    const categoriaIdsOrdenadas = Object.keys(categorias).sort((a, b) => {
        const sumA = (categorias[a] || []).reduce((acc, p) => acc + (Number(p.peso) || 0), 0);
        const sumB = (categorias[b] || []).reduce((acc, p) => acc + (Number(p.peso) || 0), 0);
        if (sumB !== sumA) return sumB - sumA;
        return getCategoriaName(a).localeCompare(getCategoriaName(b));
    });

    categoriaIdsOrdenadas.forEach(categoriaId => {
        const categoria = (categorias[categoriaId] || []).slice();
        const nombreCategoria = getCategoriaName(categoriaId);

        // Ordenar parámetros dentro de cada categoría por ponderancia desc
        categoria.sort((p1, p2) => {
            const w1 = Number(p1.peso) || 0;
            const w2 = Number(p2.peso) || 0;
            if (w2 !== w1) return w2 - w1;
            return (p1.nombre || '').localeCompare(p2.nombre || '');
        });
        
        html += `
            <div style="margin-bottom: 20px; border: 1px solid #ddd; border-radius: 5px; padding: 10px;">
                <h4 style="margin: 0; color: #0077cc; border-bottom: 1px solid #eee; padding-bottom: 5px;">
                    ${nombreCategoria} (${categoria.length} parámetros)
                </h4>
        `;
        
        categoria.forEach(param => {
            const pesoMostrar = (modalidadForm === 'kpi2' && window.kpi2Utils && typeof window.kpi2Utils.getPesoKPI2Param === 'function')
                ? window.kpi2Utils.getPesoKPI2Param(param, entidadId, tipo, window.mesSeleccionado, modelosEval)
                : param.peso;
            html += `
                <div style="margin-bottom: 10px; display: flex; justify-content: space-between; align-items: center; padding: 8px; background: #f9f9f9; border-radius: 4px;">
                    <div style="flex: 1; display: flex; align-items: center;">
                        <span style="background: #0077cc; color: white; border-radius: 50%; width: 24px; height: 24px; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: bold; margin-right: 10px;">
                            ${numeroParametro}
                        </span>
                        <div>
                            <strong>${param.nombre}</strong>
                            <div style="font-size: 12px; color: #666;">${param.descripcion}</div>
                        </div>
                    </div>
                    <div style="margin-left: 10px; display: flex; align-items: center;">
                        <input type="checkbox" 
                               id="param-${param.id}" 
                               data-peso="${param.peso}"
                               style="width: 18px; height: 18px; margin-right: 8px; cursor: pointer;"
                               onchange="actualizarTotalPuntos(); actualizarObservacionParametro('${param.id}')">
                        <span style="font-size: 14px; color: #0077cc; font-weight: bold;">${pesoMostrar} pts</span>
                    </div>
                </div>
                ${(modalidadForm === 'kpi2') ? `
                <div id="obs-wrap-${param.id}" style="margin: -6px 0 10px 34px; display:none;">
                    <textarea id="obs-${param.id}" rows="2" placeholder="Observación" style="width: calc(100% - 10px); padding: 8px; border: 1px solid #ddd; border-radius: 6px; resize: vertical;" disabled></textarea>
                </div>
                ` : ''}
            `;
            numeroParametro++;
        });
        
        html += '</div>';
    });
    
    html += '</div>';
    
    parametrosContainer.innerHTML = html;

    if (!window.modoEdicion || !window.modoEdicion.activo) {
        const checkboxes = document.querySelectorAll('#parametros-evaluacion-container input[type="checkbox"]');
        checkboxes.forEach(checkbox => {
            checkbox.checked = true;
        });
    }
    
    // Calcular total inicial
    actualizarTotalPuntos();

    // Si estamos editando (KPI/KPI2), aplicar precarga después de que el DOM ya tiene los checkboxes.
    // Evita problemas de timing con setTimeout y asegura que KPI2 abra con sus parámetros actuales.
    try {
        if (window.modoEdicion && window.modoEdicion.activo && window.modoEdicion.parametrosPrecarga) {
            precargarValoresEvaluacion(window.modoEdicion.parametrosPrecarga);
            window.modoEdicion.parametrosPrecarga = null;
        }
    } catch (e) {}

    // Sincronizar visibilidad de observaciones DESPUÉS de precargar, para que solo aparezcan
    // en parámetros desmarcados (No cumple).
    try {
        if (modalidadForm === 'kpi2') {
            const checkboxes = document.querySelectorAll('#parametros-evaluacion-container input[type="checkbox"]');
            checkboxes.forEach(checkbox => {
                const paramId = checkbox.id.replace('param-', '');
                actualizarObservacionParametro(paramId);
            });

            // Precargar texto de observaciones ya guardadas (solo para no cumple)
            const obsPrecarga = (window.modoEdicion && window.modoEdicion.activo && window.modoEdicion.observacionesPrecarga && typeof window.modoEdicion.observacionesPrecarga === 'object')
                ? window.modoEdicion.observacionesPrecarga
                : null;
            if (obsPrecarga) {
                checkboxes.forEach(checkbox => {
                    const paramId = checkbox.id.replace('param-', '');
                    if (checkbox.checked) return;
                    const input = document.getElementById(`obs-${paramId}`);
                    if (!input) return;
                    const t = obsPrecarga[paramId];
                    if (typeof t === 'string' && t.trim()) {
                        input.value = t;
                    }
                });
            }
        }
    } catch (e) {}
    
    // Mostrar botón guardar
    btnGuardar.style.display = 'block';
    btnGuardar.onclick = () => guardarEvaluacion(entidadValue);
}

// Función para obtener nombre de categoría
function getCategoriaName(categoriaId) {
    const categorias = {
        'experiencia_servicio': 'Experiencia y servicio al cliente',
        'producto_calidad': 'Producto y calidad',
        'desempeno_comercial': 'Desempeño comercial',
        'operacion_orden': 'Operación, orden e imagen',
        // IDs anteriores (por si persisten en datos viejos)
        'bienvenida': 'Experiencia y servicio al cliente',
        'producto_ventas': 'Desempeño comercial',
        'atencion_mesa': 'Experiencia y servicio al cliente',
        'tiempos': 'Experiencia y servicio al cliente',
        'personal': 'Experiencia y servicio al cliente',
        'presentacion_producto': 'Producto y calidad',
        'exteriores': 'Operación, orden e imagen',
        'interiores': 'Operación, orden e imagen'
    };
    return categorias[categoriaId] || categoriaId;
}

// Función para actualizar total de puntos
function actualizarTotalPuntos() {
    const totalPuntosDiv = document.getElementById('total-puntos-evaluacion');
    const checkboxes = document.querySelectorAll('#parametros-evaluacion-container input[type="checkbox"]');

    let totalObtenido = 0;
    let totalMaximo = 0;

    // En captura KPI2 el total se muestra en la escala KPI2 (ponderaciones por modelo),
    // igual que el KPI que se calculará al guardar.
    const esKPI2 = !!(window.modoEdicion && String(window.modoEdicion.modalidad).toLowerCase() === 'kpi2')
        && window.kpi2Utils && typeof window.kpi2Utils.getPesoKPI2 === 'function';
    let modelosEval = null;
    let evalTipo = null, evalEntidadId = null;
    if (esKPI2) {
        const entidadValue = (document.getElementById('select-entidad-evaluacion') || {}).value || '';
        const di = entidadValue.indexOf('-');
        if (di > 0) {
            evalTipo = entidadValue.substring(0, di);
            evalEntidadId = entidadValue.substring(di + 1);
        }
        modelosEval = (Array.isArray(window.__evalModelos) && window.__evalModelos.length)
            ? window.__evalModelos
            : (window.getModelosEntidad && evalEntidadId ? window.getModelosEntidad(evalEntidadId, evalTipo) : null);
    }

    checkboxes.forEach(checkbox => {
        const pesoRaw = Number(checkbox.getAttribute('data-peso'));
        const pesoBase = Number.isFinite(pesoRaw) ? pesoRaw : 0;
        const paramId = checkbox.id.replace('param-', '');
        const paramObj = (window.parametros || []).find(p => p.id === paramId);
        const peso = esKPI2
            ? (typeof window.kpi2Utils.getPesoKPI2Param === 'function' && paramObj
                ? window.kpi2Utils.getPesoKPI2Param(paramObj, evalEntidadId, evalTipo, window.mesSeleccionado, modelosEval)
                : window.kpi2Utils.getPesoKPI2(paramId, pesoBase, window.kpi2Utils.getModeloEntidad(evalEntidadId, evalTipo), window.mesSeleccionado))
            : pesoBase;
        if (checkbox.checked) {
            totalObtenido += peso;
        }
        totalMaximo += peso;
    });
    
    const porcentaje = totalMaximo > 0 ? Math.round((totalObtenido / totalMaximo) * 100) : 0;
    
    totalPuntosDiv.innerHTML = `
        <strong>Total de puntos: ${totalObtenido}/${totalMaximo} (${porcentaje}%)</strong>
    `;
}

function actualizarObservacionParametro(paramId) {
    try {
        const checkbox = document.getElementById(`param-${paramId}`);
        const wrap = document.getElementById(`obs-wrap-${paramId}`);
        const input = document.getElementById(`obs-${paramId}`);
        if (!checkbox || !wrap || !input) return;

        if (!checkbox.checked) {
            wrap.style.display = 'block';
            input.disabled = false;
        } else {
            input.value = '';
            input.disabled = true;
            wrap.style.display = 'none';
        }
    } catch (e) {}
}

// Función para guardar evaluación
async function guardarEvaluacion(entidadValue) {
    // Extraer tipo y ID de la entidad (corregir para IDs con guiones)
    const firstDashIndex = entidadValue.indexOf('-');
    const tipo = entidadValue.substring(0, firstDashIndex);
    const entidadId = entidadValue.substring(firstDashIndex + 1);
    
    const checkboxes = document.querySelectorAll('#parametros-evaluacion-container input[type="checkbox"]');
    
    const evaluacion = {};
    let totalObtenido = 0;
    let totalMaximo = 0;

    const observaciones = {};
    
    checkboxes.forEach(checkbox => {
        const paramId = checkbox.id.replace('param-', '');
        const pesoRaw = Number(checkbox.getAttribute('data-peso'));
        const peso = Number.isFinite(pesoRaw) ? pesoRaw : 0;
        evaluacion[paramId] = checkbox.checked ? peso : 0;

        if (!checkbox.checked) {
            const obs = document.getElementById(`obs-${paramId}`);
            const texto = (obs && typeof obs.value === 'string') ? obs.value.trim() : '';
            if (texto) {
                observaciones[paramId] = texto;
            }
        }
        
        if (checkbox.checked) {
            totalObtenido += peso;
        }
        totalMaximo += peso;
    });
    
    // Calcular KPI
    const kpi = totalMaximo > 0 ? (totalObtenido / totalMaximo) : 0;

    const modalidadEdicion = (window.modoEdicion && window.modoEdicion.modalidad)
        ? String(window.modoEdicion.modalidad).toLowerCase().trim()
        : 'kpi';
    
    // Obtener información de la entidad
    const entidadInfo = tipo === 'sucursal' ? 
        window.sucursales.find(s => s.id === entidadId)
        : window.franquicias.find(f => f.id === entidadId);
    
    // Estructura de datos para Firebase
    // Modelos con que se evalúa (p.ej. ['Cafetería','Móvil'] en combinadas):
    // quedan guardados para que el KPI2 pese con esos modelos aunque el
    // catálogo de la entidad cambie después.
    const modelosEval = (Array.isArray(window.__evalModelos) && window.__evalModelos.length)
        ? window.__evalModelos.slice()
        : (window.getModelosEntidad ? window.getModelosEntidad(entidadId, tipo) : []);

    const evaluacionData = {
        modalidad: modalidadEdicion,
        tipo: tipo,
        entidadId: entidadId,
        entidadNombre: entidadInfo?.nombre || 'Desconocido',
        mes: window.mesSeleccionado,
        ...(modalidadEdicion === 'kpi2' && modelosEval.length ? { modelos: modelosEval } : {}),
        parametros: evaluacion,
        ...(modalidadEdicion === 'kpi2' ? { observaciones } : {}),
        totalObtenido: totalObtenido,
        totalMaximo: totalMaximo,
        kpi: kpi,
        estado: (kpi * 100) >= 95 ? 'Excelente' : (kpi * 100) >= 90 ? 'Bueno' : 'Necesita mejora',
        estadoPublicacion: 'borrador',
        fechaPublicacion: null
    };

    // Para evaluaciones KPI2, los totales y el KPI se guardan en escala KPI2
    // (ponderaciones por modelo) para que lo almacenado cuadre con lo mostrado.
    if (modalidadEdicion === 'kpi2' && window.kpi2Utils && typeof window.kpi2Utils.calcularDetalleKPI2 === 'function') {
        const detalleKPI2 = window.kpi2Utils.calcularDetalleKPI2(entidadId, tipo, {
            mes: window.mesSeleccionado,
            modelos: modelosEval,
            parametros: evaluacion
        });
        if (detalleKPI2 && typeof detalleKPI2.kpi === 'number') {
            evaluacionData.totalObtenido = detalleKPI2.totalObt;
            evaluacionData.totalMaximo = detalleKPI2.totalMax;
            evaluacionData.kpi = detalleKPI2.kpi;
            evaluacionData.estado = (detalleKPI2.kpi * 100) >= 95 ? 'Excelente' : (detalleKPI2.kpi * 100) >= 90 ? 'Bueno' : 'Necesita mejora';
        }
    }

    try {
        // Verificar si estamos en modo edición
        const esEdicion = window.modoEdicion && window.modoEdicion.activo;
        
        if (esEdicion) {
            console.log(`Actualizando evaluación existente: ${entidadId} (${tipo})`);
            
            // Para edición, eliminar la evaluación existente y crear una nueva
            if (window.firebaseDB) {
                // Eliminar la evaluación existente
                if (typeof window.firebaseDB.eliminarEvaluacion === 'function') {
                    try {
                        if (window.firebaseDB.eliminarEvaluacion.length >= 4) {
                            await window.firebaseDB.eliminarEvaluacion(entidadId, tipo, window.mesSeleccionado, modalidadEdicion);
                        } else {
                            await window.firebaseDB.eliminarEvaluacion(entidadId, tipo, window.mesSeleccionado);
                        }
                    } catch (e) {
                        console.warn('Error eliminando evaluación previa (continuando):', e);
                    }
                }
                
                // Crear la nueva evaluación
                const firebaseId = await window.firebaseDB.guardarEvaluacion(evaluacionData);
                evaluacionData.firebaseId = firebaseId;
                console.log('Evaluación actualizada en Firebase exitosamente');
            }
        } else {
            console.log(`Creando nueva evaluación: ${entidadId} (${tipo})`);
            
            // Guardar nueva evaluación en Firebase
            if (window.firebaseDB) {
                const firebaseId = await window.firebaseDB.guardarEvaluacion(evaluacionData);
                evaluacionData.firebaseId = firebaseId;
                console.log('Evaluación guardada en Firebase exitosamente');
            }
        }
        
        // Actualizar también en almacenamiento local
        const evaluacionLocal = {
            modalidad: modalidadEdicion,
            parametros: evaluacion,
            ...(modalidadEdicion === 'kpi2' && modelosEval.length ? { modelos: modelosEval } : {}),
            ...(modalidadEdicion === 'kpi2' ? { observaciones } : {}),
            totalObtenido: evaluacionData.totalObtenido,
            totalMaximo: evaluacionData.totalMaximo,
            kpi: evaluacionData.kpi,
            estado: evaluacionData.estado,
            estadoPublicacion: evaluacionData.estadoPublicacion,
            fechaCreacion: new Date().toISOString(),
            timestamp: Date.now()
        };

        // Integrar en cache local manteniendo coexistencia KPI/KPI2
        const tipoEntidadCache = (tipo === 'sucursal') ? 'sucursales' : (tipo === 'franquicia') ? 'franquicias' : 'competencia';
        if (!window.evaluaciones[tipoEntidadCache]) window.evaluaciones[tipoEntidadCache] = {};
        if (!window.evaluaciones[tipoEntidadCache][entidadId]) window.evaluaciones[tipoEntidadCache][entidadId] = {};

        const mes = window.mesSeleccionado;
        const actual = window.evaluaciones[tipoEntidadCache][entidadId][mes] || null;

        if (modalidadEdicion === 'kpi') {
            const base = { ...evaluacionLocal };
            base.modalidades = { kpi: base };
            if (actual && actual.modalidades && typeof actual.modalidades === 'object') {
                base.modalidades = { ...actual.modalidades, kpi: base };
                if (actual.modalidades.kpi2) base.modalidades.kpi2 = actual.modalidades.kpi2;
                if (actual.modalidades.kpi3) base.modalidades.kpi3 = actual.modalidades.kpi3;
            }
            window.evaluaciones[tipoEntidadCache][entidadId][mes] = base;
        } else {
            if (actual) {
                if (!actual.modalidades || typeof actual.modalidades !== 'object') {
                    actual.modalidades = { kpi: actual };
                }
                actual.modalidades[modalidadEdicion] = evaluacionLocal;
                actual[`_${modalidadEdicion}`] = evaluacionLocal;

                // Mantener el contenedor base con totales actuales para que la UI (KPI) no quede en 0
                // cuando solo existe modalidad KPI2.
                actual.totalObtenido = evaluacionLocal.totalObtenido;
                actual.totalMaximo = evaluacionLocal.totalMaximo;
                actual.kpi = evaluacionLocal.kpi;
                actual.estado = evaluacionLocal.estado;
                actual.estadoPublicacion = evaluacionLocal.estadoPublicacion;
                actual.fechaCreacion = evaluacionLocal.fechaCreacion;
                actual.timestamp = evaluacionLocal.timestamp;
                window.evaluaciones[tipoEntidadCache][entidadId][mes] = actual;
            } else {
                const contenedor = {
                    modalidad: 'kpi',
                    parametros: {},
                    totalObtenido: evaluacionLocal.totalObtenido,
                    totalMaximo: evaluacionLocal.totalMaximo,
                    kpi: evaluacionLocal.kpi,
                    estado: evaluacionLocal.estado,
                    estadoPublicacion: evaluacionLocal.estadoPublicacion,
                    fechaPublicacion: null,
                    fechaCreacion: evaluacionLocal.fechaCreacion,
                    timestamp: evaluacionLocal.timestamp,
                    videoUrl: null,
                    modalidades: {}
                };
                contenedor.modalidades[modalidadEdicion] = evaluacionLocal;
                contenedor[`_${modalidadEdicion}`] = evaluacionLocal;
                window.evaluaciones[tipoEntidadCache][entidadId][mes] = contenedor;
            }
        }
        
        // Cerrar modal
        cerrarModalEvaluacion();
        
        // Actualizar vista actual
        if (window.vistaActual === 'dashboard') {
            renderDashboard();
        } else if (window.vistaActual === 'matriz') {
            renderMatriz();
        } else if (window.vistaActual === 'graficas') {
            renderGraficas();
        } else if (window.vistaActual === 'competencia') {
            renderCompetencia();
        }
        
        // También actualizar la sección de evaluaciones para mostrar la nueva evaluación
        renderEvaluaciones();
        
        // Mostrar mensaje de éxito
        const accion = esEdicion ? 'actualizada' : 'guardada';
        const kpiPorcentaje = Math.round(kpi * 100);
        alert(`Evaluación ${accion} exitosamente para ${entidadInfo?.nombre} - ${formatearMesLegible(window.mesSeleccionado)}\nKPI: ${kpiPorcentaje}% (${evaluacionData.estado})`);
        
    } catch (error) {
        console.error('Error guardando evaluación:', error);
        alert('Error al guardar la evaluación. Por favor, inténtalo de nuevo.');
    }
}

// Función para cerrar modal
function cerrarModalEvaluacion() {
    const modal = document.getElementById('modal-nueva-evaluacion');
    if (modal) {
        modal.style.display = 'none';
    }
    
    // Restaurar elementos del modal para futuras creaciones
    const labelEntidad = document.querySelector('label[for="select-entidad-evaluacion"]');
    const selectEntidad = document.getElementById('select-entidad-evaluacion');
    
    if (labelEntidad) {
        labelEntidad.style.display = 'block';
    }
    if (selectEntidad) {
        selectEntidad.style.display = 'block';
        selectEntidad.value = ''; // Limpiar selección
    }
    
    // Restaurar título y botón por defecto
    const modalTitle = document.querySelector('#modal-nueva-evaluacion h2');
    if (modalTitle) {
        modalTitle.textContent = 'Nueva evaluación';
    }
    
    const btnGuardar = document.getElementById('btn-guardar-evaluacion');
    if (btnGuardar) {
        btnGuardar.textContent = 'Guardar evaluación';
    }
    
    // Limpiar modo edición
    window.modoEdicion = { activo: false };
    
    // Limpiar contenedor de parámetros
    const container = document.getElementById('parametros-evaluacion-container');
    if (container) {
        container.innerHTML = '';
    }

    // Restablecer selector de modelo evaluado
    const wrapModelo = document.getElementById('eval-modelo-wrap');
    if (wrapModelo) wrapModelo.style.display = 'none';
    window.__evalModelosEntidad = null;
    window.__evalModelos = null;
}

// Función para seleccionar/deseleccionar todos los parámetros
function toggleSeleccionarTodo() {
    const checkboxes = document.querySelectorAll('#parametros-evaluacion-container input[type="checkbox"]');
    const btnSeleccionarTodo = document.getElementById('btn-seleccionar-todo');

    checkboxes.forEach(checkbox => {
        checkbox.checked = true;
        const paramId = checkbox.id.replace('param-', '');
        actualizarObservacionParametro(paramId);
    });

    if (btnSeleccionarTodo) {
        btnSeleccionarTodo.textContent = '↺ Reset (Todo cumple)';
    }

    actualizarTotalPuntos();
}


// Función para cargar entidades en el modal de evaluación
function cargarEntidadesEvaluacion() {
    const selectEntidad = document.getElementById('entidad-evaluacion');
    if (!selectEntidad) return;
    
    selectEntidad.innerHTML = '<option value="">Seleccione una opción...</option>';
    
    if (!usuarioActual) {
        console.log('Usuario no autenticado, no se cargan entidades');
        return;
    }
    
    const rol = usuarioActual.rol;
    
    // Filtrar entidades según el rol del usuario
    if (rol === 'admin' || rol === 'dg' || rol === 'capacitacion') {
        // Admin y DG pueden ver sucursales
        if (window.sucursales) {
            window.sucursales.filter(s => s.activa).forEach(sucursal => {
                const option = document.createElement('option');
                option.value = `sucursal-${sucursal.id}`;
                option.textContent = `${sucursal.nombre} (Sucursal)`;
                selectEntidad.appendChild(option);
            });
        }
    }
    
    if (rol === 'admin' || rol === 'dg' || rol === 'capacitacion' || rol === 'franquicias') {
        // Admin, DG y Franquicias pueden ver franquicias
        if (window.franquicias) {
            window.franquicias.filter(f => f.activa).forEach(franquicia => {
                const option = document.createElement('option');
                option.value = `franquicia-${franquicia.id}`;
                option.textContent = `${franquicia.nombre} (Franquicia)`;
                selectEntidad.appendChild(option);
            });
        }
    }
    
    if (rol === 'admin' || rol === 'gop') {
        // Admin y GOP pueden ver entidades GOP (si existen)
        // Aquí podrías agregar entidades específicas de GOP si las tienes definidas
        console.log('Cargando entidades GOP para rol:', rol);
    }
    
    console.log(`Entidades cargadas para rol ${rol}:`, selectEntidad.children.length - 1);
}


// Función para editar una evaluación
function editarEvaluacion(entidadId, tipo, modalidad = 'kpi') {
    if (!tienePermiso('editar')) {
        alert('No tiene permisos para editar evaluaciones');
        return;
    }
    
    const mod = modalidad ? String(modalidad).toLowerCase().trim() : 'kpi';
    console.log(`Editar evaluación: ${entidadId} (${tipo}) [${mod}]`);
    
    const mes = window.mesSeleccionado;

    // Buscar la evaluación existente (preferir helper central si existe)
    const base = (typeof obtenerEvaluacion === 'function')
        ? obtenerEvaluacion(entidadId, tipo, mes)
        : (tipo === 'sucursal'
            ? window.evaluaciones?.sucursales?.[entidadId]?.[mes]
            : window.evaluaciones?.franquicias?.[entidadId]?.[mes]);

    if (!base) {
        alert('No se encontró la evaluación para editar');
        return;
    }

    const evalModalidad = (mod === 'kpi')
        ? (base.modalidades && base.modalidades.kpi ? base.modalidades.kpi : base)
        : (base.modalidades && base.modalidades[mod] ? base.modalidades[mod] : (base[`_${mod}`] || null));

    const modalidadesBase = (base && base.modalidades && typeof base.modalidades === 'object') ? base.modalidades : null;
    const primeraModalidad = (modalidadesBase && Object.keys(modalidadesBase).length)
        ? modalidadesBase[Object.keys(modalidadesBase)[0]]
        : null;

    const evalPrecarga = evalModalidad
        || (modalidadesBase && modalidadesBase.kpi2 ? modalidadesBase.kpi2 : null)
        || (modalidadesBase && modalidadesBase.kpi ? modalidadesBase.kpi : null)
        || primeraModalidad
        || base;
    
    // Obtener información de la entidad
    const entidadInfo = tipo === 'sucursal' ? 
        window.sucursales.find(s => s.id === entidadId)
        : window.franquicias.find(f => f.id === entidadId);
    
    // Marcar que estamos en modo edición
    window.modoEdicion = {
        activo: true,
        entidadId: entidadId,
        tipo: tipo,
        mes: mes,
        modalidad: mod,
        parametrosPrecarga: (evalPrecarga && evalPrecarga.parametros) ? evalPrecarga.parametros : {},
        modelosPrecarga: (evalPrecarga && Array.isArray(evalPrecarga.modelos)) ? evalPrecarga.modelos : null,
        observacionesPrecarga: (mod === 'kpi2' && evalPrecarga && evalPrecarga.observaciones && typeof evalPrecarga.observaciones === 'object') ? evalPrecarga.observaciones : {},
        datosOriginales: { ...base },
        entidadInfo: entidadInfo
    };
    
    // Abrir el modal de nueva evaluación
    document.getElementById('modal-nueva-evaluacion').style.display = 'flex';
    
    // OCULTAR el selector de entidad y su label en modo edición
    const labelEntidad = document.querySelector('label[for="select-entidad-evaluacion"]');
    const selectEntidad = document.getElementById('select-entidad-evaluacion');
    
    if (labelEntidad) {
        labelEntidad.style.display = 'none';
    }
    if (selectEntidad) {
        selectEntidad.style.display = 'none';
        // Pre-seleccionar la entidad internamente (para que cargarParametrosEvaluacion funcione)
        selectEntidad.value = `${tipo}-${entidadId}`;
    }
    
    // Cambiar el título del modal para mostrar la entidad específica
    const modalTitle = document.querySelector('#modal-nueva-evaluacion h2');
    modalTitle.textContent = `Editar Evaluación ${mod.toUpperCase()} - ${entidadInfo?.nombre}`;
    
    // Cargar los parámetros para esta entidad específica
    const entidadValue = `${tipo}-${entidadId}`;
    cargarParametrosEvaluacion(entidadValue);
    
    // Cambiar el texto del botón (la precarga se hace dentro de cargarParametrosEvaluacion)
    setTimeout(() => {
        document.getElementById('btn-guardar-evaluacion').textContent = 'Actualizar Evaluación';
        document.getElementById('btn-guardar-evaluacion').style.display = 'block';
    }, 50);
}

// Función para precargar valores de evaluación
function precargarValoresEvaluacion(parametros) {
    const checkboxes = document.querySelectorAll('#parametros-evaluacion-container input[type="checkbox"]');
    
    checkboxes.forEach(checkbox => {
        const paramId = checkbox.id.replace('param-', '');
        checkbox.checked = parametros[paramId] > 0;
    });
    
    actualizarTotalPuntos();
}

// Función para eliminar una evaluación
function eliminarEvaluacion(entidadId, tipo) {
    if (!tienePermiso('eliminar')) {
        alert('No tiene permisos para eliminar evaluaciones');
        return;
    }
    
    const entidad = tipo === 'sucursal' ? 
        window.sucursales.find(s => s.id === entidadId)
        : window.franquicias.find(f => f.id === entidadId);
    
    const nombreEntidad = entidad ? entidad.nombre : entidadId;
    
    console.log(`Intentando eliminar: ${entidadId} (${tipo}) del mes ${window.mesSeleccionado}`);
    
    // Determinar el tipo de entidad correctamente
    let tipoEntidad = 'franquicias';
    if (tipo === 'sucursal') tipoEntidad = 'sucursales';
    else if (tipo === 'franquicia') tipoEntidad = 'franquicias';
    else if (tipo === 'competencia') tipoEntidad = 'competencia';
    
    // Verificar si existe la evaluación
    const evaluacionExiste = window.evaluaciones?.[tipoEntidad]?.[entidadId]?.[window.mesSeleccionado];
    console.log(`Evaluación existe:`, evaluacionExiste);
    console.log(`Estructura evaluaciones:`, window.evaluaciones);
    
    if (!evaluacionExiste) {
        alert(`No se encontró la evaluación de ${nombreEntidad} para ${formatearMesLegible(window.mesSeleccionado)}`);
        return;
    }
    
    if (confirm(`¿Está seguro de que desea eliminar la evaluación de ${nombreEntidad} para ${formatearMesLegible(window.mesSeleccionado)}?\n\nUna vez eliminada, no podrá ser recuperada.`)) {
        try {
            // Eliminar de la estructura local
            delete window.evaluaciones[tipoEntidad][entidadId][window.mesSeleccionado];
            
            // Eliminar de Firebase si está disponible
            if (window.firebaseDB) {
                window.firebaseDB.eliminarEvaluacion(entidadId, tipo, window.mesSeleccionado);
            }
            
            alert('Evaluación eliminada correctamente');
            
            // Actualizar vista
            cambiarVista('evaluaciones');
            
            console.log(`Evaluación eliminada: ${entidadId} (${tipo})`);
            
        } catch (error) {
            console.error('Error eliminando evaluación:', error);
            alert('Error al eliminar la evaluación');
        }
    }
}

// Función para ver video de una evaluación
