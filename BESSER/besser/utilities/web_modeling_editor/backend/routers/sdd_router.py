"""
AI-SDD Router
===============

FastAPI router providing endpoints for the AI-SDD pipeline:
- Generate: Full pipeline (idea → requirements + BUML + traceability)
- Vibe Modeling: Natural language changes to BUML
- Sync: Synchronize manual editor changes → traceability
- Project: Get/export project state
- Config: Set Gemini API key
"""

import logging
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from besser.utilities.ai_sdd.service import SDDService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/besser_api/sdd", tags=["AI-SDD"])

# Singleton service instance (shared across requests)
_sdd_service = SDDService()


# ─── Request/Response Models ──────────────────────────────────────


class SDDConfigRequest(BaseModel):
    api_key: str = Field(..., description="Gemini API key")


class SDDGenerateRequest(BaseModel):
    idea: str = Field(..., description="Software idea in natural language")


class SDDVibeRequest(BaseModel):
    instruction: str = Field(
        ..., description="Natural language instruction for the change"
    )


class SDDSyncRequest(BaseModel):
    buml_code: str = Field(
        ..., description="Current BUML code from the visual editor"
    )
    change_description: str = Field(
        default="Cambio manual en el editor visual",
        description="Description of the manual change",
    )


class SDDLoadRequest(BaseModel):
    project_data: dict = Field(
        ..., description="Project data to load (from export)"
    )


class SDDProjectResponse(BaseModel):
    idea: str = ""
    project_name: str = ""
    requirements_md: str = ""
    design_md: str = ""
    buml_code: str = ""
    traceability_md: str = ""
    change_count: int = 0
    created_at: str = ""
    updated_at: str = ""


class SDDStatusResponse(BaseModel):
    configured: bool
    has_project: bool
    project_name: Optional[str] = None


# ─── Endpoints ────────────────────────────────────────────────────


@router.get("/status", response_model=SDDStatusResponse)
def get_status():
    """Get the current SDD service status."""
    project = _sdd_service.project
    return SDDStatusResponse(
        configured=_sdd_service.is_configured,
        has_project=bool(project.idea),
        project_name=project.project_name if project.idea else None,
    )


@router.post("/config")
def configure_sdd(request: SDDConfigRequest):
    """Configure the Gemini API key for SDD agents."""
    try:
        _sdd_service.configure(request.api_key)
        return {"status": "ok", "message": "Gemini API key configured"}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/generate", response_model=SDDProjectResponse)
def run_pipeline(request: SDDGenerateRequest):
    """
    Run the full SDD pipeline from an idea.

    Steps:
    1. Business Analyst → requirements.md (BR + REQ)
    2. Software Architect → design.md + BUML class diagram
    3. Traceability Agent → traceability.md
    """
    try:
        project = _sdd_service.run_pipeline(request.idea)
        return SDDProjectResponse(**project.to_dict())
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        logger.exception("[SDD] Pipeline failed")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/vibe-modeling", response_model=SDDProjectResponse)
def vibe_modeling(request: SDDVibeRequest):
    """
    Apply a natural language change to the BUML code via Vibe Modeling.

    Updates: BUML code, design.md, requirements.md, traceability.md
    """
    try:
        project = _sdd_service.apply_vibe_modeling(request.instruction)
        return SDDProjectResponse(**project.to_dict())
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        logger.exception("[SDD] Vibe modeling failed")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/sync-traceability", response_model=SDDProjectResponse)
def sync_traceability(request: SDDSyncRequest):
    """
    Synchronize after manual editor changes.

    Reads the updated BUML from the editor and regenerates:
    - requirements.md (if the change implies new/removed requirements)
    - traceability.md (full chain update)
    """
    try:
        project = _sdd_service.sync_from_editor(
            request.buml_code, request.change_description
        )
        return SDDProjectResponse(**project.to_dict())
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        logger.exception("[SDD] Sync failed")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/project", response_model=SDDProjectResponse)
def get_project():
    """Get the current SDD project state."""
    project = _sdd_service.project
    if not project.idea:
        raise HTTPException(
            status_code=404,
            detail="No SDD project loaded. Generate one first.",
        )
    return SDDProjectResponse(**project.to_dict())


@router.post("/project/load", response_model=SDDProjectResponse)
def load_project(request: SDDLoadRequest):
    """Load a previously exported SDD project."""
    try:
        project = _sdd_service.load_project(request.project_data)
        return SDDProjectResponse(**project.to_dict())
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/project/export")
def export_project():
    """Export the current SDD project as JSON."""
    project = _sdd_service.project
    if not project.idea:
        raise HTTPException(
            status_code=404,
            detail="No SDD project to export.",
        )
    return _sdd_service.export_project()
