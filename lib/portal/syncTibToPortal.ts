import { getPortalAdmin } from '@/lib/supabase/portal-admin';
import { ADMIN_MASTER_EMAIL, isSuperadminEmail } from '@/lib/portal/superadmin';
import {
  getTibApiCredentials,
  isTibV1Configured,
  isTibV2Configured,
  normalizeTibWr,
  TIB_MEDIA_BASE_URL,
} from '@/lib/tib/apiClient';
import { createCargoSystemClient } from '@/lib/tib/cargoSystemClient';
import {
  CARGO_SYNC_STATUSES,
  PORTAL_STATUS_PRIORITY,
  type PortalTibStatus,
} from '@/lib/tib/cargoSystemHelpers';
import {
  buildDualSyncSourceSummary,
  mergeDualTibPackages,
  normalizeTibDateToIso,
  type DualTibPackageCandidate,
  type TibSourceFetchStatus,
} from '@/lib/tib/dualMerge';
import { cleanExactString } from '@/lib/portal/keywords';
import {
  buildPostgrestMatchingOrFilter,
  matchesConsigneeRule,
  normalizeMatchingRules,
} from '@/lib/portal/matching';

export { ADMIN_MASTER_EMAIL, cleanExactString };

export interface RawTibItem {
  seqwr?: string;
  wr?: string;
  description?: string;
  tracking?: string;
  status?: string;
  iclient?: string;
  seqUser?: string;
  fecRegister?: string | null;
  fecModify?: string | null;
  img?: string | null;
  ticket?: string | null;
  nclient?: string;
  container?: string;
  weight?: string | number | null;
  rack?: string;
  postal?: string;
  oversized?: string;
  seqwrnd?: string;
  emailClient?: string;
  _fetchedStatus?: string;
}

export function getEstadoVisiblePortal(estadoAmex?: string | null, estadoTib?: string | null): string {
  const normTib = (estadoTib || '').toUpperCase();
  if (normTib === 'ENTREGADO' || estadoAmex === 'entregado') return 'ENTREGADO';
  if (normTib === 'ENVIADO') return 'ENVIADO';
  if (normTib === 'RECIBIDO') return 'RECIBIDO';
  return normTib || 'RECIBIDO';
}

/**
 * Motor de Sincronización en Vivo (Delta de RECIBIDO) + Re-vinculación Ultrarrápida en Supabase.
 */
export async function syncTibPackagesToPortal(options?: { specificEmail?: string }) {
  const portalAdmin = getPortalAdmin();
  const specificTarget = options?.specificEmail?.trim().toLowerCase() || null;
  const isSpecificRegularClient = Boolean(specificTarget && !isSuperadminEmail(specificTarget));

  // Camino rápido y atómico en PostgreSQL para ediciones/altas de un cliente específico:
  // evita race conditions, paginación desordenada y lotes HTTP de 500 UUIDs desde Node.js.
  if (isSpecificRegularClient && specificTarget && typeof (portalAdmin as any).rpc === 'function') {
    const { data: rpcRes, error: rpcErr } = await portalAdmin.rpc('relink_paquetes_cliente', {
      p_target_email: specificTarget,
    });

    if (!rpcErr && rpcRes && typeof rpcRes === 'object') {
      const { count: totalTibCount } = await portalAdmin
        .from('paquetes_portal')
        .select('*', { count: 'exact', head: true });

      const rpcObj = rpcRes as { released?: number; claimed?: number; linked?: number };
      return {
        success: true,
        count: Number(rpcObj.linked || 0),
        totalTib: totalTibCount || 0,
        updatedFromTib: 0,
        released: Number(rpcObj.released || 0),
        claimed: Number(rpcObj.claimed || 0),
        usedAtomicRpc: true,
      };
    }

    if (rpcErr) {
      console.warn(
        '[syncTibPackagesToPortal] RPC relink_paquetes_cliente falló o no existe; usando fallback seguro:',
        rpcErr.message
      );
    }
  }

  // La columna híbrida `usuario_id` existe en paquetes_portal (esquema de producción verificado);
  // omitimos la consulta previa de detección de esquema en cada corrida.
  const hasUsuarioIdColumn = true;

  // 2. Consultar todos los perfiles activos en clientes_portal (paginado con orden determinista)
  const clientesList: any[] = [];
  let clientOffset = 0;
  const PAGE_SIZE = 1000;
  const UPDATE_ID_CHUNK = 150;
  while (true) {
    const { data: pageClients, error: cErr } = await portalAdmin
      .from('clientes_portal')
      .select('id, email, nombre_completo, alias_palabras_clave, palabras_clave_grupo')
      .eq('activo', true)
      .order('id', { ascending: true })
      .range(clientOffset, clientOffset + PAGE_SIZE - 1);

    if (cErr) {
      console.error('[syncTibPackagesToPortal] Error al consultar clientes_portal:', cErr);
      throw new Error('Error al consultar directorio de clientes');
    }
    if (!pageClients || pageClients.length === 0) break;
    clientesList.push(...pageClients);
    if (pageClients.length < PAGE_SIZE) break;
    clientOffset += PAGE_SIZE;
  }

  const superadminProfile = clientesList.find(
    (c) => c.email?.trim().toLowerCase() === ADMIN_MASTER_EMAIL
  );
  const superadminId = superadminProfile?.id || null;

  // 2.B. Sincronización en vivo Dual (consulta TIB v2 Cargo System + TIB v1 Legacy en paralelo y fusiona por WR)
  let updatedFromTibCount = 0;
  const tibSources: { v2: TibSourceFetchStatus; v1: TibSourceFetchStatus } = {
    v2: { configured: isTibV2Configured(), ok: false, count: 0, error: null },
    v1: { configured: isTibV1Configured(), ok: false, count: 0, error: null },
  };
  let sourceSummary = buildDualSyncSourceSummary(tibSources);

  if (!isSpecificRegularClient) {
    try {
      const CHUNK = 500;
      const deltaRecordsToUpsert: Record<string, any>[] = [];
      const affectedConsignees = new Set<string>();
      const mergedMap = new Map<string, DualTibPackageCandidate>();
      const nowIso = new Date().toISOString();

      const fetchV2Candidates = async (): Promise<DualTibPackageCandidate[]> => {
        const cargoClient = createCargoSystemClient();
        const { packages: v2Map } = await cargoClient.fetchNormalizedPackages({
          statuses: CARGO_SYNC_STATUSES,
        });
        const list: DualTibPackageCandidate[] = [];
        for (const [canonicalWr, item] of v2Map.entries()) {
          list.push({
            source: 'tib_v2',
            canonicalWr,
            tracking: item.tracking,
            nombreConsignatario: item.nombreConsignatario,
            tipoEmpaque: item.tipoEmpaque,
            pesoKg: item.pesoKg,
            estadoTib: item.estadoTib,
            tibImagenUrl: item.tibImagenUrl,
            tibTicketPdfUrl: item.tibTicketPdfUrl,
            ubicacionAlmacen: item.ubicacionAlmacen,
            creadoEn: item.creadoEn,
            modificadoEn: item.modificadoEn,
          });
        }
        return list;
      };

      const fetchV1Candidates = async (): Promise<DualTibPackageCandidate[]> => {
        const creds = getTibApiCredentials();
        const tibRes = await fetch(creds.url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: creds.email,
            password: creds.password,
            status: 'RECIBIDO',
          }),
          signal: AbortSignal.timeout(30000),
        });
        if (!tibRes.ok) {
          throw new Error(`HTTP ${tibRes.status} al consultar TIB v1`);
        }
        const tibJson = await tibRes.json();
        const rawRecibidos: RawTibItem[] = Array.isArray(tibJson?.data) ? tibJson.data : [];
        const list: DualTibPackageCandidate[] = [];

        for (const item of rawRecibidos) {
          const canonicalWr = normalizeTibWr(item.wr, item.seqwr);
          if (!canonicalWr) continue;

          const weightNum = item.weight != null ? parseFloat(String(item.weight)) : 0;
          const pesoKg = Number.isFinite(weightNum) && weightNum >= 0 ? weightNum : 0;
          const tibImagenUrl = item.img
            ? item.img
                .split(',')
                .map((p) => p.trim())
                .filter(Boolean)
                .map((p) => (p.startsWith('http') ? p : `${TIB_MEDIA_BASE_URL}${p.replace(/^\/+/, '')}`))
                .join(',')
            : null;
          const tibTicketPdfUrl = item.ticket
            ? item.ticket.startsWith('http')
              ? item.ticket.trim()
              : `${TIB_MEDIA_BASE_URL}${item.ticket.replace(/^\/+/, '')}`
            : null;

          list.push({
            source: 'tib_v1',
            canonicalWr,
            tracking: item.tracking?.trim() || null,
            nombreConsignatario: (item.nclient || '').trim(),
            tipoEmpaque: (item.container || item.description || 'CAJA').trim().toUpperCase(),
            pesoKg,
            estadoTib: 'RECIBIDO',
            tibImagenUrl,
            tibTicketPdfUrl,
            ubicacionAlmacen: item.rack?.trim() || null,
            creadoEn: normalizeTibDateToIso(item.fecRegister, nowIso),
            modificadoEn: item.fecModify ? normalizeTibDateToIso(item.fecModify, nowIso) : null,
          });
        }
        return list;
      };

      const [v2Settled, v1Settled] = await Promise.allSettled([
        tibSources.v2.configured ? fetchV2Candidates() : Promise.resolve(null),
        tibSources.v1.configured ? fetchV1Candidates() : Promise.resolve(null),
      ]);

      const mergeListIntoMap = (items: DualTibPackageCandidate[]) => {
        for (const candidate of items) {
          const existingCandidate = mergedMap.get(candidate.canonicalWr);
          mergedMap.set(
            candidate.canonicalWr,
            existingCandidate ? mergeDualTibPackages(existingCandidate, candidate) : candidate
          );
        }
      };

      if (tibSources.v2.configured) {
        if (v2Settled.status === 'fulfilled' && Array.isArray(v2Settled.value)) {
          tibSources.v2.ok = true;
          tibSources.v2.count = v2Settled.value.length;
          mergeListIntoMap(v2Settled.value);
        } else {
          const reason =
            v2Settled.status === 'rejected'
              ? v2Settled.reason instanceof Error
                ? v2Settled.reason.message
                : String(v2Settled.reason)
              : 'Respuesta vacía';
          tibSources.v2.error = reason;
          console.warn('[syncTibPackagesToPortal] Aviso TIB v2 (continúa con TIB v1):', reason);
        }
      }

      if (tibSources.v1.configured) {
        if (v1Settled.status === 'fulfilled' && Array.isArray(v1Settled.value)) {
          tibSources.v1.ok = true;
          tibSources.v1.count = v1Settled.value.length;
          mergeListIntoMap(v1Settled.value);
        } else {
          const reason =
            v1Settled.status === 'rejected'
              ? v1Settled.reason instanceof Error
                ? v1Settled.reason.message
                : String(v1Settled.reason)
              : 'Respuesta vacía';
          tibSources.v1.error = reason;
          console.warn('[syncTibPackagesToPortal] Aviso TIB v1 (continúa con TIB v2):', reason);
        }
      }

      sourceSummary = buildDualSyncSourceSummary(tibSources);

      if (mergedMap.size > 0) {
        const wrList = Array.from(mergedMap.keys());
        const existingMap = new Map<string, any>();

        const useRpcLookup = typeof (portalAdmin as any).rpc === 'function';
        for (let i = 0; i < wrList.length; i += CHUNK) {
          const slice = wrList.slice(i, i + CHUNK);
          let existingRows: any[] | null = null;

          if (useRpcLookup) {
            const { data: rpcRows, error: rpcLookupErr } = await portalAdmin.rpc(
              'get_paquetes_portal_by_wrs',
              { p_wrs: slice }
            );
            if (!rpcLookupErr && Array.isArray(rpcRows)) {
              existingRows = rpcRows;
            }
          }

          if (!existingRows) {
            const { data: fallbackRows } = await portalAdmin
              .from('paquetes_portal')
              .select(
                'numero_recibo_bodega, nombre_consignatario, tracking, peso_kg, tipo_empaque, tib_imagen_url, tib_ticket_pdf_url, estado_tib, usuario_email, creado_en, ubicacion_almacen'
              )
              .in('numero_recibo_bodega', slice);
            existingRows = fallbackRows || [];
          }

          for (const row of existingRows) {
            existingMap.set(row.numero_recibo_bodega, row);
          }
        }

        for (const [canonicalWr, item] of mergedMap.entries()) {
          const existing = existingMap.get(canonicalWr);
          const newConsignee = item.nombreConsignatario || existing?.nombre_consignatario || '';
          const newTracking = item.tracking || existing?.tracking || null;
          const newWeight = item.pesoKg > 0 ? item.pesoKg : Number(existing?.peso_kg || 0);
          const newTipo = item.tipoEmpaque || existing?.tipo_empaque || 'CAJA';
          const newImgUrl = item.tibImagenUrl || existing?.tib_imagen_url || null;
          const newTicketUrl = item.tibTicketPdfUrl || existing?.tib_ticket_pdf_url || null;
          const newUbicacion = item.ubicacionAlmacen || existing?.ubicacion_almacen || null;

          const existingStatusRaw = String(existing?.estado_tib || '').trim().toUpperCase() as PortalTibStatus;
          const existingPrio = PORTAL_STATUS_PRIORITY[existingStatusRaw] || 0;
          const incomingPrio = PORTAL_STATUS_PRIORITY[item.estadoTib] || 1;
          const resolvedStatus: PortalTibStatus =
            existing && existingPrio > incomingPrio ? existingStatusRaw : item.estadoTib;

          const isNew = !existing;
          const isModified =
            existing &&
            (cleanExactString(existing.nombre_consignatario) !== cleanExactString(newConsignee) ||
              cleanExactString(existing.tracking) !== cleanExactString(newTracking) ||
              Number(existing.peso_kg || 0).toFixed(2) !== Number(newWeight).toFixed(2) ||
              cleanExactString(existing.tipo_empaque) !== cleanExactString(newTipo) ||
              cleanExactString(existing.estado_tib) !== cleanExactString(resolvedStatus) ||
              (existing.tib_imagen_url || null) !== newImgUrl ||
              (existing.tib_ticket_pdf_url || null) !== newTicketUrl ||
              cleanExactString(existing.ubicacion_almacen) !== cleanExactString(newUbicacion));

          if (isNew || isModified) {
            const targetEmail = existing?.usuario_email || ADMIN_MASTER_EMAIL;
            const recordObj: Record<string, any> = {
              numero_recibo_bodega: canonicalWr,
              tracking: newTracking,
              nombre_consignatario: newConsignee,
              usuario_email: targetEmail,
              tipo_empaque: newTipo,
              peso_kg: newWeight,
              estado_tib: resolvedStatus,
              estado_amex: 'en_almacen',
              tib_imagen_url: newImgUrl,
              tib_ticket_pdf_url: newTicketUrl,
              ubicacion_almacen: newUbicacion,
              creado_en: existing?.creado_en || item.creadoEn,
              actualizado_en: new Date().toISOString(),
            };

            if (hasUsuarioIdColumn && targetEmail === ADMIN_MASTER_EMAIL && superadminId) {
              recordObj.usuario_id = superadminId;
            }

            deltaRecordsToUpsert.push(recordObj);
            if (newConsignee) affectedConsignees.add(cleanExactString(newConsignee));
            if (existing?.nombre_consignatario) {
              affectedConsignees.add(cleanExactString(existing.nombre_consignatario));
            }
          }
        }
      }

      if (deltaRecordsToUpsert.length > 0) {
        for (let i = 0; i < deltaRecordsToUpsert.length; i += CHUNK) {
          const slice = deltaRecordsToUpsert.slice(i, i + CHUNK);
          await portalAdmin
            .from('paquetes_portal')
            .upsert(slice, { onConflict: 'numero_recibo_bodega' });
        }
        updatedFromTibCount = deltaRecordsToUpsert.length;

        // El trigger de base de datos (002 / 006) mantiene amex_portal_clientes sincronizado;
        // si existe la función RPC, se invoca de forma ligera como respaldo sin descargar filas a Node.js.
        if (typeof (portalAdmin as any).rpc === 'function') {
          await Promise.all(
            Array.from(affectedConsignees)
              .filter(Boolean)
              .map((cName) =>
                Promise.resolve(
                  portalAdmin.rpc('recalcular_consignatario_catalogo', { target_nombre: cName })
                ).catch(() => null)
              )
          );
        }
      }
    } catch (liveErr) {
      console.warn(`[syncTibPackagesToPortal] Aviso en sincronización delta (${sourceSummary}):`, liveErr);
    }
  }

  // 3. Pre-normalizar reglas de TODOS los clientes regulares activos para evitar guerras de escritura en cuentas compartidas
  const activeRegularClients = clientesList
    .filter((c) => {
      const email = c.email?.trim().toLowerCase();
      return Boolean(email && !isSuperadminEmail(email));
    })
    .map((c) => ({
      id: c.id as string | null,
      email: c.email.trim().toLowerCase() as string,
      rules: normalizeMatchingRules({
        exactConsignees: c.alias_palabras_clave,
        groupKeywords: c.palabras_clave_grupo,
      }),
    }));

  const activeClientByEmail = new Map(activeRegularClients.map((c) => [c.email, c]));

  const findOtherActiveOwner = (consigneeName: string | null | undefined, excludeEmail: string) => {
    for (const candidate of activeRegularClients) {
      if (candidate.email === excludeEmail) continue;
      if (
        matchesConsigneeRule(
          consigneeName,
          candidate.rules.exactConsignees,
          candidate.rules.groupKeywords
        )
      ) {
        return candidate;
      }
    }
    return null;
  };

  const regularClientsToProcess = isSpecificRegularClient
    ? (() => {
        const existing = activeRegularClients.filter((c) => c.email === specificTarget);
        if (existing.length > 0) return existing;
        // Si el cliente fue desactivado, procesar con reglas vacías para liberar sus paquetes.
        return specificTarget
          ? [{ id: null, email: specificTarget, rules: { exactConsignees: [], groupKeywords: [] } }]
          : [];
      })()
    : activeRegularClients;

  // 4. Ejecutar cruce diferencial en PostgreSQL por cada cliente regular usando el motor unificado
  for (const client of regularClientsToProcess) {
    const targetEmail = client.email;
    const { exactConsignees, groupKeywords } = client.rules;

    // Si se editó un cliente específico, liberar únicamente los paquetes que ya no coincidan con sus reglas actuales,
    // respetando a cualquier otro cliente activo que comparta el mismo consignatario (ej. cuentas compartidas).
    if (isSpecificRegularClient) {
      const currentClientPkgs: any[] = [];
      let pkgFrom = 0;
      while (true) {
        const { data: pagePkgs, error: pageErr } = await portalAdmin
          .from('paquetes_portal')
          .select('id, nombre_consignatario')
          .eq('usuario_email', targetEmail)
          .order('id', { ascending: true })
          .range(pkgFrom, pkgFrom + PAGE_SIZE - 1);

        if (pageErr) {
          throw new Error(`Error al leer paquetes del cliente ${targetEmail}: ${pageErr.message}`);
        }
        if (!pagePkgs || pagePkgs.length === 0) break;
        currentClientPkgs.push(...pagePkgs);
        if (pagePkgs.length < PAGE_SIZE) break;
        pkgFrom += PAGE_SIZE;
      }

      const idsToSuperadmin: string[] = [];
      const reassignByOwner = new Map<string, { id: string | null; ids: string[] }>();

      for (const pkg of currentClientPkgs) {
        if (matchesConsigneeRule(pkg.nombre_consignatario, exactConsignees, groupKeywords)) {
          continue;
        }
        const coOwner = findOtherActiveOwner(pkg.nombre_consignatario, targetEmail);
        if (coOwner) {
          let entry = reassignByOwner.get(coOwner.email);
          if (!entry) {
            entry = { id: coOwner.id, ids: [] };
            reassignByOwner.set(coOwner.email, entry);
          }
          entry.ids.push(pkg.id);
        } else {
          idsToSuperadmin.push(pkg.id);
        }
      }

      if (idsToSuperadmin.length > 0) {
        const resetPayload: Record<string, any> = {
          usuario_email: ADMIN_MASTER_EMAIL,
          actualizado_en: new Date().toISOString(),
        };
        if (hasUsuarioIdColumn) {
          resetPayload.usuario_id = superadminId;
        }
        for (let i = 0; i < idsToSuperadmin.length; i += UPDATE_ID_CHUNK) {
          const idChunk = idsToSuperadmin.slice(i, i + UPDATE_ID_CHUNK);
          const { error: resetErr } = await portalAdmin
            .from('paquetes_portal')
            .update(resetPayload)
            .in('id', idChunk);
          if (resetErr) {
            throw new Error(`Error al liberar paquetes de ${targetEmail}: ${resetErr.message}`);
          }
        }
      }

      for (const [coEmail, coData] of reassignByOwner.entries()) {
        const coPayload: Record<string, any> = {
          usuario_email: coEmail,
          actualizado_en: new Date().toISOString(),
        };
        if (hasUsuarioIdColumn && coData.id) {
          coPayload.usuario_id = coData.id;
        }
        for (let i = 0; i < coData.ids.length; i += UPDATE_ID_CHUNK) {
          const { error: coErr } = await portalAdmin
            .from('paquetes_portal')
            .update(coPayload)
            .in('id', coData.ids.slice(i, i + UPDATE_ID_CHUNK));
          if (coErr) {
            throw new Error(`Error al reasignar paquetes compartidos hacia ${coEmail}: ${coErr.message}`);
          }
        }
      }
    }

    const orFilter = buildPostgrestMatchingOrFilter(
      'nombre_consignatario',
      exactConsignees,
      groupKeywords
    );
    if (!orFilter) continue;

    // Consultar paquetes que coinciden pero aún no apuntan a targetEmail y filtrar aquellos
    // que ya pertenecen a otro cliente activo co-propietario (evita guerra de escritura en multi-cuenta).
    const idsToClaim: string[] = [];
    let matchFrom = 0;
    while (true) {
      const { data: matchedRows, error: matchErr } = await portalAdmin
        .from('paquetes_portal')
        .select('id, usuario_email, nombre_consignatario')
        .or(orFilter)
        .neq('usuario_email', targetEmail)
        .order('id', { ascending: true })
        .range(matchFrom, matchFrom + PAGE_SIZE - 1);

      if (matchErr) {
        throw new Error(`Error al buscar paquetes coincidentes para ${targetEmail}: ${matchErr.message}`);
      }
      if (!matchedRows || matchedRows.length === 0) break;

      for (const row of matchedRows) {
        const currentOwnerEmail = String(row.usuario_email || '').trim().toLowerCase();
        const currentOwner = activeClientByEmail.get(currentOwnerEmail);
        const ownedByValidCoOwner =
          Boolean(currentOwner) &&
          matchesConsigneeRule(
            row.nombre_consignatario,
            currentOwner!.rules.exactConsignees,
            currentOwner!.rules.groupKeywords
          );

        if (!ownedByValidCoOwner) {
          idsToClaim.push(row.id);
        }
      }

      if (matchedRows.length < PAGE_SIZE) break;
      matchFrom += PAGE_SIZE;
    }

    if (idsToClaim.length > 0) {
      const updatePayload: Record<string, any> = {
        usuario_email: targetEmail,
        actualizado_en: new Date().toISOString(),
      };
      if (hasUsuarioIdColumn && client.id) {
        updatePayload.usuario_id = client.id;
      }

      for (let i = 0; i < idsToClaim.length; i += UPDATE_ID_CHUNK) {
        const { error: claimErr } = await portalAdmin
          .from('paquetes_portal')
          .update(updatePayload)
          .in('id', idsToClaim.slice(i, i + UPDATE_ID_CHUNK));
        if (claimErr) {
          throw new Error(`Error al vincular paquetes para ${targetEmail}: ${claimErr.message}`);
        }
      }
    }

    if (hasUsuarioIdColumn && client.id) {
      await portalAdmin
        .from('paquetes_portal')
        .update({ usuario_id: client.id })
        .eq('usuario_email', targetEmail)
        .is('usuario_id', null);
    }
  }

  // 5. Asegurar que los paquetes del Superadmin tengan su usuario_id vinculado si la columna existe
  if (!isSpecificRegularClient && hasUsuarioIdColumn && superadminId) {
    await portalAdmin
      .from('paquetes_portal')
      .update({ usuario_id: superadminId })
      .eq('usuario_email', ADMIN_MASTER_EMAIL)
      .is('usuario_id', null);
  }

  // 6. Obtener conteos finales exactos
  const { count: totalTibCount } = await portalAdmin
    .from('paquetes_portal')
    .select('*', { count: 'exact', head: true });

  if (isSpecificRegularClient && specificTarget) {
    const { count: linkedCount } = await portalAdmin
      .from('paquetes_portal')
      .select('*', { count: 'exact', head: true })
      .eq('usuario_email', specificTarget);

    return {
      success: true,
      count: linkedCount || 0,
      totalTib: totalTibCount || 0,
      updatedFromTib: updatedFromTibCount,
    };
  }

  return {
    success: true,
    count: totalTibCount || 0,
    totalTib: totalTibCount || 0,
    updatedFromTib: updatedFromTibCount,
    sources: tibSources,
    sourceSummary,
    message: `Sincronización TIB completada (${(totalTibCount || 0).toLocaleString()} paquetes activos, ${updatedFromTibCount} actualizados · ${sourceSummary}).`,
  };
}
