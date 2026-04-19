"""
AI-SDD Orchestrator Service
=============================

Coordinates the 4 AI agents to run the complete SDD pipeline:
1. Business Analyst → requirements.md
2. Software Architect → design.md + BUML code
3. Traceability → traceability.md
4. Vibe Modeling → apply changes to BUML

Also handles synchronization when the user edits the class diagram
manually in the BESSER visual editor.

This service is the single entry point for all AI-SDD operations.
Future MCP migration: this becomes the MCP tool definitions.
"""

import logging
import re
from datetime import datetime
from typing import Optional

from .agents.gemini_client import GeminiClient
from .agents.business_analyst import generate_requirements
from .agents.software_architect import generate_design, extract_buml_code
from .agents.vibe_modeling import (
    apply_vibe_change,
    update_requirements_after_change,
)
from .agents.traceability import generate_traceability
from .buml_diff import compute_buml_diff
from .models.project import SDDProject

logger = logging.getLogger(__name__)


class SDDService:
    """
    Orchestrator for the AI-SDD pipeline.

    Manages the project state and coordinates agent calls.
    Designed for future extraction to an MCP server.
    """

    def __init__(self):
        self._client: Optional[GeminiClient] = None
        self._project = SDDProject()

    @property
    def project(self) -> SDDProject:
        return self._project

    @property
    def is_configured(self) -> bool:
        return self._client is not None and self._client.is_configured

    def configure(self, api_key: str):
        """Configure the Gemini API key."""
        self._client = GeminiClient(api_key)
        logger.info("[SDDService] Gemini client configured")

    def _ensure_configured(self):
        if not self.is_configured:
            raise RuntimeError(
                "Gemini API key not configured. "
                "Call configure(api_key) first."
            )

    def _generate_project_name(self, idea: str) -> str:
        """Generate a project name from the idea text."""
        stopwords = {
            "para", "como", "donde", "desde", "hasta", "entre", "sobre",
            "necesito", "quiero", "sistema", "aplicación", "plataforma",
            "puedan", "pueda", "debe", "deben", "permitir", "gestionar",
            "with", "that", "from", "this", "have", "will", "need",
            "crear", "también", "cada", "todos", "algo", "este", "esta",
        }
        words = re.sub(r"[^\w\sáéíóúñ]", "", idea.lower()).split()
        keywords = [w for w in words if len(w) > 3 and w not in stopwords][:3]
        if not keywords:
            return "Proyecto_AI_SDD"
        name = "_".join(w.capitalize() for w in keywords)
        return f"{name}_AI_SDD"

    # ─── Pipeline ────────────────────────────────────────────────

    def run_pipeline(self, idea: str) -> SDDProject:
        """
        Execute the full SDD pipeline from an idea.

        Steps:
        1. Business Analyst → requirements.md
        2. Software Architect → design.md + BUML code
        3. Traceability → traceability.md

        Args:
            idea: The user's software idea in natural language.

        Returns:
            The completed SDDProject with all artifacts.
        """
        self._ensure_configured()

        self._project = SDDProject(
            idea=idea,
            project_name=self._generate_project_name(idea),
            created_at=datetime.now().isoformat(),
        )

        # Step 1: Business Analyst
        logger.info("[Pipeline] Step 1/3: Business Analyst")
        self._project.requirements_md = generate_requirements(
            self._client, idea
        )
        self._project.touch()

        # Step 2: Software Architect (BUML)
        logger.info("[Pipeline] Step 2/3: Software Architect")
        self._project.design_md = generate_design(
            self._client, self._project.requirements_md
        )
        buml = extract_buml_code(self._project.design_md)
        if buml:
            self._project.buml_code = buml
        else:
            logger.warning(
                "[Pipeline] Could not extract BUML code from design"
            )
        self._project.touch()

        # Step 3: Traceability
        logger.info("[Pipeline] Step 3/3: Traceability")
        try:
            self._project.traceability_md = generate_traceability(
                self._client,
                self._project.requirements_md,
                self._project.design_md,
                "",
                "requirements",
                "Generación inicial desde la idea del usuario",
                previous_buml="",
                current_buml=self._project.buml_code or "",
            )
            self._project.change_count = 1
        except Exception as e:
            logger.warning(f"[Pipeline] Traceability failed (non-critical): {e}")
        self._project.touch()

        logger.info("[Pipeline] Complete!")
        return self._project

    # ─── Vibe Modeling ───────────────────────────────────────────

    def apply_vibe_modeling(self, instruction: str) -> SDDProject:
        """
        Apply a natural language change via Vibe Modeling.

        Steps:
        1. Modify BUML code
        2. Update requirements if needed
        3. Regenerate traceability

        Args:
            instruction: Natural language instruction.

        Returns:
            Updated SDDProject.
        """
        self._ensure_configured()

        if not self._project.buml_code:
            raise ValueError("No BUML code available. Run the pipeline first.")

        # Step 1: Apply change to BUML
        logger.info("[VibeModeling] Applying change to BUML...")
        previous_buml = self._project.buml_code  # Save BEFORE state
        updated_buml = apply_vibe_change(
            self._client, self._project.buml_code, instruction
        )
        self._project.buml_code = updated_buml

        # Update the design.md with the new BUML code
        self._project.design_md = self._replace_buml_in_design(
            self._project.design_md, updated_buml
        )
        self._project.touch()

        # Step 2: Update requirements
        logger.info("[VibeModeling] Updating requirements...")
        try:
            self._project.requirements_md = update_requirements_after_change(
                self._client,
                self._project.requirements_md,
                self._project.buml_code,
                f'Cambio por Vibe Modeling: "{instruction}"',
            )
        except Exception as e:
            logger.warning(f"[VibeModeling] Requirements update failed: {e}")

        # Step 3: Update traceability
        logger.info("[VibeModeling] Updating traceability...")
        self._project.change_count += 1
        try:
            self._project.traceability_md = generate_traceability(
                self._client,
                self._project.requirements_md,
                self._project.design_md,
                self._project.traceability_md,
                "design",
                f'Cambio #{self._project.change_count}: "{instruction}"',
                previous_buml=previous_buml,
                current_buml=self._project.buml_code,
            )
        except Exception as e:
            logger.warning(f"[VibeModeling] Traceability update failed: {e}")

        self._project.touch()
        return self._project

    # ─── Sync (manual editor changes) ────────────────────────────

    def sync_from_editor(
        self,
        editor_buml: str,
        change_description: str = "Cambio manual en el editor visual",
    ) -> SDDProject:
        """
        Synchronize after the user edits the class diagram manually
        in the BESSER visual editor.

        Uses structural BUML diff to detect precisely what changed
        (avoids formatting differences between AI-generated and
        editor-exported BUML from being treated as changes).

        Args:
            editor_buml: The current BUML code from the editor.
            change_description: Description of what changed.

        Returns:
            Updated SDDProject.
        """
        self._ensure_configured()

        logger.info("[Sync] Synchronizing from editor changes...")

        # Save BEFORE state and compute structural diff
        previous_buml = self._project.buml_code or ""

        # Compute precise structural diff (immune to formatting differences)
        structural_diff = compute_buml_diff(previous_buml, editor_buml)

        if not structural_diff.has_changes:
            logger.info("[Sync] No structural changes detected. Skipping.")
            return self._project

        # Build a precise change description from the diff
        precise_description = structural_diff.to_description()
        logger.info("[Sync] Detected changes:\n%s", precise_description)

        # Update stored BUML
        self._project.buml_code = editor_buml
        self._project.design_md = self._replace_buml_in_design(
            self._project.design_md, editor_buml
        )

        # Update requirements — pass the PRECISE diff, not generic description
        try:
            self._project.requirements_md = update_requirements_after_change(
                self._client,
                self._project.requirements_md,
                editor_buml,
                f"Cambio manual en editor BESSER:\n{precise_description}",
            )
        except Exception as e:
            logger.warning(f"[Sync] Requirements update failed: {e}")

        # Update traceability with precise diff
        self._project.change_count += 1
        try:
            self._project.traceability_md = generate_traceability(
                self._client,
                self._project.requirements_md,
                self._project.design_md,
                self._project.traceability_md,
                "sync",
                f"Sincronización #{self._project.change_count} (Editor BESSER):\n{precise_description}",
                previous_buml=previous_buml,
                current_buml=editor_buml,
            )
        except Exception as e:
            logger.warning(f"[Sync] Traceability update failed: {e}")

        self._project.touch()
        logger.info("[Sync] Synchronization complete!")
        return self._project

    # ─── Project management ──────────────────────────────────────

    def load_project(self, data: dict) -> SDDProject:
        """Load a project from a dictionary (e.g., from JSON import)."""
        self._project = SDDProject.from_dict(data)
        return self._project

    def export_project(self) -> dict:
        """Export the current project as a dictionary."""
        return self._project.to_dict()

    # ─── Helpers ─────────────────────────────────────────────────

    @staticmethod
    def _replace_buml_in_design(design_md: str, new_buml: str) -> str:
        """Replace the BUML code block in the design markdown."""
        pattern = r"```python\s*\n[\s\S]*?```"
        replacement = f"```python\n{new_buml}\n```"
        if re.search(pattern, design_md):
            return re.sub(pattern, replacement, design_md, count=1)
        # If no code block found, append it
        return design_md + f"\n\n```python\n{new_buml}\n```\n"
