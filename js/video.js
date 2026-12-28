// Editar (forzar actualización) del enlace de video (solo admin)
async function editarVideo(entidadId, tipo) {
    try {
        if (!tienePermiso('admin')) {
            alert('Solo un administrador puede editar el enlace de video.');
            return;
        }
        if (!window.firebaseAdminAuthenticated) {
            alert('Para guardar el enlace de video debes iniciar sesión en Firebase con la cuenta administradora.');
            return;
        }
        const mes = window.mesSeleccionado;
        const evalActual = typeof obtenerEvaluacion === 'function' ? obtenerEvaluacion(entidadId, tipo, mes) : null;
        // Enlace mapeado en el catálogo del mes: fijo/inamovible, no se edita por UI.
        const urlMapeada = (window.videoLinks?.[mes] || {})[entidadId];
        if (urlMapeada) {
            alert('El video de este mes es fijo del sistema y no puede modificarse.');
            return;
        }
        const urlActual = evalActual && evalActual.videoUrl ? evalActual.videoUrl : '';
        const entidad = tipo === 'sucursal' ? 
            window.sucursales.find(s => s.id === entidadId)
            : window.franquicias.find(f => f.id === entidadId);
        const nombreEntidad = entidad ? entidad.nombre : entidadId;
        let videoUrl = prompt(`Editar enlace de YouTube para ${nombreEntidad} (${formatearMesLegible(mes)}):`, urlActual) || '';
        videoUrl = videoUrl.trim();
        if (!videoUrl) return;
        const estadoActual = (evalActual && evalActual.estadoPublicacion) ? evalActual.estadoPublicacion : 'borrador';
        if (window.firebaseDB && typeof window.firebaseDB.actualizarEstadoPublicacion === 'function') {
            const ok = await window.firebaseDB.actualizarEstadoPublicacion(entidadId, tipo, mes, estadoActual, videoUrl);
            if (!ok) throw new Error('No se pudo guardar el enlace de video en Firebase');
        }
        let tipoEntidad = 'franquicias';
        if (tipo === 'sucursal') tipoEntidad = 'sucursales';
        else if (tipo === 'franquicia') tipoEntidad = 'franquicias';
        else if (tipo === 'competencia') tipoEntidad = 'competencia';
        if (window.evaluaciones?.[tipoEntidad]?.[entidadId]?.[mes]) {
            window.evaluaciones[tipoEntidad][entidadId][mes].videoUrl = videoUrl;
        }
        alert('Enlace de video actualizado correctamente.');
        if (window.vistaActual === 'evaluaciones') {
            renderEvaluaciones();
        }
    } catch (e) {
        console.error('Error en editarVideo:', e);
        alert('Ocurrió un error al actualizar el video.');
    }
}

// Manejo de botón de video en Evaluaciones: ver si existe; subir si no existe (solo admin)
async function manejarVideo(entidadId, tipo) {
    try {
        const mes = window.mesSeleccionado;
        const evalActual = typeof obtenerEvaluacion === 'function' ? obtenerEvaluacion(entidadId, tipo, mes) : null;
        const urlLocal = evalActual && evalActual.videoUrl ? evalActual.videoUrl : null;
        const linksMes = window.videoLinks?.[mes] || {};
        const urlMapeada = linksMes[entidadId];
        const existe = !!(urlLocal || urlMapeada);

        if (existe) {
            // Enlace mapeado en el catálogo del mes: es fijo/inamovible — solo se ve.
            if (urlMapeada) {
                return verVideo(entidadId, tipo);
            }
            // Si es admin autenticado, permitir editar el link con el mismo botón (sin botón extra)
            if (tienePermiso('admin') && window.firebaseAdminAuthenticated) {
                const editar = confirm('¿Deseas editar el enlace de video?\n\nAceptar: editar\nCancelar: ver');
                if (editar) {
                    const entidad = tipo === 'sucursal' ? 
                        window.sucursales.find(s => s.id === entidadId)
                        : window.franquicias.find(f => f.id === entidadId);
                    const nombreEntidad = entidad ? entidad.nombre : entidadId;
                    let videoUrl = prompt(`Editar enlace de YouTube para ${nombreEntidad} (${formatearMesLegible(mes)}):`, String(urlLocal || urlMapeada || '')) || '';
                    videoUrl = videoUrl.trim();
                    if (!videoUrl) return;

                    const estadoActual = (evalActual && evalActual.estadoPublicacion) ? evalActual.estadoPublicacion : 'borrador';
                    if (window.firebaseDB && typeof window.firebaseDB.actualizarEstadoPublicacion === 'function') {
                        const ok = await window.firebaseDB.actualizarEstadoPublicacion(entidadId, tipo, mes, estadoActual, videoUrl);
                        if (!ok) throw new Error('No se pudo guardar el enlace de video en Firebase');
                    }

                    let tipoEntidad = 'franquicias';
                    if (tipo === 'sucursal') tipoEntidad = 'sucursales';
                    else if (tipo === 'franquicia') tipoEntidad = 'franquicias';
                    else if (tipo === 'competencia') tipoEntidad = 'competencia';
                    if (window.evaluaciones?.[tipoEntidad]?.[entidadId]?.[mes]) {
                        window.evaluaciones[tipoEntidad][entidadId][mes].videoUrl = videoUrl;
                    }

                    alert('Enlace de video actualizado correctamente.');
                    if (window.vistaActual === 'evaluaciones') {
                        renderEvaluaciones();
                    }
                    return;
                }
            }

            return verVideo(entidadId, tipo);
        }

        if (!tienePermiso('admin')) {
            alert('Aún no hay video cargado para esta evaluación. Sólo un administrador puede agregar el enlace de video.');
            return;
        }
        if (!window.firebaseAdminAuthenticated) {
            alert('Para guardar el enlace de video debes iniciar sesión en Firebase con la cuenta administradora.');
            return;
        }

        const entidad = tipo === 'sucursal' ? 
            window.sucursales.find(s => s.id === entidadId)
            : window.franquicias.find(f => f.id === entidadId);
        const nombreEntidad = entidad ? entidad.nombre : entidadId;

        let videoUrl = prompt(`Agregar enlace de YouTube para ${nombreEntidad} (${formatearMesLegible(mes)}):`, '') || '';
        videoUrl = videoUrl.trim();
        if (!videoUrl) return;

        // Mantener el estado de publicación actual al actualizar sólo el video
        const estadoActual = (evalActual && evalActual.estadoPublicacion) ? evalActual.estadoPublicacion : 'borrador';

        if (window.firebaseDB && typeof window.firebaseDB.actualizarEstadoPublicacion === 'function') {
            const ok = await window.firebaseDB.actualizarEstadoPublicacion(entidadId, tipo, mes, estadoActual, videoUrl);
            if (!ok) throw new Error('No se pudo guardar el enlace de video en Firebase');
        }

        // Actualizar estructura local
        let tipoEntidad = 'franquicias';
        if (tipo === 'sucursal') tipoEntidad = 'sucursales';
        else if (tipo === 'franquicia') tipoEntidad = 'franquicias';
        else if (tipo === 'competencia') tipoEntidad = 'competencia';
        if (window.evaluaciones?.[tipoEntidad]?.[entidadId]?.[mes]) {
            window.evaluaciones[tipoEntidad][entidadId][mes].videoUrl = videoUrl;
        }

        alert('Enlace de video guardado correctamente.');
        if (window.vistaActual === 'evaluaciones') {
            renderEvaluaciones();
        } else if (window.vistaActual === 'franquicias') {
            renderEvaluacionesFranquicias();
        }
    } catch (e) {
        console.error('Error en manejarVideo:', e);
        alert('Ocurrió un error al guardar/ver el video.');
    }
}


// Función para ver video de una evaluación
function verVideo(entidadId, tipo) {
    console.log(`Ver video: ${entidadId} (${tipo})`);

    const entidad = tipo === 'sucursal'
        ? window.sucursales.find(s => s.id === entidadId)
        : tipo === 'competencia'
            ? window.competencia.find(c => c.id === entidadId)
            : window.franquicias.find(f => f.id === entidadId);
    const nombreEntidad = entidad ? entidad.nombre : entidadId;

    const mes = window.mesSeleccionado;
    const evalActual = typeof obtenerEvaluacion === 'function' ? obtenerEvaluacion(entidadId, tipo, mes) : null;
    const urlLocal = evalActual && evalActual.videoUrl ? evalActual.videoUrl : null;
    const linksMes = window.videoLinks?.[mes] || {};
    const urlMapeada = linksMes[entidadId];
    const urlCompetencia = tipo === 'competencia' && typeof obtenerYoutubeCompetencia === 'function' ? obtenerYoutubeCompetencia(entidadId, mes) : null;
    const urlOriginal = urlLocal || urlCompetencia || urlMapeada;

    // Helper local para construir URL de embed de YouTube sin controles
    const construirYouTubeEmbed = (url) => {
        if (!url) return null;
        try {
            let videoId = null;
            const u = new URL(url);
            if (u.hostname.includes('youtu.be')) {
                // Formato corto: youtu.be/VIDEOID
                videoId = u.pathname.replace('/', '').split('/')[0];
            } else if (u.hostname.includes('youtube.com')) {
                if (u.pathname === '/watch') {
                    videoId = u.searchParams.get('v');
                } else if (u.pathname.startsWith('/embed/')) {
                    videoId = u.pathname.split('/')[2];
                } else if (u.pathname.startsWith('/shorts/')) {
                    videoId = u.pathname.split('/')[2];
                }
            }
            if (!videoId) return null;
            // Parámetros para minimizar UI de YouTube
            const params = new URLSearchParams({
                rel: '0',              // no relacionados fuera del canal
                controls: '0',         // ocultar controles
                modestbranding: '1',   // menos branding
                iv_load_policy: '3',   // ocultar anotaciones
                fs: '0',               // deshabilitar fullscreen
                disablekb: '1',        // deshabilitar teclado
                playsinline: '1',      // inline en móvil
                autoplay: '0',         // inicia en pausa, se controla con clic
                enablejsapi: '1'       // habilitar control por JS
            });
            // especificar origen por seguridad del IFrame API
            try { params.set('origin', window.location.origin); } catch (e) {}
            const finalUrl = `https://www.youtube.com/embed/${videoId}?${params.toString()}`;
            try { console.debug('YouTube embed URL:', finalUrl); } catch (e) {}
            return finalUrl;
        } catch (e) {
            return null;
        }
        
    };

    if (urlOriginal) {
        const embedUrl = construirYouTubeEmbed(urlOriginal);
        if (embedUrl) {
            // Construir modal con iframe embed
            const legibleMes = typeof formatearMesLegible === 'function' ? formatearMesLegible(mes) : mes;
            const videoHtml = `
                <div class="modal" id="modalVideo" style="display: block; z-index: 10001; position: fixed; inset: 0; background-color: rgba(0,0,0,0.6);">
                    <div class="modal-content" style="max-width: 960px; margin: 40px auto; background: #fff; border-radius: 10px; box-shadow: 0 10px 30px rgba(0,0,0,0.35); overflow: hidden;">
                        <div class="modal-header" style="padding: 14px 18px; border-bottom: 1px solid #eee; display: flex; justify-content: space-between; align-items: center;">
                            <h2 style="margin: 0; color: #333; font-size: 1.1rem;"><i class="fas fa-video"></i> Video de Evaluación - ${nombreEntidad} • ${legibleMes}</h2>
                            <button onclick="cerrarModalVideo()" class="btn-close" style="background: none; border: none; font-size: 24px; cursor: pointer; color: #666; line-height: 1;">&times;</button>
                        </div>
                        <div class="modal-body" style="padding: 0; background:#000;">
                            <div style="position: relative; width: 100%; padding-top: 56.25%; /* 16:9 */ background:#000;">
                                <iframe
                                     id="ytplayer"
                                     src="${embedUrl}"
                                     title="Video de evaluación"
                                     style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; border: 0;"
                                     frameborder="0"
                                     allow="autoplay; encrypted-media"
                                 ></iframe>
                                <!-- Capa completa para capturar clics y alternar play/pausa -->
                                <div
                                    id="ytOverlay"
                                    data-playing="0"
                                    onclick="toggleYTPlayPause(this)"
                                    ondblclick="event.preventDefault(); event.stopPropagation();"
                                    style="position:absolute; inset:0; z-index: 5; cursor: pointer;"
                                ></div>
                                <!-- Máscara inferior para ocultar visualmente la barra de controles de YouTube -->
                                <div
                                    aria-hidden="true"
                                    style="position:absolute; left:0; right:0; bottom:0; height:88px; z-index:6; pointer-events:none; background: linear-gradient(transparent, rgba(0,0,0,0.9));"
                                ></div>
                             </div>
                            </div>
                        </div>
                        <div class="modal-footer" style="padding: 10px 14px; border-top: 1px solid #eee; display:flex; justify-content:flex-end; gap:8px;">
                            <button onclick="cerrarModalVideo()" class="btn btn-secondary">Cerrar</button>
                        </div>
                    </div>
                </div>`;
            document.body.insertAdjacentHTML('beforeend', videoHtml);
            return;
        } else {
            // Si no es un enlace válido de YouTube, abrir en nueva pestaña como fallback
            const win = window.open(urlOriginal, '_blank', 'noopener');
            if (!win) alert('El navegador bloqueó la ventana emergente. Permite pop-ups para abrir el video.');
            return;
        }
    }

    // Fallback cuando no hay enlace
    const legibleMes = typeof formatearMesLegible === 'function' ? formatearMesLegible(mes) : mes;
    alert(`No hay enlace de video registrado para ${nombreEntidad} en ${legibleMes}.`);
}

// Función para cerrar modal de video
function cerrarModalVideo() {
    const modal = document.getElementById('modalVideo');
    if (modal) {
        modal.remove();
    }
}

// Alterna reproducción del iframe de YouTube usando postMessage
function toggleYTPlayPause(overlayEl) {
    try {
        const modal = document.getElementById('modalVideo');
        if (!modal) return;
        const iframe = modal.querySelector('iframe#ytplayer');
        if (!iframe || !iframe.contentWindow) return;
        const isPlaying = overlayEl.getAttribute('data-playing') === '1';
        const payload = JSON.stringify({ event: 'command', func: isPlaying ? 'pauseVideo' : 'playVideo', args: [] });
        iframe.contentWindow.postMessage(payload, '*');
        overlayEl.setAttribute('data-playing', isPlaying ? '0' : '1');
    } catch (e) {
        console.warn('No se pudo controlar el reproductor de YouTube:', e);
    }
}

// Función para subir video (placeholder)
function subirVideo(entidadId, tipo) {
    if (!tienePermiso('editar')) {
        alert('No tiene permisos para subir videos');
        return;
    }
    
    alert(`Función de subida de video para ${entidadId} (${tipo}) - En desarrollo`);
}
