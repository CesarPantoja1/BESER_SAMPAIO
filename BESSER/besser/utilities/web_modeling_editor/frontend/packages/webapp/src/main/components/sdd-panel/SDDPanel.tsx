/**
 * SDDPanel — Main AI-SDD Panel Component
 * ========================================
 *
 * Provides the full SDD workflow within BESSER:
 * - Idea input → Pipeline execution
 * - Project file tree (requirements.md, design.md, buml, traceability.md)
 * - File viewer with markdown rendering
 * - Vibe Modeling chat
 * - Sync button for manual editor changes
 * - Gemini API key configuration
 */

import React, { useState, useEffect, useRef, useContext } from 'react';
import styled from 'styled-components';
import { toast } from 'react-toastify';
import { ApollonEditorContext } from '../apollon-editor-component/apollon-editor-context';
import {
  SDDProject,
  SDDFile,
  SDDFileId,
  getSDDStatus,
  configureSDDKey,
  runSDDPipeline,
  applyVibeModeling,
  syncFromEditor,
  getProjectFiles,
  exportSDDProject,
} from '../../services/sdd/sddService';

// ─── Styled Components ──────────────────────────────────────────

const PanelOverlay = styled.div<{ $visible: boolean }>`
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  z-index: 2000;
  display: ${(p) => (p.$visible ? 'flex' : 'none')};
  justify-content: flex-end;
`;

const PanelContainer = styled.div`
  width: 520px;
  height: 100vh;
  background: #1a1b2e;
  color: #e2e8f0;
  display: flex;
  flex-direction: column;
  box-shadow: -4px 0 24px rgba(0, 0, 0, 0.3);
  animation: slideIn 0.3s ease;

  @keyframes slideIn {
    from { transform: translateX(100%); }
    to { transform: translateX(0); }
  }
`;

const PanelHeader = styled.div`
  padding: 16px 20px;
  background: linear-gradient(135deg, #667eea, #764ba2);
  display: flex;
  align-items: center;
  justify-content: space-between;

  .header-left {
    display: flex;
    align-items: center;
    gap: 10px;
    font-weight: 700;
    font-size: 15px;
  }

  .close-btn {
    background: rgba(255,255,255,0.2);
    border: none;
    color: white;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    cursor: pointer;
    font-size: 16px;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.2s;

    &:hover { background: rgba(255,255,255,0.3); }
  }
`;

const PanelBody = styled.div`
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;

  &::-webkit-scrollbar { width: 6px; }
  &::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.15); border-radius: 3px; }
`;

const Section = styled.div`
  padding: 16px 20px;
  border-bottom: 1px solid rgba(255,255,255,0.06);
`;

const SectionTitle = styled.h3`
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #94a3b8;
  margin: 0 0 12px;
  display: flex;
  align-items: center;
  gap: 6px;
`;

const IdeaInput = styled.textarea`
  width: 100%;
  min-height: 80px;
  padding: 12px;
  border: 1px solid rgba(255,255,255,0.12);
  border-radius: 10px;
  background: rgba(255,255,255,0.04);
  color: #e2e8f0;
  font-size: 13px;
  font-family: inherit;
  resize: vertical;
  outline: none;
  transition: border-color 0.2s;

  &:focus { border-color: #667eea; }
  &::placeholder { color: #64748b; }
`;

const PrimaryButton = styled.button`
  width: 100%;
  padding: 12px;
  background: linear-gradient(135deg, #667eea, #764ba2);
  color: white;
  border: none;
  border-radius: 10px;
  font-weight: 600;
  font-size: 13px;
  cursor: pointer;
  margin-top: 10px;
  transition: all 0.2s;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;

  &:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 4px 16px rgba(102,126,234,0.4); }
  &:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }
`;

const SecondaryButton = styled.button`
  padding: 8px 14px;
  background: rgba(255,255,255,0.06);
  color: #94a3b8;
  border: 1px solid rgba(255,255,255,0.1);
  border-radius: 8px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  display: flex;
  align-items: center;
  gap: 6px;

  &:hover:not(:disabled) { background: rgba(255,255,255,0.1); color: white; }
  &:disabled { opacity: 0.4; cursor: not-allowed; }
`;

const FileTree = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const FileItem = styled.div<{ $active?: boolean }>`
  padding: 8px 12px;
  border-radius: 6px;
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  font-size: 13px;
  background: ${(p) => (p.$active ? 'rgba(102,126,234,0.15)' : 'transparent')};
  color: ${(p) => (p.$active ? '#818cf8' : '#94a3b8')};
  transition: all 0.15s;

  &:hover { background: rgba(255,255,255,0.04); }

  .badge {
    margin-left: auto;
    font-size: 10px;
    padding: 2px 6px;
    border-radius: 4px;
    background: rgba(255,255,255,0.08);
    font-weight: 600;
  }
`;

const FileViewer = styled.div`
  padding: 16px;
  background: rgba(0,0,0,0.2);
  border-radius: 8px;
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 400px;
  overflow-y: auto;
  color: #cbd5e1;
  margin-top: 8px;

  &::-webkit-scrollbar { width: 4px; }
  &::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.15); border-radius: 2px; }
`;

const PipelineSteps = styled.div`
  display: flex;
  gap: 4px;
  align-items: center;
`;

const PipelineStep = styled.div<{ $status: 'idle' | 'active' | 'done' | 'error' }>`
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 6px 10px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 600;
  background: ${({ $status }) => {
    switch ($status) {
      case 'active': return 'rgba(102,126,234,0.2)';
      case 'done': return 'rgba(52,211,153,0.15)';
      case 'error': return 'rgba(239,68,68,0.15)';
      default: return 'rgba(255,255,255,0.04)';
    }
  }};
  color: ${({ $status }) => {
    switch ($status) {
      case 'active': return '#818cf8';
      case 'done': return '#34d399';
      case 'error': return '#f87171';
      default: return '#64748b';
    }
  }};

  .step-connector {
    width: 12px;
    height: 2px;
    background: rgba(255,255,255,0.1);
  }
`;

const ChatArea = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 8px;

  input {
    flex: 1;
    padding: 10px 14px;
    border: 1px solid rgba(255,255,255,0.12);
    border-radius: 20px;
    background: rgba(255,255,255,0.04);
    color: #e2e8f0;
    font-size: 13px;
    outline: none;

    &:focus { border-color: #667eea; }
    &::placeholder { color: #64748b; }
  }

  button {
    padding: 10px 16px;
    background: linear-gradient(135deg, #667eea, #764ba2);
    color: white;
    border: none;
    border-radius: 20px;
    font-weight: 600;
    font-size: 12px;
    cursor: pointer;
    white-space: nowrap;

    &:hover:not(:disabled) { box-shadow: 0 2px 12px rgba(102,126,234,0.4); }
    &:disabled { opacity: 0.5; cursor: not-allowed; }
  }
`;

const ConfigInput = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 8px;

  input {
    flex: 1;
    padding: 10px 14px;
    border: 1px solid rgba(255,255,255,0.12);
    border-radius: 8px;
    background: rgba(255,255,255,0.04);
    color: #e2e8f0;
    font-size: 13px;
    outline: none;

    &:focus { border-color: #667eea; }
  }
`;

const SyncBar = styled.div`
  display: flex;
  gap: 8px;
  align-items: center;
`;

// ─── Component ──────────────────────────────────────────────────

interface SDDPanelProps {
  visible: boolean;
  onClose: () => void;
}

type PipelineStatus = 'idle' | 'active' | 'done' | 'error';

export const SDDPanel: React.FC<SDDPanelProps> = ({ visible, onClose }) => {
  // State
  const [idea, setIdea] = useState('');
  const [project, setProject] = useState<SDDProject | null>(null);
  const [activeFile, setActiveFile] = useState<SDDFileId | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [vibeInput, setVibeInput] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [isConfigured, setIsConfigured] = useState(false);
  const [pipelineSteps, setPipelineSteps] = useState<Record<string, PipelineStatus>>({
    analyst: 'idle',
    architect: 'idle',
    traceability: 'idle',
  });

  const { editor } = useContext(ApollonEditorContext);

  // Check status on mount
  useEffect(() => {
    if (visible) {
      getSDDStatus()
        .then((status) => {
          setIsConfigured(status.configured);
          if (status.has_project) {
            // Load existing project
            import('../../services/sdd/sddService').then(({ getSDDProject }) => {
              getSDDProject().then(setProject).catch(() => {});
            });
          }
        })
        .catch(() => {});
    }
  }, [visible]);

  // ─── Handlers ─────────────────────────────────────────────────

  const handleConfigure = async () => {
    if (!apiKey.trim()) return;
    try {
      await configureSDDKey(apiKey.trim());
      setIsConfigured(true);
      toast.success('✅ Gemini API Key configurada');
    } catch (e: any) {
      toast.error(`❌ ${e.message}`);
    }
  };

  const handleGenerate = async () => {
    if (!idea.trim() || isProcessing) return;
    setIsProcessing(true);
    setPipelineSteps({ analyst: 'active', architect: 'idle', traceability: 'idle' });

    try {
      // The backend runs the full pipeline, we simulate step progress
      setPipelineSteps({ analyst: 'active', architect: 'idle', traceability: 'idle' });
      const result = await runSDDPipeline(idea.trim());
      setPipelineSteps({ analyst: 'done', architect: 'done', traceability: 'done' });
      setProject(result);
      setActiveFile('requirements');
      toast.success('✅ ¡Pipeline SDD completo!');
    } catch (e: any) {
      setPipelineSteps((prev) => ({
        ...prev,
        analyst: prev.analyst === 'active' ? 'error' : prev.analyst,
        architect: prev.architect === 'active' ? 'error' : prev.architect,
        traceability: prev.traceability === 'active' ? 'error' : prev.traceability,
      }));
      toast.error(`❌ ${e.message}`);
    }
    setIsProcessing(false);
  };

  const handleVibeModeling = async () => {
    if (!vibeInput.trim() || isProcessing) return;
    setIsProcessing(true);
    try {
      const result = await applyVibeModeling(vibeInput.trim());
      setProject(result);
      setVibeInput('');
      toast.success('✅ Cambio aplicado via Vibe Modeling');
    } catch (e: any) {
      toast.error(`❌ ${e.message}`);
    }
    setIsProcessing(false);
  };

  const handleSync = async () => {
    if (!project?.buml_code || isProcessing) return;
    // In a real implementation, we'd read the current model from the editor
    // and convert it to BUML code. For now, we use the stored BUML.
    setIsProcessing(true);
    try {
      const result = await syncFromEditor(project.buml_code);
      setProject(result);
      toast.success('🔄 Trazabilidad sincronizada');
    } catch (e: any) {
      toast.error(`❌ ${e.message}`);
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
    } catch (e: any) {
      toast.error(`❌ ${e.message}`);
    }
  };

  // ─── Derived state ────────────────────────────────────────────

  const files = project ? getProjectFiles(project) : [];
  const activeFileData = files.find((f) => f.id === activeFile);

  // ─── Render ───────────────────────────────────────────────────

  return (
    <PanelOverlay $visible={visible} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <PanelContainer>
        <PanelHeader>
          <div className="header-left">
            <span>⚡</span>
            <span>AI-SDD Studio</span>
          </div>
          <button className="close-btn" onClick={onClose}>
            ✕
          </button>
        </PanelHeader>

        <PanelBody>
          {/* API Key Configuration */}
          {!isConfigured && (
            <Section>
              <SectionTitle>🔑 Configuración</SectionTitle>
              <p style={{ fontSize: 12, color: '#64748b', margin: '0 0 8px' }}>
                Ingresa tu API Key de Gemini para habilitar los agentes IA
              </p>
              <ConfigInput>
                <input
                  type="password"
                  placeholder="Gemini API Key..."
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleConfigure()}
                />
                <SecondaryButton onClick={handleConfigure}>Guardar</SecondaryButton>
              </ConfigInput>
            </Section>
          )}

          {/* Pipeline */}
          <Section>
            <SectionTitle>🚀 Pipeline de Generación</SectionTitle>
            <PipelineSteps>
              <PipelineStep $status={pipelineSteps.analyst}>
                🔍 Analista
              </PipelineStep>
              <div style={{ width: 12, height: 2, background: 'rgba(255,255,255,0.1)' }} />
              <PipelineStep $status={pipelineSteps.architect}>
                🏗️ Arquitecto
              </PipelineStep>
              <div style={{ width: 12, height: 2, background: 'rgba(255,255,255,0.1)' }} />
              <PipelineStep $status={pipelineSteps.traceability}>
                🔗 Trazabilidad
              </PipelineStep>
            </PipelineSteps>

            <IdeaInput
              placeholder="Describe tu idea de software aquí...&#10;Ej: 'Un sistema de gestión de pedidos con clientes, productos e inventario'"
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              disabled={isProcessing || !isConfigured}
            />
            <PrimaryButton onClick={handleGenerate} disabled={isProcessing || !isConfigured || !idea.trim()}>
              {isProcessing ? '⏳ Procesando...' : '⚡ Generar Especificación'}
            </PrimaryButton>
          </Section>

          {/* Project Tree */}
          {files.length > 0 && (
            <Section>
              <SectionTitle>🗂️ Directorio del Proyecto — {project?.project_name}</SectionTitle>
              <FileTree>
                {files.map((file) => (
                  <FileItem
                    key={file.id}
                    $active={activeFile === file.id}
                    onClick={() => setActiveFile(file.id)}
                  >
                    <span>{file.icon}</span>
                    <span>{file.name}</span>
                    <span className="badge">{file.badge}</span>
                  </FileItem>
                ))}
              </FileTree>

              {/* File Viewer */}
              {activeFileData && (
                <FileViewer>{activeFileData.content}</FileViewer>
              )}

              {/* Action buttons */}
              <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                <SecondaryButton onClick={handleExport}>
                  📦 Exportar
                </SecondaryButton>
                <SecondaryButton onClick={handleSync} disabled={isProcessing || !project?.buml_code}>
                  🔄 Sincronizar
                </SecondaryButton>
              </div>
            </Section>
          )}

          {/* Vibe Modeling Chat */}
          {project?.buml_code && (
            <Section>
              <SectionTitle>✏️ Vibe Modeling (BUML)</SectionTitle>
              <p style={{ fontSize: 11, color: '#64748b', margin: '0 0 8px' }}>
                Escribe un cambio en lenguaje natural para modificar el diagrama de clases BUML
              </p>
              <ChatArea>
                <input
                  placeholder="Ej: Agregar atributo teléfono a Usuario..."
                  value={vibeInput}
                  onChange={(e) => setVibeInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleVibeModeling()}
                  disabled={isProcessing}
                />
                <button onClick={handleVibeModeling} disabled={isProcessing || !vibeInput.trim()}>
                  Enviar
                </button>
              </ChatArea>
            </Section>
          )}
        </PanelBody>
      </PanelContainer>
    </PanelOverlay>
  );
};
