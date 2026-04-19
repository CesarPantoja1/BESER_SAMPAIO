/**
 * SDDSyncButton — Floating button in the diagram editor area.
 * Appears in the top-right of the canvas when SDD project exists.
 *
 * Bidirectional sync:
 *   1. Reads the CURRENT class diagram from BESSER's editor (JSON model)
 *   2. Converts it to BUML code via BESSER's `/export-buml` endpoint
 *   3. Sends that BUML to the SDD `/sync-traceability` endpoint
 *   4. The traceability agent updates requirements + traceability
 */
import React, { useState } from 'react';
import { RefreshCw, Loader2 } from 'lucide-react';
import { toast } from 'react-toastify';
import { BACKEND_URL } from '../../../shared/constants/constant';

interface Props {
  /** Whether the sync button is visible */
  visible: boolean;
  /** Callback with the synced SDD project */
  onSynced: (project: any) => void;
  /** Gets the current editor model (provided by WorkspaceShell) */
  getCurrentModel: () => any | null;
  /** Gets the current diagram title */
  getDiagramTitle: () => string;
}

export const SDDSyncButton: React.FC<Props> = ({
  visible,
  onSynced,
  getCurrentModel,
  getDiagramTitle,
}) => {
  const [syncing, setSyncing] = useState(false);

  if (!visible) return null;

  const handleSync = async () => {
    if (syncing) return;
    setSyncing(true);

    try {
      // Step 1: Get the current diagram model from the editor
      const model = getCurrentModel();
      if (!model) {
        toast.error('No hay diagrama de clases activo en el editor');
        setSyncing(false);
        return;
      }

      const title = getDiagramTitle();

      // Step 2: Convert the editor's JSON model → BUML code via BESSER's export endpoint
      const exportRes = await fetch(`${BACKEND_URL}/export-buml`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json, text/plain, application/zip, */*',
        },
        body: JSON.stringify({
          title: title || 'SDD Class Diagram',
          model: model,
          generator: 'buml',
        }),
      });

      if (!exportRes.ok) {
        const errData = await exportRes.json().catch(() => ({ detail: exportRes.statusText }));
        toast.error(`Error exportando BUML: ${errData.detail || exportRes.statusText}`);
        setSyncing(false);
        return;
      }

      // Get the BUML code as text
      const bumlBlob = await exportRes.blob();
      const bumlCode = await bumlBlob.text();

      if (!bumlCode || bumlCode.length < 20) {
        toast.error('No se pudo generar el código BUML del diagrama');
        setSyncing(false);
        return;
      }

      // Step 3: Send BUML to SDD sync-traceability endpoint
      const syncRes = await fetch(`${BACKEND_URL}/sdd/sync-traceability`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          buml_code: bumlCode,
          change_description: 'Cambio manual desde el editor visual de BESSER',
        }),
      });

      if (!syncRes.ok) {
        const errData = await syncRes.json().catch(() => ({ detail: syncRes.statusText }));
        toast.error(`Error en sincronización: ${errData.detail || syncRes.statusText}`);
        setSyncing(false);
        return;
      }

      const result = await syncRes.json();
      onSynced(result);
      toast.success('🔄 Trazabilidad sincronizada con los cambios del editor');
    } catch (e: unknown) {
      toast.error(`❌ Sync error: ${e instanceof Error ? e.message : 'Error'}`);
    }

    setSyncing(false);
  };

  return (
    <button
      onClick={handleSync}
      disabled={syncing}
      title="Sincronizar cambios del diagrama con la trazabilidad SDD"
      className="fixed right-4 top-28 z-30 flex items-center gap-2 rounded-xl border border-indigo-500/30 bg-gradient-to-r from-indigo-600 to-purple-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg transition-all hover:shadow-xl hover:shadow-indigo-500/20 disabled:opacity-60"
    >
      {syncing ? (
        <>
          <Loader2 className="size-4 animate-spin" /> Sincronizando...
        </>
      ) : (
        <>
          <RefreshCw className="size-4" /> Sync SDD
        </>
      )}
    </button>
  );
};
