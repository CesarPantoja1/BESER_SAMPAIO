/**
 * SDDSidebar — Left-side project explorer panel (VSCode style)
 * Shows the SDD project directory tree and file actions.
 */
import React, { useState, useEffect } from 'react';
import {
  Zap, Key, ChevronDown, ChevronRight, FileText, Code, Link2, Download, Send,
  RefreshCw, Loader2, Settings, FolderOpen, X, Eye, Pencil,
} from 'lucide-react';
import { toast } from 'react-toastify';
import {
  type SDDProject,
  type SDDFileId,
  getSDDStatus,
  configureSDDKey,
  runSDDPipeline,
  applyVibeModeling,
  getProjectFiles,
  exportSDDProject,
  getSDDProject,
} from '../sddService';
import { type PipelineState, SDDPipelineDialog } from './SDDPipelineDialog';

interface SDDSidebarProps {
  open: boolean;
  onClose: () => void;
  onOpenFile: (fileId: SDDFileId, title: string, content: string) => void;
  onBumlGenerated: (bumlCode: string) => void;
  onProjectChanged: (project: SDDProject) => void;
}

export const SDDSidebar: React.FC<SDDSidebarProps> = ({
  open,
  onClose,
  onOpenFile,
  onBumlGenerated,
  onProjectChanged,
}) => {
  const [idea, setIdea] = useState('');
  const [project, setProject] = useState<SDDProject | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [vibeInput, setVibeInput] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [isConfigured, setIsConfigured] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [treeExpanded, setTreeExpanded] = useState(true);
  const [vibeExpanded, setVibeExpanded] = useState(false);

  // Pipeline dialog
  const [pipelineOpen, setPipelineOpen] = useState(false);
  const [pipelineState, setPipelineState] = useState<PipelineState>({
    analyst: 'idle', architect: 'idle', traceability: 'idle', log: [],
  });

  useEffect(() => {
    if (open) {
      getSDDStatus()
        .then((s) => {
          setIsConfigured(s.configured);
          if (s.has_project) {
            getSDDProject().then((p) => {
              setProject(p);
              onProjectChanged(p);
            }).catch(() => {});
          }
        })
        .catch(() => {});
    }
  }, [open]);

  const handleConfigure = async () => {
    if (!apiKey.trim()) return;
    try {
      await configureSDDKey(apiKey.trim());
      setIsConfigured(true);
      setShowSettings(false);
      toast.success('✅ Gemini API Key configurada');
    } catch (e: unknown) {
      toast.error(`❌ ${e instanceof Error ? e.message : 'Error'}`);
    }
  };

  const handleGenerate = async () => {
    if (!idea.trim() || isProcessing) return;
    setIsProcessing(true);

    // Open pipeline dialog
    const initState: PipelineState = { analyst: 'active', architect: 'idle', traceability: 'idle', log: ['🔄 Iniciando pipeline SDD...', `📝 Idea: "${idea.trim()}"`, ''] };
    setPipelineState(initState);
    setPipelineOpen(true);

    // Simulate step transitions (server runs them sequentially)
    const t1 = setTimeout(() => {
      setPipelineState((prev) => ({
        ...prev,
        analyst: 'active',
        log: [...prev.log, '🔄 [Analista] Analizando idea...', '   → Extrayendo reglas de negocio', '   → Generando requisitos funcionales y no funcionales'],
      }));
    }, 2000);
    const t2 = setTimeout(() => {
      setPipelineState((prev) => ({
        ...prev,
        analyst: 'done',
        architect: 'active',
        log: [...prev.log, '✅ [Analista] requirements.md generado', '', '🔄 [Arquitecto] Diseñando diagrama de clases BUML...', '   → Analizando requisitos', '   → Generando código Python B-UML'],
      }));
    }, 12000);
    const t3 = setTimeout(() => {
      setPipelineState((prev) => ({
        ...prev,
        architect: 'done',
        traceability: 'active',
        log: [...prev.log, '✅ [Arquitecto] design.md + BUML generados', '', '🔄 [Trazabilidad] Vinculando artefactos...', '   → BR → REQ → Clases BUML'],
      }));
    }, 25000);

    try {
      const result = await runSDDPipeline(idea.trim());
      clearTimeout(t1); clearTimeout(t2); clearTimeout(t3);
      setPipelineState({
        analyst: 'done', architect: 'done', traceability: 'done',
        log: [...pipelineState.log,
          '✅ [Analista] requirements.md generado',
          '✅ [Arquitecto] design.md + BUML generados',
          '✅ [Trazabilidad] traceability.md generado',
          '', '🎉 ¡Pipeline completado exitosamente!'],
      });
      setProject(result);
      onProjectChanged(result);
      // Auto-import BUML to editor
      if (result.buml_code) {
        onBumlGenerated(result.buml_code);
      }
    } catch (e: unknown) {
      clearTimeout(t1); clearTimeout(t2); clearTimeout(t3);
      setPipelineState((prev) => {
        const next = { ...prev, log: [...prev.log, `❌ Error: ${e instanceof Error ? e.message : 'Error'}`] };
        (Object.keys(next) as string[]).forEach((k) => {
          if (k !== 'log' && next[k as keyof PipelineState] === 'active') {
            (next as any)[k] = 'error';
          }
        });
        return next;
      });
    }
    setIsProcessing(false);
  };

  const handleVibe = async () => {
    if (!vibeInput.trim() || isProcessing) return;
    setIsProcessing(true);
    try {
      const result = await applyVibeModeling(vibeInput.trim());
      setProject(result);
      onProjectChanged(result);
      setVibeInput('');
      if (result.buml_code) onBumlGenerated(result.buml_code);
      toast.success('✅ Cambio aplicado via Vibe Modeling');
    } catch (e: unknown) {
      toast.error(`❌ ${e instanceof Error ? e.message : 'Error'}`);
    }
    setIsProcessing(false);
  };

  const handleExport = async () => {
    try {
      const data = await exportSDDProject();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${project?.project_name || 'sdd_project'}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('📦 Proyecto exportado');
    } catch (e: unknown) {
      toast.error(`❌ ${e instanceof Error ? e.message : 'Error'}`);
    }
  };

  const files = project ? getProjectFiles(project) : [];
  const fileIcons: Record<SDDFileId, React.ReactNode> = {
    requirements: <FileText className="size-3.5 text-blue-400" />,
    design: <Pencil className="size-3.5 text-purple-400" />,
    buml: <Code className="size-3.5 text-emerald-400" />,
    traceability: <Link2 className="size-3.5 text-amber-400" />,
  };

  if (!open) return null;

  return (
    <>
      <div className="flex h-full w-72 shrink-0 flex-col border-r border-border bg-card animate-in slide-in-from-left duration-200">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <div className="flex items-center gap-2">
            <Zap className="size-4 text-indigo-400" />
            <span className="text-xs font-bold tracking-wide">AI-SDD Studio</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setShowSettings(!showSettings)}
              className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              title="Configuración API Key"
            >
              <Settings className="size-3.5" />
            </button>
            <button
              onClick={onClose}
              className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>

        {/* Settings section */}
        {showSettings && (
          <div className="border-b border-border bg-muted/30 px-3 py-3">
            <div className="mb-2 flex items-center gap-1.5">
              <Key className="size-3 text-amber-400" />
              <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Gemini API Key</span>
            </div>
            <div className="flex gap-1.5">
              <input
                type="password"
                placeholder={isConfigured ? '••••••••••••' : 'API Key...'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleConfigure()}
                className="flex-1 rounded-md border border-border bg-background px-2 py-1 text-xs outline-none transition-colors focus:border-indigo-500"
              />
              <button onClick={handleConfigure} className="rounded-md bg-indigo-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-indigo-500">
                {isConfigured ? 'Cambiar' : 'Guardar'}
              </button>
            </div>
            {isConfigured && <p className="mt-1 text-[10px] text-emerald-400">✓ Configurada</p>}
          </div>
        )}

        <div className="flex-1 overflow-y-auto">
          {/* Idea input */}
          <div className="border-b border-border p-3">
            <span className="mb-2 block text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
              💡 Nueva Idea
            </span>
            <textarea
              placeholder="Describe tu idea de software..."
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              disabled={isProcessing || !isConfigured}
              className="mb-2 w-full resize-none rounded-md border border-border bg-background p-2 text-xs outline-none transition-colors placeholder:text-muted-foreground/50 focus:border-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
              rows={3}
            />
            <button
              onClick={handleGenerate}
              disabled={isProcessing || !isConfigured || !idea.trim()}
              className="flex w-full items-center justify-center gap-1.5 rounded-md bg-gradient-to-r from-indigo-600 to-purple-600 py-1.5 text-xs font-semibold text-white transition-all hover:shadow-md disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isProcessing ? <Loader2 className="size-3 animate-spin" /> : <Zap className="size-3" />}
              {isProcessing ? 'Procesando...' : 'Generar'}
            </button>
          </div>

          {/* Project file tree */}
          {files.length > 0 && (
            <div className="border-b border-border">
              <button
                onClick={() => setTreeExpanded(!treeExpanded)}
                className="flex w-full items-center gap-1.5 px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-widest text-muted-foreground transition-colors hover:bg-muted/30"
              >
                {treeExpanded ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
                <FolderOpen className="size-3" />
                <span className="flex-1">{project?.project_name || 'Proyecto SDD'}</span>
                <button
                  onClick={(e) => { e.stopPropagation(); handleExport(); }}
                  className="rounded p-0.5 text-muted-foreground hover:text-foreground"
                  title="Exportar proyecto"
                >
                  <Download className="size-3" />
                </button>
              </button>
              {treeExpanded && (
                <div className="pb-1">
                  {files.map((f) => (
                    <button
                      key={f.id}
                      onClick={() => onOpenFile(f.id, f.name, f.content)}
                      className="flex w-full items-center gap-2 px-5 py-1 text-left text-xs text-muted-foreground transition-colors hover:bg-indigo-500/10 hover:text-foreground"
                    >
                      {fileIcons[f.id] || <FileText className="size-3.5" />}
                      <span className="flex-1 truncate">{f.name}</span>
                      <span className="rounded bg-muted px-1 py-0.5 text-[9px] font-bold">{f.badge}</span>
                      <Eye className="size-3 opacity-0 group-hover:opacity-100" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Vibe Modeling */}
          {project?.buml_code && (
            <div className="border-b border-border">
              <button
                onClick={() => setVibeExpanded(!vibeExpanded)}
                className="flex w-full items-center gap-1.5 px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-widest text-muted-foreground transition-colors hover:bg-muted/30"
              >
                {vibeExpanded ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
                <Pencil className="size-3" />
                Vibe Modeling
              </button>
              {vibeExpanded && (
                <div className="px-3 pb-3">
                  <p className="mb-2 text-[10px] text-muted-foreground">
                    Modifica el diagrama con lenguaje natural
                  </p>
                  <div className="flex gap-1.5">
                    <input
                      placeholder="Ej: Agregar atributo email a Usuario"
                      value={vibeInput}
                      onChange={(e) => setVibeInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleVibe()}
                      disabled={isProcessing}
                      className="flex-1 rounded-md border border-border bg-background px-2 py-1.5 text-xs outline-none transition-colors placeholder:text-muted-foreground/50 focus:border-indigo-500 disabled:opacity-40"
                    />
                    <button
                      onClick={handleVibe}
                      disabled={isProcessing || !vibeInput.trim()}
                      className="rounded-md bg-indigo-600 p-1.5 text-white hover:bg-indigo-500 disabled:opacity-40"
                    >
                      <Send className="size-3" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Pipeline dialog */}
      <SDDPipelineDialog
        open={pipelineOpen}
        state={pipelineState}
        onClose={() => setPipelineOpen(false)}
      />
    </>
  );
};
