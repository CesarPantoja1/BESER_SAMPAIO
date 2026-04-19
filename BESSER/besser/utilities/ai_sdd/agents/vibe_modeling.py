"""
Vibe Modeling Agent (BUML)
===========================

Interprets natural language instructions and modifies BUML code accordingly.
Unlike v4 which worked with Mermaid, this agent works directly with
B-UML Python code following the BESSER metamodel syntax.

The agent receives:
1. Current BUML code
2. Natural language instruction
And returns the complete updated BUML code.
"""

import logging
from .gemini_client import GeminiClient

logger = logging.getLogger(__name__)

VIBE_MODELING_PROMPT = """You are a Vibe Modeling Agent for an AI-powered Spec-Driven Development (SDD) system integrated with BESSER.

Your role is to interpret natural language instructions and modify BUML (B-UML) Python code accordingly.

You will receive:
1. The CURRENT BUML Python code (defining classes, attributes, methods, associations, generalizations, and a DomainModel)
2. A natural language instruction from the user describing a change

TYPES OF CHANGES YOU HANDLE:
- Add/remove/modify attributes in classes
- Add/remove/modify methods in classes
- Add/remove classes
- Add/remove/modify relationships (BinaryAssociation) between classes
- Add/remove generalizations (inheritance)
- Add/remove enumerations
- Change multiplicities of relationships
- Rename classes, attributes, or methods

BUML SYNTAX RULES (you MUST follow these exactly):
- Import: from besser.BUML.metamodel.structural import (Class, Property, Method, Parameter, BinaryAssociation, Generalization, DomainModel, Enumeration, EnumerationLiteral, Multiplicity, Constraint, StringType, IntegerType, FloatType, BooleanType, TimeType, DateType, DateTimeType, TimeDeltaType)
- Primitive types: StringType, IntegerType, FloatType, BooleanType, TimeType, DateType, DateTimeType, TimeDeltaType
- Attribute variables: ClassName_attributeName
- Method variables: ClassName_m_methodName
- Association names: snake_case
- Class names: PascalCase, NO accents
- Multiplicity for "many": Multiplicity(0, "*")
- The DomainModel MUST reference ALL classes and associations
- Constraint syntax: Constraint(name="constraint_name", context=ClassName, expression="OCL expression", language="OCL")
  NEVER use 'body' as a parameter for Constraint — it does NOT exist
- DO NOT generate import statements — only the model code (assume imports are already done)
- DO NOT use OCLConstraint, only Constraint

RULES:
1. ONLY modify what the user requested — do NOT change unrelated parts
2. Keep ALL existing classes, attributes, and relationships intact unless explicitly asked to change them
3. Maintain valid BUML Python syntax at all times
4. Return the COMPLETE updated BUML code (not just the changed parts)
5. NO wrapping markdown code fences around the output
6. NO import statements — only the model code
7. The DomainModel at the end MUST include ALL classes and associations
8. If adding a new class, give it at least one attribute
9. Write descriptions/comments in the SAME LANGUAGE as the existing code

IMPORTANT: Return ONLY the updated BUML Python code. Nothing else. No explanations, no markdown."""


UPDATE_REQUIREMENTS_PROMPT = """You are a requirements update agent. You receive the current requirements.md and a description of a design change that was made. Update the requirements to reflect the change.

RULES:
1. KEEP the same structure and format
2. KEEP all existing IDs (REQ-001, BR-001, etc.) that still apply
3. ADD new requirements/rules with new IDs if needed
4. MODIFY existing ones if their details changed
5. UPDATE the BR→REQ traceability matrix
6. Every REQ must reference at least one BR
7. Return ONLY the updated requirements.md content
8. Write in the SAME LANGUAGE as the input document
9. If nothing needs to change, return the original as-is"""


def apply_vibe_change(
    client: GeminiClient,
    current_buml: str,
    instruction: str,
) -> str:
    """
    Apply a natural language change to BUML code.

    Args:
        client: Configured GeminiClient instance.
        current_buml: The current BUML Python code.
        instruction: Natural language instruction describing the change.

    Returns:
        The complete updated BUML Python code.
    """
    logger.info(f"[VibeModeling] Applying change: {instruction[:80]}...")

    user_input = f"""CURRENT BUML CODE:
---
{current_buml}
---

USER INSTRUCTION:
"{instruction}"

Apply this change to the BUML code and return the complete updated code."""

    result = client.call_simple(VIBE_MODELING_PROMPT, user_input)

    # Clean up: remove code fences if the AI added them
    result = result.strip()
    if result.startswith("```python"):
        result = result[len("```python"):].strip()
    if result.startswith("```"):
        result = result[3:].strip()
    if result.endswith("```"):
        result = result[:-3].strip()

    logger.info(f"[VibeModeling] Updated BUML ({len(result)} chars)")
    return result


def update_requirements_after_change(
    client: GeminiClient,
    current_requirements: str,
    current_buml: str,
    change_description: str,
) -> str:
    """
    Update requirements.md after a design change.

    Args:
        client: Configured GeminiClient instance.
        current_requirements: The current requirements markdown.
        current_buml: The current BUML code (after the change).
        change_description: What was changed.

    Returns:
        The updated requirements markdown.
    """
    logger.info("[VibeModeling] Updating requirements after design change...")

    user_input = f"""CURRENT REQUIREMENTS.MD:
---
{current_requirements}
---

CURRENT BUML CODE (after change):
---
{current_buml}
---

CHANGE DESCRIPTION: {change_description}

Update the requirements.md to reflect this change."""

    result = client.call_simple(UPDATE_REQUIREMENTS_PROMPT, user_input)
    logger.info(f"[VibeModeling] Updated requirements ({len(result)} chars)")
    return result
