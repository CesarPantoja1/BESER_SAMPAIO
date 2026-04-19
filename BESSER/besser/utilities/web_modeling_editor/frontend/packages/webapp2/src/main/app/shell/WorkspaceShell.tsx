import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { UMLDiagramType } from '@besser/wme';
import { toast } from 'react-toastify';
import { Menu, X } from 'lucide-react';
import { useProject } from '../hooks/useProject';
import { toUMLDiagramType, type SupportedDiagramType } from '../../shared/types/project';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { updateDiagramModelThunk, switchDiagramTypeThunk, loadProjectThunk, bumpEditorRevision, selectActiveDiagram } from '../store/workspaceSlice';
import { useGitHubAuth } from '../../features/github/hooks/useGitHubAuth';
import { isDarkThemeEnabled, toggleTheme } from '../../shared/utils/theme-switcher';
import { ProjectStorageRepository } from '../../shared/services/storage/ProjectStorageRepository';
import { useImportDiagramToProjectWorkflow } from '../../features/import/useImportDiagram';
import { buildExportableProjectPayload } from '../../features/export/utils/projectExportUtils';
import {
  besserLibraryRepositoryLink,
  besserMainRepositoryLink,
  besserWMERepositoryLink,
} from '../../shared/constants/application-constants';
import { normalizeProjectName } from '../../shared/utils/projectName';
import { getWorkspaceContext } from '../../shared/utils/workspaceContext';
import { downloadFile, downloadJson } from '../../shared/utils/download';
import type { GenerationResult } from '../../features/generation/types';
import { JsonViewerModal } from '../../shared/components/json-viewer-modal/json-viewer-modal';
import { WorkspaceTopBar } from './WorkspaceTopBar';
import { DiagramTabs } from '../../features/editors/diagram-tabs/DiagramTabs';
import { WorkspaceSidebar } from './WorkspaceSidebar';
import { AboutDialog } from '../../shared/dialogs/AboutDialog';
import { AssistantImportDialog } from '../../features/assistant/components/AssistantImportDialog';
import { DeployDialog } from '../../features/deploy/dialogs/DeployDialog';
import { DeployResultDialog } from '../../features/deploy/dialogs/DeployResultDialog';
import type { GeneratorMenuMode, GeneratorType } from './workspace-types';
import { useDeployment } from './hooks/useDeployment';
import { useAssistantImport } from './hooks/useAssistantImport';
import { useProjectPreview } from './hooks/useProjectPreview';
import { useGitHubStar } from './hooks/useGitHubStar';
import { useDialogStates } from './hooks/useDialogStates';

// Lazy-loaded heavy panels and dialogs (only fetched when opened)
const GitHubSidebar = React.lazy(() =>
  import('../../features/github/components/GitHubSidebar').then((m) => ({ default: m.GitHubSidebar })),
);
const AssistantWorkspaceDrawer = React.lazy(() =>
  import('../../features/assistant/components/AssistantWorkspaceDrawer').then((m) => ({ default: m.AssistantWorkspaceDrawer })),
);
const FeedbackDialog = React.lazy(() =>
  import('../../shared/dialogs/FeedbackDialog').then((m) => ({ default: m.FeedbackDialog })),
);
const HelpGuideDialog = React.lazy(() =>
  import('../../shared/dialogs/HelpGuideDialog').then((m) => ({ default: m.HelpGuideDialog })),
);
// The keyboard toggle hook must be imported eagerly (it registers a global listener).
// KeyboardShortcutsDialog is imported statically alongside the hook to avoid Vite's
// mixed static/dynamic import warning (the module is already in this chunk).
import { KeyboardShortcutsDialog, useKeyboardShortcutsToggle } from '../../shared/dialogs/KeyboardShortcutsDialog';
import { CommandPalette, useCommandPaletteShortcut, buildDefaultActions } from '../../shared/components/command-palette/CommandPalette';
import { OnboardingChecklist } from '../../features/onboarding/OnboardingChecklist';
import { SDDSidebar } from '../../features/sdd/components/SDDSidebar';
import { SDDFileViewer, type SDDViewerFileId } from '../../features/sdd/components/SDDFileViewer';
import { SDDSyncButton } from '../../features/sdd/components/SDDSyncButton';
import type { SDDProject } from '../../features/sdd/sddService';
import { BACKEND_URL } from '../../shared/constants/constant';

export type { GeneratorType, GeneratorMenuMode } from './workspace-types';

const sanitizeRepoName = (name: string): string => {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
};

interface OnboardingHook {
  checklist: { createdClass: boolean; addedAttribute: boolean; createdRelationship: boolean; generatedCode: boolean; exploredTemplates: boolean; triedQualityCheck: boolean };
  checklistDismissed: boolean;
  checklistCompleted: number;
  checklistTotal: number;
  allChecklistDone: boolean;
  dismissChecklist: () => void;
  startTutorial: () => void;
  updateChecklist: (key: keyof OnboardingHook['checklist']) => void;
  [key: string]: unknown;
}

interface WorkspaceShellProps {
  children: React.ReactNode;
  onOpenProjectHub: () => void;
  onOpenTemplateDialog: () => void;
  onExportProject: () => void;
  onGenerate: (type: GeneratorType) => void;
  onQualityCheck: () => void;
  showQualityCheck?: boolean;
  generatorMode: GeneratorMenuMode;
  isGenerating?: boolean;
  onAssistantGenerate?: (type: GeneratorType, config?: unknown) => Promise<GenerationResult>;
  onboarding?: OnboardingHook;
}

export const WorkspaceShell: React.FC<WorkspaceShellProps> = ({
  children,
  onOpenProjectHub,
  onOpenTemplateDialog,
  onExportProject,
  onGenerate,
  onQualityCheck,
  showQualityCheck = false,
  generatorMode,
  isGenerating = false,
  onAssistantGenerate,
  onboarding,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const diagram = useAppSelector(selectActiveDiagram);
  const { currentProject, currentDiagramType, switchDiagramType, updateProject } = useProject();
  const {
    isAuthenticated,
    username,
    githubSession,
    login: githubLogin,
    logout: githubLogout,
    isLoading: githubLoading,
  } = useGitHubAuth();
  const importDiagramToProject = useImportDiagramToProjectWorkflow();

  // Local UI state
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [projectNameDraft, setProjectNameDraft] = useState(currentProject?.name ?? '');
  const [diagramTitleDraft, setDiagramTitleDraft] = useState(diagram?.title ?? '');
  const [isDarkTheme, setIsDarkTheme] = useState<boolean>(() => isDarkThemeEnabled());
  const [isGitHubSidebarOpen, setIsGitHubSidebarOpen] = useState(false);
  const [isAssistantWorkspaceOpen, setIsAssistantWorkspaceOpen] = useState(false);
  const [isSDDSidebarOpen, setIsSDDSidebarOpen] = useState(false);
  const [sddProject, setSDDProject] = useState<SDDProject | null>(null);
  const [sddOpenFile, setSDDOpenFile] = useState<{ id: SDDViewerFileId; title: string; content: string } | null>(null);

  // Derived values
  const activeUmlType = useMemo(
    () => toUMLDiagramType(currentDiagramType) ?? UMLDiagramType.ClassDiagram,
    [currentDiagramType],
  );
  const { isDeploymentAvailable } = getWorkspaceContext(
    location.pathname,
    currentProject?.currentDiagramType,
  );

  // Extracted hooks
  const {
    hasStarred,
    starLoading,
    handleToggleStar,
  } = useGitHubStar({ isAuthenticated, githubSession });

  const {
    isDeployDialogOpen,
    isDeployResultOpen,
    githubRepoName,
    githubRepoDescription,
    githubRepoPrivate,
    useExistingRepo,
    linkedRepo,
    commitMessage,
    isDeployingToRender,
    deploymentResult,
    setIsDeployDialogOpen,
    setIsDeployResultOpen,
    setGithubRepoName,
    setGithubRepoDescription,
    setGithubRepoPrivate,
    setCommitMessage,
    handleOpenDeployDialog,
    handlePublishToRender,
    handleCreateNewInstead,
  } = useDeployment({ currentProject, isDeploymentAvailable });

  const {
    assistantImportMode,
    assistantApiKey,
    assistantSelectedFile,
    assistantImportError,
    isAssistantImporting,
    setAssistantApiKey,
    openAssistantImportDialog,
    resetAssistantImportDialog,
    handleAssistantFileChange,
    handleAssistantImport,
  } = useAssistantImport({ currentProject });

  const {
    isProjectPreviewOpen,
    projectPreviewJson,
    projectBumlPreview,
    projectBumlPreviewError,
    isProjectBumlPreviewLoading,
    handleOpenProjectPreview,
    handleCopyProjectPreview,
    handleDownloadProjectPreview,
    handleRequestProjectBumlPreview,
    handleCloseProjectPreview,
    handleCopyProjectBumlPreview,
    handleDownloadProjectBumlPreview,
    generateProjectBumlPreview,
  } = useProjectPreview({ currentProject });

  const {
    isHelpDialogOpen,
    setIsHelpDialogOpen,
    isAboutDialogOpen,
    setIsAboutDialogOpen,
    isFeedbackDialogOpen,
    setIsFeedbackDialogOpen,
    isKeyboardShortcutsOpen,
    setIsKeyboardShortcutsOpen,
    isCommandPaletteOpen,
    setIsCommandPaletteOpen,
  } = useDialogStates();

  // Global keyboard shortcut listener: ? or Ctrl+/ opens the shortcuts overlay
  const openKeyboardShortcuts = useCallback(() => setIsKeyboardShortcutsOpen(true), [setIsKeyboardShortcutsOpen]);
  useKeyboardShortcutsToggle(openKeyboardShortcuts);

  // Global keyboard shortcut listener: Ctrl+K / Cmd+K opens the command palette
  const openCommandPalette = useCallback(() => setIsCommandPaletteOpen(true), [setIsCommandPaletteOpen]);
  useCommandPaletteShortcut(openCommandPalette);

  // Refs to avoid stale closures in event listeners
  const currentProjectRef = useRef(currentProject);
  currentProjectRef.current = currentProject;

  useEffect(() => {
    setProjectNameDraft(currentProject?.name ?? '');
  }, [currentProject?.id, currentProject?.name]);

  useEffect(() => {
    setDiagramTitleDraft(diagram?.title ?? '');
  }, [diagram?.id, diagram?.title]);

  /* ---- Assistant-driven export (JSON / BUML) ---- */
  useEffect(() => {
    const handleAssistantExport = async (e: Event) => {
      const format = (e as CustomEvent<{ format: string }>).detail?.format ?? 'json';
      const project = currentProjectRef.current;

      if (!project) {
        toast.error('Create or load a project first.');
        return;
      }

      const freshProject = ProjectStorageRepository.loadProject(project.id) || project;

      if (format === 'buml') {
        try {
          const buml = await generateProjectBumlPreview(freshProject);
          const normalizedName =
            normalizeProjectName(project.name || 'project')
              .toLowerCase()
              .replace(/[^a-z0-9_]/g, '_') || 'project';
          downloadFile(buml, `${normalizedName}_buml.py`, 'text/x-python');
          toast.success('Project exported as B-UML.');
        } catch (err) {
          toast.error(`B-UML export failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
        }
      } else {
        const exportData = {
          project: buildExportableProjectPayload(freshProject),
          exportedAt: new Date().toISOString(),
          version: '2.0.0',
        };
        const projectName = sanitizeRepoName(project.name || 'project') || 'project';
        downloadJson(exportData, `${projectName}_export.json`);
        toast.success('Project exported as JSON.');
      }
    };

    window.addEventListener('wme:assistant-export-project', handleAssistantExport);
    return () => window.removeEventListener('wme:assistant-export-project', handleAssistantExport);
  }, [generateProjectBumlPreview]);

  // Theme classes
  const shellBackgroundClass = isDarkTheme
    ? 'bg-[radial-gradient(120%_120%_at_0%_0%,hsl(var(--background))_0%,hsl(222_30%_9%)_45%,hsl(var(--background))_100%)] text-foreground'
    : 'bg-[radial-gradient(120%_120%_at_0%_0%,#d2e7df_0%,hsl(var(--background))_45%,#f7fafc_100%)] text-foreground';
  const headerBackgroundClass = isDarkTheme
    ? 'border-b border-border/70 bg-[linear-gradient(105deg,hsl(var(--background))_0%,hsl(222_30%_9%)_45%,hsl(222_25%_14%)_100%)]'
    : 'border-b border-brand/10 bg-[linear-gradient(105deg,#f0f9ff_0%,#fcfff5_45%,#edf6ff_100%)]';
  const outlineButtonClass = isDarkTheme
    ? 'border-border bg-card text-foreground hover:bg-accent hover:border-border'
    : 'border-border/60 bg-card hover:border-brand/25 hover:bg-brand/[0.03]';
  const primaryGenerateClass = `gap-2 ${outlineButtonClass}`;
  const sidebarBaseClass = isDarkTheme
    ? 'hidden shrink-0 border-r border-border/70 bg-card p-2.5 transition-all duration-200 md:flex md:flex-col md:gap-1.5'
    : 'hidden shrink-0 border-r border-border/50 bg-card p-2.5 transition-all duration-200 md:flex md:flex-col md:gap-1.5';
  const sidebarTitleClass = 'px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground';
  const sidebarDividerClass = 'my-2 border-t border-border/60';
  const sidebarToggleClass = isDarkTheme
    ? 'mt-auto flex items-center rounded-lg border border-border/60 bg-card p-2 transition-all duration-150 hover:border-border hover:bg-accent'
    : 'mt-auto flex items-center rounded-lg border border-border/60 bg-card p-2 transition-all duration-150 hover:border-brand/20 hover:bg-brand/[0.03]';
  const sidebarToggleTextClass = 'text-xs font-semibold text-foreground';

  // Mobile drawer sidebar uses the same styles but is always flex (never hidden)
  const mobileSidebarBaseClass = isDarkTheme
    ? 'flex shrink-0 flex-col gap-1.5 border-r border-border/70 bg-card p-2.5'
    : 'flex shrink-0 flex-col gap-1.5 border-r border-border/50 bg-card/90 p-2.5 backdrop-blur-sm';

  const closeMobileDrawer = useCallback(() => setIsMobileDrawerOpen(false), []);

  // Close mobile drawer on Escape key
  useEffect(() => {
    if (!isMobileDrawerOpen) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMobileDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isMobileDrawerOpen]);

  const handleNavigate = useCallback((path: string) => {
    navigate(path);
  }, [navigate]);

  const handleSwitchDiagramType = useCallback((type: SupportedDiagramType) => {
    if (location.pathname !== '/') {
      navigate('/');
    }
    dispatch(switchDiagramTypeThunk({ diagramType: type }));
  }, [location.pathname, navigate, dispatch]);

  const handleSwitchUml = useCallback((type: UMLDiagramType) => {
    if (location.pathname !== '/') {
      navigate('/');
    }
    // Don't skip the switch when the active UML type already matches AND we're on /
    if (location.pathname === '/' && activeUmlType === type && currentDiagramType !== 'GUINoCodeDiagram' && currentDiagramType !== 'QuantumCircuitDiagram') {
      return;
    }
    switchDiagramType(type);
  }, [location.pathname, navigate, activeUmlType, currentDiagramType, switchDiagramType]);

  // Wrappers that close mobile drawer after navigating
  const handleMobileSwitchUml = useCallback((type: UMLDiagramType) => {
    handleSwitchUml(type);
    setIsMobileDrawerOpen(false);
  }, [handleSwitchUml]);

  const handleMobileSwitchDiagramType = useCallback((type: SupportedDiagramType) => {
    handleSwitchDiagramType(type);
    setIsMobileDrawerOpen(false);
  }, [handleSwitchDiagramType]);

  const handleMobileNavigate = useCallback((path: string) => {
    handleNavigate(path);
    setIsMobileDrawerOpen(false);
  }, [handleNavigate]);

  const handleAssistantSwitchDiagram = async (diagramType: string): Promise<boolean> => {
    // Navigate to editor view if on a different page
    if (location.pathname !== '/') {
      navigate('/');
    }

    try {
      const supported = diagramType as SupportedDiagramType;
      await dispatch(switchDiagramTypeThunk({ diagramType: supported })).unwrap();
    } catch {
      toast.error(`Could not switch to ${diagramType}.`);
      return false;
    }

    await new Promise<void>((resolve) => {
      if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
        setTimeout(resolve, 0);
        return;
      }
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => resolve());
      });
    });

    return true;
  };

  const handleProjectRename = useCallback(() => {
    const normalized = normalizeProjectName(projectNameDraft);
    if (!normalized || !currentProject || normalized === currentProject.name) {
      setProjectNameDraft(currentProject?.name ?? '');
      return;
    }
    updateProject({ name: normalized });
  }, [projectNameDraft, currentProject, updateProject]);

  const handleDiagramRename = useCallback(() => {
    const normalized = diagramTitleDraft.trim();
    const currentTitle = diagram?.title ?? '';
    if (!normalized || normalized === currentTitle) {
      setDiagramTitleDraft(currentTitle);
      return;
    }
    dispatch(updateDiagramModelThunk({ title: normalized }));
  }, [diagramTitleDraft, diagram?.title, dispatch]);

  const handleToggleTheme = () => {
    toggleTheme();
    setIsDarkTheme(isDarkThemeEnabled());
  };

  const openExternalUrl = (url: string) => {
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleImportSingleDiagram = async () => {
    if (!currentProject) {
      toast.error('Create or load a project first.');
      return;
    }

    try {
      const result = await importDiagramToProject();
      toast.success(result.message);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      if (message.toLowerCase().includes('cancel')) {
        return;
      }
      toast.error(`Import failed: ${message}`);
    }
  };

  // Command palette actions
  const commandPaletteActions = useMemo(
    () =>
      buildDefaultActions({
        onSwitchToClassDiagram: () => handleSwitchUml(UMLDiagramType.ClassDiagram),
        onSwitchToStateMachine: () => handleSwitchUml(UMLDiagramType.StateMachineDiagram),
        onSwitchToObjectDiagram: () => handleSwitchUml(UMLDiagramType.ObjectDiagram),
        onSwitchToGUIEditor: () => handleSwitchDiagramType('GUINoCodeDiagram'),
        onSwitchToAgentDiagram: () => handleSwitchUml(UMLDiagramType.AgentDiagram),
        onSwitchToQuantumCircuit: () => handleSwitchDiagramType('QuantumCircuitDiagram'),
        onGoToSettings: () => handleNavigate('/project-settings'),
        onExportJSON: () => onExportProject(),
        onExportBUML: () => onExportProject(),
        onQualityCheck,
      }),
    [handleSwitchUml, handleSwitchDiagramType, handleNavigate, onExportProject, onQualityCheck],
  );

  return (
    <div className={`flex h-screen flex-col overflow-hidden ${shellBackgroundClass}`}>
      <WorkspaceTopBar
        isDarkTheme={isDarkTheme}
        headerBackgroundClass={headerBackgroundClass}
        outlineButtonClass={outlineButtonClass}
        primaryGenerateClass={primaryGenerateClass}
        showQualityCheck={showQualityCheck}
        generatorMode={generatorMode}
        isGenerating={isGenerating}
        locationPath={location.pathname}
        activeUmlType={activeUmlType}
        isAuthenticated={isAuthenticated}
        username={username || undefined}
        githubLoading={githubLoading}
        hasProject={Boolean(currentProject)}
        isDeploymentAvailable={isDeploymentAvailable}
        onOpenProjectHub={onOpenProjectHub}
        onOpenTemplateDialog={onOpenTemplateDialog}
        onExportProject={onExportProject}
        onImportSingleDiagram={handleImportSingleDiagram}
        onOpenAssistantImportImage={() => openAssistantImportDialog('image')}
        onOpenAssistantImportKg={() => openAssistantImportDialog('kg')}
        onOpenProjectPreview={handleOpenProjectPreview}
        onGenerate={onGenerate}
        onQualityCheck={onQualityCheck}
        onToggleTheme={handleToggleTheme}
        onGitHubLogin={githubLogin}
        onGitHubLogout={githubLogout}
        onOpenGitHubSidebar={() => setIsGitHubSidebarOpen((previous) => !previous)}
        hasStarred={hasStarred}
        starLoading={starLoading}
        onToggleStar={handleToggleStar}
        onOpenDeployDialog={handleOpenDeployDialog}
        onOpenHelpDialog={() => setIsHelpDialogOpen(true)}
        onOpenAboutDialog={() => setIsAboutDialogOpen(true)}
        onOpenFeedback={() => setIsFeedbackDialogOpen(true)}
        onOpenKeyboardShortcuts={openKeyboardShortcuts}
        onShowWelcomeGuide={onboarding?.startTutorial}
        activeDiagramType={currentProject?.currentDiagramType ?? 'ClassDiagram'}
        onSwitchUml={handleSwitchUml}
        onSwitchDiagramType={handleSwitchDiagramType}
        onNavigate={handleNavigate}
        projectNameDraft={projectNameDraft}
        onProjectNameDraftChange={setProjectNameDraft}
        onProjectRename={handleProjectRename}
        onOpenSDD={() => setIsSDDSidebarOpen(prev => !prev)}
      />

      {/* Mobile hamburger button - visible only below md breakpoint */}
      <button
        type="button"
        className="md:hidden fixed top-2 left-2 z-50 p-2 rounded-lg bg-card shadow-lg border border-border"
        onClick={() => setIsMobileDrawerOpen((prev) => !prev)}
        aria-label={isMobileDrawerOpen ? 'Close navigation' : 'Open navigation'}
      >
        {isMobileDrawerOpen ? <X size={24} /> : <Menu size={24} />}
      </button>

      {/* Mobile slide-in drawer overlay */}
      <div
        className={`fixed inset-0 z-40 md:hidden transition-opacity duration-300 ${
          isMobileDrawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Backdrop */}
        <div
          className="absolute inset-0 bg-black/50"
          onClick={closeMobileDrawer}
          aria-hidden="true"
        />
        {/* Drawer panel */}
        <div
          className={`relative h-full w-64 shadow-xl overflow-y-auto transition-transform duration-300 ${
            isMobileDrawerOpen ? 'translate-x-0' : '-translate-x-full'
          } bg-background`}
        >
          {/* Close button inside drawer */}
          <div className={`flex items-center justify-between p-3 border-b ${isDarkTheme ? 'border-slate-700' : 'border-slate-200'}`}>
            <span className={`text-sm font-semibold ${isDarkTheme ? 'text-slate-200' : 'text-slate-700'}`}>Navigation</span>
            <button
              type="button"
              className="p-1 rounded text-muted-foreground hover:bg-muted"
              onClick={closeMobileDrawer}
              aria-label="Close navigation"
            >
              <X size={18} />
            </button>
          </div>
          {/* Sidebar content rendered expanded for mobile */}
          <WorkspaceSidebar
            isDarkTheme={isDarkTheme}
            isSidebarExpanded={true}
            sidebarBaseClass={mobileSidebarBaseClass}
            sidebarTitleClass={sidebarTitleClass}
            sidebarDividerClass={sidebarDividerClass}
            sidebarToggleClass={sidebarToggleClass}
            sidebarToggleTextClass={sidebarToggleTextClass}
            locationPath={location.pathname}
            activeUmlType={activeUmlType}
            activeDiagramType={currentProject?.currentDiagramType ?? 'ClassDiagram'}
            project={currentProject}
            onSwitchUml={handleMobileSwitchUml}
            onSwitchDiagramType={handleMobileSwitchDiagramType}
            onNavigate={handleMobileNavigate}
            onToggleExpanded={closeMobileDrawer}
          />
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <WorkspaceSidebar
          isDarkTheme={isDarkTheme}
          isSidebarExpanded={isSidebarExpanded}
          sidebarBaseClass={sidebarBaseClass}
          sidebarTitleClass={sidebarTitleClass}
          sidebarDividerClass={sidebarDividerClass}
          sidebarToggleClass={sidebarToggleClass}
          sidebarToggleTextClass={sidebarToggleTextClass}
          locationPath={location.pathname}
          activeUmlType={activeUmlType}
          activeDiagramType={currentProject?.currentDiagramType ?? 'ClassDiagram'}
          project={currentProject}
          onSwitchUml={handleSwitchUml}
          onSwitchDiagramType={handleSwitchDiagramType}
          onNavigate={handleNavigate}
          onToggleExpanded={() => setIsSidebarExpanded((previous) => !previous)}
        />

        {/* AI-SDD Left Sidebar */}
        {isSDDSidebarOpen && (
          <SDDSidebar
            open={isSDDSidebarOpen}
            onClose={() => setIsSDDSidebarOpen(false)}
            onOpenFile={(fileId, title, content) => {
              setSDDOpenFile({ id: fileId, title, content });
            }}
            onBumlGenerated={async (bumlCode: string) => {
              try {
                // 1. Convert BUML → JSON diagram via BESSER's existing endpoint
                const blob = new Blob([bumlCode], { type: 'text/x-python' });
                const file = new File([blob], 'sdd_class_diagram.py', { type: 'text/x-python' });
                const formData = new FormData();
                formData.append('buml_file', file);

                const res = await fetch(`${BACKEND_URL}/get-json-model`, {
                  method: 'POST',
                  body: formData,
                });

                if (!res.ok) {
                  const errData = await res.json().catch(() => ({ detail: res.statusText }));
                  console.error('[SDD] BUML→JSON conversion failed:', errData);
                  toast.error(`Error al convertir BUML: ${errData.detail || res.statusText}`);
                  return;
                }

                const data = await res.json();
                const diagramData = data.project?.ClassDiagram || data;
                const model = diagramData?.model;

                if (!model) {
                  toast.error('No se pudo extraer el modelo del BUML');
                  return;
                }

                // 2. Use the same import flow as BESSER templates:
                //    Save diagram into ProjectStorageRepository → reload via Redux
                const { uuid } = await import('../../shared/utils/uuid');

                const project = ProjectStorageRepository.getCurrentProject();
                if (!project) {
                  toast.error('No hay proyecto abierto en BESSER');
                  return;
                }

                const existingDiagrams = project.diagrams.ClassDiagram ?? [];
                const newDiagram = {
                  id: uuid(),
                  title: 'SDD Class Diagram',
                  model: { ...model, type: UMLDiagramType.ClassDiagram },
                  lastUpdate: new Date().toISOString(),
                  description: 'Generated by AI-SDD Pipeline',
                };

                // Check if we have an SDD diagram already — replace it; otherwise add new
                const sddIndex = existingDiagrams.findIndex(
                  (d: any) => d.title === 'SDD Class Diagram' || d.description?.includes('AI-SDD'),
                );

                let updatedDiagrams;
                let targetIndex;
                if (sddIndex >= 0) {
                  // Replace existing SDD diagram
                  updatedDiagrams = [...existingDiagrams];
                  updatedDiagrams[sddIndex] = { ...newDiagram, id: existingDiagrams[sddIndex].id };
                  targetIndex = sddIndex;
                } else {
                  // Add as new diagram
                  updatedDiagrams = [...existingDiagrams, newDiagram];
                  targetIndex = updatedDiagrams.length - 1;
                }

                const updatedProject = {
                  ...project,
                  diagrams: {
                    ...project.diagrams,
                    ClassDiagram: updatedDiagrams,
                  },
                  currentDiagramType: 'ClassDiagram' as const,
                  currentDiagramIndices: {
                    ...project.currentDiagramIndices,
                    ClassDiagram: targetIndex,
                  },
                };

                // 3. Save to localStorage and reload into Redux
                ProjectStorageRepository.saveProject(updatedProject);
                await dispatch(loadProjectThunk(project.id));

                // 4. Switch editor view to ClassDiagram
                handleSwitchUml(UMLDiagramType.ClassDiagram);

                // 5. Update the diagram bridge for Object Diagram compatibility
                try {
                  const { diagramBridge } = await import('@besser/wme');
                  diagramBridge.setClassDiagramData(model);
                } catch { /* bridge not available */ }

                dispatch(bumpEditorRevision());
                toast.success('🏛️ Diagrama de clases importado al editor de BESSER');
              } catch (err) {
                console.error('[SDD] BUML import error:', err);
                toast.error(`Error al importar BUML: ${err instanceof Error ? err.message : 'Error'}`);
              }
            }}
            onProjectChanged={(p) => setSDDProject(p)}
          />
        )}

        <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          {location.pathname === '/' && <DiagramTabs />}

          {/* If an SDD file is open, show the viewer; otherwise show the editor */}
          {sddOpenFile ? (
            <div className="relative min-h-0 flex-1 overflow-hidden">
              {/* Close tab bar for SDD file */}
              <div className="flex items-center border-b border-border bg-card/80 px-2 py-1">
                <button
                  className="flex items-center gap-1.5 rounded-md border-b-2 border-indigo-500 bg-card px-3 py-1 text-[11px] font-medium text-indigo-400 shadow-sm"
                  onClick={() => {}}
                >
                  {sddOpenFile.id === 'buml' ? '🏛️' : sddOpenFile.id === 'traceability' ? '🔗' : sddOpenFile.id === 'design' ? '📐' : '📄'}
                  <span>{sddOpenFile.title}</span>
                </button>
                <button
                  className="ml-1 rounded-sm p-0.5 text-muted-foreground hover:bg-muted hover:text-destructive"
                  onClick={() => setSDDOpenFile(null)}
                  title="Close SDD file"
                >
                  <span className="text-xs">✕</span>
                </button>
                {/* DiagramTabs button to go back */}
                <button
                  className="ml-2 rounded-md bg-muted/50 px-2 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  onClick={() => setSDDOpenFile(null)}
                >
                  ← Volver al Editor
                </button>
              </div>
              <SDDFileViewer fileId={sddOpenFile.id} title={sddOpenFile.title} content={sddOpenFile.content} />
            </div>
          ) : (
            <div className="relative min-h-0 flex-1 overflow-hidden">
              {children}
              {/* Floating Sync Button */}
              <SDDSyncButton
                visible={!!sddProject?.buml_code}
                onSynced={(p) => setSDDProject(p)}
                getCurrentModel={() => {
                  // Read the current class diagram model from the project in localStorage
                  const proj = ProjectStorageRepository.getCurrentProject();
                  if (!proj) return null;
                  const classDiagrams = proj.diagrams.ClassDiagram ?? [];
                  const idx = proj.currentDiagramIndices?.ClassDiagram ?? 0;
                  return classDiagrams[idx]?.model ?? null;
                }}
                getDiagramTitle={() => {
                  const proj = ProjectStorageRepository.getCurrentProject();
                  if (!proj) return 'Class Diagram';
                  const classDiagrams = proj.diagrams.ClassDiagram ?? [];
                  const idx = proj.currentDiagramIndices?.ClassDiagram ?? 0;
                  return classDiagrams[idx]?.title ?? 'Class Diagram';
                }}
              />
            </div>
          )}

          {/* Onboarding checklist - fixed bottom-right */}
          {onboarding && !onboarding.checklistDismissed && (
            <div className="absolute bottom-4 right-4 z-30 w-56">
              <OnboardingChecklist
                checklist={onboarding.checklist}
                completed={onboarding.checklistCompleted}
                total={onboarding.checklistTotal}
                allDone={onboarding.allChecklistDone}
                isDarkTheme={isDarkTheme}
                onDismiss={onboarding.dismissChecklist}
              />
            </div>
          )}
        </main>

        <Suspense fallback={null}>
          <GitHubSidebar isOpen={isGitHubSidebarOpen} onClose={() => setIsGitHubSidebarOpen(false)} />
        </Suspense>

        {/* TODO: re-enable assistant drawer after release
        <Suspense fallback={null}>
          <AssistantWorkspaceDrawer
            open={isAssistantWorkspaceOpen}
            onOpenChange={(open) => {
              setIsAssistantWorkspaceOpen(open);
              window.dispatchEvent(new CustomEvent('besser:assistant-drawer', { detail: { open } }));
            }}
            onTriggerGenerator={onAssistantGenerate}
            onSwitchDiagram={handleAssistantSwitchDiagram}
          />
        </Suspense>
        */}
      </div>

      <AssistantImportDialog
        open={assistantImportMode !== null}
        mode={assistantImportMode}
        apiKey={assistantApiKey}
        selectedFile={assistantSelectedFile}
        error={assistantImportError}
        isImporting={isAssistantImporting}
        onOpenChange={(open) => {
          if (!open) {
            resetAssistantImportDialog();
          }
        }}
        onApiKeyChange={setAssistantApiKey}
        onFileChange={handleAssistantFileChange}
        onImport={() => { handleAssistantImport().catch(console.error); }}
      />

      <JsonViewerModal
        isVisible={isProjectPreviewOpen}
        jsonData={projectPreviewJson}
        diagramType="Project (V2.0.0)"
        onClose={handleCloseProjectPreview}
        onCopy={handleCopyProjectPreview}
        onDownload={handleDownloadProjectPreview}
        enableBumlView
        bumlData={projectBumlPreview}
        bumlLabel={currentProject?.name ? `Project B-UML Preview (${currentProject.name})` : 'Project B-UML Preview'}
        isBumlLoading={isProjectBumlPreviewLoading}
        bumlError={projectBumlPreviewError}
        onRequestBuml={() => { handleRequestProjectBumlPreview().catch(console.error); }}
        onCopyBuml={handleCopyProjectBumlPreview}
        onDownloadBuml={handleDownloadProjectBumlPreview}
      />

      <Suspense fallback={null}>
        <FeedbackDialog open={isFeedbackDialogOpen} onOpenChange={setIsFeedbackDialogOpen} />
      </Suspense>

      <Suspense fallback={null}>
        <HelpGuideDialog open={isHelpDialogOpen} onOpenChange={setIsHelpDialogOpen} />
      </Suspense>

      <KeyboardShortcutsDialog open={isKeyboardShortcutsOpen} onOpenChange={setIsKeyboardShortcutsOpen} />

      <DeployDialog
        open={isDeployDialogOpen}
        isDeploying={isDeployingToRender}
        repoName={githubRepoName}
        repoDescription={githubRepoDescription}
        repoPrivate={githubRepoPrivate}
        useExistingRepo={useExistingRepo}
        linkedRepo={linkedRepo}
        commitMessage={commitMessage}
        onOpenChange={setIsDeployDialogOpen}
        onRepoNameChange={setGithubRepoName}
        onRepoDescriptionChange={setGithubRepoDescription}
        onRepoPrivateChange={setGithubRepoPrivate}
        onCommitMessageChange={setCommitMessage}
        onCreateNewInstead={handleCreateNewInstead}
        onPublish={() => { handlePublishToRender().catch(console.error); }}
      />

      <DeployResultDialog
        open={isDeployResultOpen}
        deploymentResult={deploymentResult}
        onOpenChange={setIsDeployResultOpen}
        onOpenRender={() => deploymentResult && openExternalUrl(deploymentResult.deployment_urls.render)}
        onOpenRepository={() => deploymentResult && openExternalUrl(deploymentResult.repo_url)}
      />

      <AboutDialog
        open={isAboutDialogOpen}
        onOpenChange={setIsAboutDialogOpen}
        onOpenMainRepository={() => openExternalUrl(besserMainRepositoryLink)}
        onOpenWmeRepository={() => openExternalUrl(besserWMERepositoryLink)}
        onOpenLibraryRepository={() => openExternalUrl(besserLibraryRepositoryLink)}
      />

      <CommandPalette
        open={isCommandPaletteOpen}
        onOpenChange={setIsCommandPaletteOpen}
        actions={commandPaletteActions}
      />
    </div>
  );
};
