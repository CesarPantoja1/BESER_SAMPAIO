/**
 * AI-SDD API Service
 * ===================
 *
 * Frontend service for communicating with the AI-SDD backend endpoints.
 * Handles all API calls for the SDD pipeline, vibe modeling, and sync.
 */

import { BACKEND_URL } from '../../constant';

const SDD_BASE = `${BACKEND_URL}/sdd`;

export interface SDDProject {
  idea: string;
  project_name: string;
  requirements_md: string;
  design_md: string;
  buml_code: string;
  traceability_md: string;
  change_count: number;
  created_at: string;
  updated_at: string;
}

export interface SDDStatus {
  configured: boolean;
  has_project: boolean;
  project_name: string | null;
}

export type SDDFileId = 'requirements' | 'design' | 'buml' | 'traceability';

export interface SDDFile {
  id: SDDFileId;
  name: string;
  icon: string;
  content: string;
  badge: string;
}

/**
 * Get the current SDD service status
 */
export async function getSDDStatus(): Promise<SDDStatus> {
  const res = await fetch(`${SDD_BASE}/status`);
  if (!res.ok) throw new Error(`Status check failed: ${res.statusText}`);
  return res.json();
}

/**
 * Configure the Gemini API key
 */
export async function configureSDDKey(apiKey: string): Promise<void> {
  const res = await fetch(`${SDD_BASE}/config`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_key: apiKey }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || 'Configuration failed');
  }
}

/**
 * Run the full SDD pipeline from an idea
 */
export async function runSDDPipeline(idea: string): Promise<SDDProject> {
  const res = await fetch(`${SDD_BASE}/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idea }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || 'Pipeline failed');
  }
  return res.json();
}

/**
 * Apply a natural language change via Vibe Modeling
 */
export async function applyVibeModeling(instruction: string): Promise<SDDProject> {
  const res = await fetch(`${SDD_BASE}/vibe-modeling`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ instruction }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || 'Vibe modeling failed');
  }
  return res.json();
}

/**
 * Synchronize manual editor changes with traceability
 */
export async function syncFromEditor(
  bumlCode: string,
  changeDescription: string = 'Cambio manual en el editor visual',
): Promise<SDDProject> {
  const res = await fetch(`${SDD_BASE}/sync-traceability`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ buml_code: bumlCode, change_description: changeDescription }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || 'Sync failed');
  }
  return res.json();
}

/**
 * Get the current project state
 */
export async function getSDDProject(): Promise<SDDProject> {
  const res = await fetch(`${SDD_BASE}/project`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || 'Failed to get project');
  }
  return res.json();
}

/**
 * Export the current project
 */
export async function exportSDDProject(): Promise<SDDProject> {
  const res = await fetch(`${SDD_BASE}/project/export`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || 'Export failed');
  }
  return res.json();
}

/**
 * Load a previously exported project
 */
export async function loadSDDProject(projectData: Record<string, unknown>): Promise<SDDProject> {
  const res = await fetch(`${SDD_BASE}/project/load`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project_data: projectData }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || 'Load failed');
  }
  return res.json();
}

/**
 * Extract the list of files from a project
 */
export function getProjectFiles(project: SDDProject): SDDFile[] {
  const files: SDDFile[] = [];

  if (project.requirements_md) {
    files.push({
      id: 'requirements',
      name: 'requirements.md',
      icon: '📄',
      content: project.requirements_md,
      badge: 'MD',
    });
  }

  if (project.design_md) {
    files.push({
      id: 'design',
      name: 'design.md',
      icon: '📐',
      content: project.design_md,
      badge: 'MD',
    });
  }

  if (project.buml_code) {
    files.push({
      id: 'buml',
      name: 'class_diagram.buml.py',
      icon: '🏛️',
      content: project.buml_code,
      badge: 'BUML',
    });
  }

  if (project.traceability_md) {
    files.push({
      id: 'traceability',
      name: 'traceability.md',
      icon: '🔗',
      content: project.traceability_md,
      badge: 'MD',
    });
  }

  return files;
}
