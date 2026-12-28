// Otorgar/quitar la bonificación "Actitud de servicio" (solo dgaux/admin).
// Escribe únicamente el campo bonoActitud del documento KPI2 en Firestore.
async function toggleBonoActitud(entidadId, tipo) {
    if (typeof puedeOtorgarBono !== 'function' || !puedeOtorgarBono()) {
        alert('Solo Dirección de Operaciones puede otorgar la bonificación de Actitud de servicio.');
        return;
    }
    const grupo = tipo === 'sucursal' ? 'sucursales' : (tipo === 'franquicia' ? 'franquicias' : 'competencia');
    const cont = window.evaluaciones?.[grupo]?.[entidadId]?.[window.mesSeleccionado];
    if (!cont) {
        alert('Evaluación no encontrada para el mes seleccionado.');
        return;
    }
    const target = (cont.modalidades && cont.modalidades.kpi2)
        ? cont.modalidades.kpi2
        : (cont._kpi2 || null);
    if (!target || !target.firebaseId) {
        alert('La evaluación KPI2 no tiene referencia en Firebase.');
        return;
    }

    const otorgar = !(target.bonoActitud && target.bonoActitud.otorgado);
    const entidad = (tipo === 'sucursal' ? window.sucursales : window.franquicias)?.find(e => e.id === entidadId);
    const nombre = entidad ? entidad.nombre : entidadId;
    if (!confirm(`¿${otorgar ? 'Otorgar' : 'Quitar'} la bonificación "Actitud de servicio" a ${nombre} (${window.mesSeleccionado})?`)) return;

    const email = String((window.__firebaseCurrentUser && window.__firebaseCurrentUser.email) || '').toLowerCase();
    const bono = {
        otorgado: otorgar,
        otorgadoPor: email,
        fecha: new Date().toISOString()
    };

    try {
        await window.firebaseDB.actualizarBonoActitud(target.firebaseId, bono);
        target.bonoActitud = bono;
        try { if (typeof renderEvaluaciones === 'function') await renderEvaluaciones(); } catch (e) {}
        try { if (typeof renderEvaluacionesFranquicias === 'function') await renderEvaluacionesFranquicias(); } catch (e) {}
        try { if (typeof mostrarEvaluaciones === 'function') mostrarEvaluaciones(); } catch (e) {}
    } catch (e) {
        console.error('Error actualizando bono:', e);
        alert('No se pudo actualizar la bonificación: ' + (e && e.message ? e.message : e));
    }
}

// Función para publicar una evaluación (solo admin)
async function publicarEvaluacion(entidadId, tipo) {
    if (!tienePermiso('admin')) {
        alert('Solo los administradores pueden publicar evaluaciones');
        return;
    }

    if (!window.firebaseAdminAuthenticated) {
        alert('Para publicar evaluaciones debes iniciar sesión en Firebase con la cuenta administradora.');
        return;
    }
    
    const entidad = tipo === 'sucursal' ? 
        window.sucursales.find(s => s.id === entidadId)
        : window.franquicias.find(f => f.id === entidadId);
    
    const nombreEntidad = entidad ? entidad.nombre : entidadId;
    
    const evalLocal = typeof obtenerEvaluacion === 'function' ? obtenerEvaluacion(entidadId, tipo, window.mesSeleccionado) : null;
    const estadoActual = (evalLocal && evalLocal.estadoPublicacion) ? evalLocal.estadoPublicacion : 'borrador';
    const esPublicado = estadoActual === 'publicado';

    const confirmacion = esPublicado
        ? confirm(`¿Desea despublicar la evaluación de ${nombreEntidad} para ${formatearMesLegible(window.mesSeleccionado)}?\n\nAl despublicar, dejará de ser visible para GOP, DG y franquicias.`)
        : confirm(`¿Está seguro de que desea publicar la evaluación de ${nombreEntidad} para ${formatearMesLegible(window.mesSeleccionado)}?\n\nUna vez publicada, será visible para GOP, DG y franquicias.`);

    if (!confirmacion) return;
    
    try {
        // Actualizar en Firebase
        if (window.firebaseDB) {
            let nuevoEstado = esPublicado ? 'borrador' : 'publicado';
            let videoUrl = null;

            // Enlace ya existente: guardado en la evaluación o en el catálogo fijo del mes.
            const urlExistente = (evalLocal && evalLocal.videoUrl)
                ? evalLocal.videoUrl
                : ((window.videoLinks?.[window.mesSeleccionado] || {})[entidadId] || null);

            if (esPublicado) {
                // Al despublicar, conservar el video actual si existe
                videoUrl = urlExistente;
            } else if (urlExistente) {
                // Al publicar, conservar el enlace existente sin pedirlo de nuevo
                videoUrl = urlExistente;
            } else {
                try {
                    videoUrl = prompt('Ingrese el enlace de video (YouTube) para esta evaluación (opcional):', '') || '';
                    videoUrl = videoUrl && typeof videoUrl === 'string' ? videoUrl.trim() : '';
                } catch (e) { videoUrl = ''; }
                videoUrl = videoUrl ? videoUrl : null;
            }

            // Buscar y actualizar la evaluación en Firebase usando query
            const success = await window.firebaseDB.actualizarEstadoPublicacion(entidadId, tipo, window.mesSeleccionado, nuevoEstado, videoUrl);
            
            if (success) {
                console.log(`Evaluación ${nuevoEstado === 'publicado' ? 'publicada' : 'despublicada'} en Firebase exitosamente`);
                
                // También actualizar en estructura local si existe
                let tipoEntidad = 'franquicias';
                if (tipo === 'sucursal') tipoEntidad = 'sucursales';
                else if (tipo === 'franquicia') tipoEntidad = 'franquicias';
                else if (tipo === 'competencia') tipoEntidad = 'competencia';
                
                if (window.evaluaciones?.[tipoEntidad]?.[entidadId]?.[window.mesSeleccionado]) {
                    window.evaluaciones[tipoEntidad][entidadId][window.mesSeleccionado].estadoPublicacion = nuevoEstado;
                    window.evaluaciones[tipoEntidad][entidadId][window.mesSeleccionado].fechaPublicacion = (nuevoEstado === 'publicado') ? new Date() : null;
                    if (videoUrl) {
                        window.evaluaciones[tipoEntidad][entidadId][window.mesSeleccionado].videoUrl = videoUrl;
                    }
                }

                alert(`Evaluación de ${nombreEntidad} ${nuevoEstado === 'publicado' ? 'publicada' : 'despublicada'} exitosamente.`);
                
                // Actualizar vista actual
                if (window.vistaActual === 'evaluaciones') {
                    renderEvaluaciones();
                }
            } else {
                throw new Error('No se pudo actualizar la evaluación en Firebase');
            }
        } else {
            throw new Error('Firebase no está disponible');
        }
        
    } catch (error) {
        console.error('Error publicando evaluación:', error);
        alert('Error al publicar la evaluación. Por favor, inténtalo de nuevo.');
    }
}

// Función para publicar todas las evaluaciones en borrador del mes (solo admin)
async function publicarTodasEvaluaciones(tipo, boton) {
    if (!tienePermiso('admin')) {
        alert('Solo los administradores pueden publicar evaluaciones');
        return;
    }

    if (!window.firebaseAdminAuthenticated) {
        alert('Para publicar evaluaciones debes iniciar sesión en Firebase con la cuenta administradora.');
        return;
    }

    if (!window.firebaseDB) {
        alert('Firebase no está disponible.');
        return;
    }

    const mes = window.mesSeleccionado;
    const pendientes = obtenerEvaluacionesDelMes(mes)
        .filter(ev => ev.tipo === tipo && (ev.estadoPublicacion || 'borrador') !== 'publicado');

    if (pendientes.length === 0) {
        alert('No hay evaluaciones en borrador para publicar.');
        return;
    }

    const etiquetaTipo = tipo === 'sucursal' ? 'sucursales' : (tipo === 'franquicia' ? 'franquicias' : tipo);
    const confirmacion = confirm(`¿Publicar ${pendientes.length} evaluación(es) de ${etiquetaTipo} para ${formatearMesLegible(mes)}?\n\nUna vez publicadas, serán visibles para GOP, DG y franquicias.`);
    if (!confirmacion) return;

    const linksMes = window.videoLinks?.[mes] || {};
    let publicadas = 0;
    let fallidas = 0;

    // Feedback de progreso en el botón mientras se publican
    const botonHTML = boton ? boton.innerHTML : null;
    const setProgreso = (hechas, total) => {
        if (boton) boton.innerHTML = `<i class="fas fa-spinner fa-spin"></i> Publicando ${hechas}/${total}...`;
    };
    if (boton) {
        boton.disabled = true;
        boton.style.opacity = '0.75';
        boton.style.cursor = 'wait';
    }
    setProgreso(0, pendientes.length);

    for (const item of pendientes) {
        try {
            // Conservar el enlace de video existente (evaluación o catálogo fijo del mes)
            const videoUrl = (item.evaluacion && item.evaluacion.videoUrl)
                ? item.evaluacion.videoUrl
                : (linksMes[item.entidadId] || null);

            const success = await window.firebaseDB.actualizarEstadoPublicacion(item.entidadId, tipo, mes, 'publicado', videoUrl);
            if (!success) {
                fallidas++;
                continue;
            }

            publicadas++;
            if (item.evaluacion) {
                item.evaluacion.estadoPublicacion = 'publicado';
                item.evaluacion.fechaPublicacion = new Date();
                if (videoUrl) item.evaluacion.videoUrl = videoUrl;
            }
        } catch (e) {
            console.error(`Error publicando evaluación de ${item.entidadId}:`, e);
            fallidas++;
        }
        setProgreso(publicadas + fallidas, pendientes.length);
    }

    if (boton && botonHTML !== null) {
        boton.innerHTML = botonHTML;
        boton.disabled = false;
        boton.style.opacity = '';
        boton.style.cursor = 'pointer';
    }

    alert(fallidas === 0
        ? `Se publicaron ${publicadas} evaluación(es) exitosamente.`
        : `Publicadas: ${publicadas}. Fallidas: ${fallidas}.`);

    // Actualizar vista actual
    if (window.vistaActual === 'evaluaciones') {
        renderEvaluaciones();
    } else if (window.vistaActual === 'franquicias') {
        renderEvaluacionesFranquicias();
    }
}
