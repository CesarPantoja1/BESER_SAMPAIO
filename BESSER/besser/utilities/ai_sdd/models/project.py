"""
SDD Project Model
==================

Defines the data structure for an AI-SDD project,
containing all generated artifacts.
"""

from dataclasses import dataclass, field
from typing import Optional
from datetime import datetime


@dataclass
class SDDProject:
    """
    Represents a complete AI-SDD project with all generated artifacts.

    Attributes:
        idea: The original natural language idea.
        project_name: Auto-generated project name.
        requirements_md: The generated requirements.md content.
        design_md: The generated design document (with embedded BUML).
        buml_code: The extracted BUML Python code for the class diagram.
        traceability_md: The generated traceability.md content.
        change_count: Number of changes applied (for traceability history).
        created_at: ISO timestamp of project creation.
        updated_at: ISO timestamp of last update.
    """

    idea: str = ""
    project_name: str = ""
    requirements_md: str = ""
    design_md: str = ""
    buml_code: str = ""
    traceability_md: str = ""
    change_count: int = 0
    created_at: str = ""
    updated_at: str = ""

    def to_dict(self) -> dict:
        """Serialize to a dictionary for JSON export."""
        return {
            "idea": self.idea,
            "project_name": self.project_name,
            "requirements_md": self.requirements_md,
            "design_md": self.design_md,
            "buml_code": self.buml_code,
            "traceability_md": self.traceability_md,
            "change_count": self.change_count,
            "created_at": self.created_at,
            "updated_at": self.updated_at,
        }

    @classmethod
    def from_dict(cls, data: dict) -> "SDDProject":
        """Deserialize from a dictionary."""
        return cls(
            idea=data.get("idea", ""),
            project_name=data.get("project_name", ""),
            requirements_md=data.get("requirements_md", ""),
            design_md=data.get("design_md", ""),
            buml_code=data.get("buml_code", ""),
            traceability_md=data.get("traceability_md", ""),
            change_count=data.get("change_count", 0),
            created_at=data.get("created_at", ""),
            updated_at=data.get("updated_at", ""),
        )

    def touch(self):
        """Update the updated_at timestamp."""
        self.updated_at = datetime.now().isoformat()
