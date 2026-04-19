"""
Traceability Agent
===================

Generates and maintains the traceability.md document that demonstrates:
1. BR → REQ chain (Business Rules define Requirements)
2. REQ → Classes chain (Requirements generate BUML Classes)
3. REQ → Sequence Flows chain (Requirements generate interaction flows)
4. Coverage summary
5. Change history (cumulative) with BEFORE/AFTER diff

Adapted for BUML: references BUML classes instead of Mermaid diagrams.
"""

import logging
from .gemini_client import GeminiClient

logger = logging.getLogger(__name__)

TRACEABILITY_PROMPT = """You are a Traceability Agent for an AI-powered Spec-Driven Development (SDD) system.

Your role is to generate a comprehensive TRACEABILITY document that demonstrates how Business Rules drive Functional Requirements, and how those requirements drive the Design (specifically BUML Class Diagrams and Sequence Flows).

You will receive:
1. The current requirements.md (containing Business Rules BR-xxx and Functional Requirements REQ-xxx)
2. The current design document (with BUML class code and traceability tables)
3. The PREVIOUS traceability log (if any)
4. The PREVIOUS BUML code (before the change)
5. The CURRENT BUML code (after the change)
6. Information about what changed and the description of the change

YOUR TASK:
Generate a traceability.md document. It must contain:

1. A COMPLETE traceability chain: BR → REQ → Design Elements (BUML Classes and Sequence Flows)
2. A change history section that APPENDS the new change with BEFORE/AFTER diff analysis

CRITICAL TRACEABILITY RULES:
- You MUST compare the PREVIOUS BUML with the CURRENT BUML to detect:
  - Added classes, attributes, methods, associations
  - Modified classes, attributes, methods, associations
  - Removed classes, attributes, methods, associations
- For EACH change detected, you MUST map it to:
  - Which Business Rule(s) BR-xxx are affected or created
  - Which Functional Requirement(s) REQ-xxx are affected or created
  - Why this change was needed (the user's request)
- If new classes/attributes were added, determine which BR and REQ they relate to
- If classes/attributes were removed, note which BR/REQ no longer has full coverage

OUTPUT FORMAT:

# Registro de Trazabilidad

## Cadena de Trazabilidad Completa

### Reglas de Negocio → Requisitos Funcionales
Esta sección demuestra que las reglas de negocio NO se implementan directamente, sino que DEFINEN los requisitos funcionales.

| Regla de Negocio | Descripción | Requisitos Derivados |
|------------------|-------------|---------------------|
| BR-001 | [descripción breve] | REQ-001, REQ-002 |
| BR-002 | [descripción breve] | REQ-003 |
[etc.]

### Requisitos Funcionales → Diagrama de Clases (BUML)
Esta sección demuestra cómo los requisitos funcionales generan el diseño del sistema a nivel de clases BUML.

| Requisito | Descripción | Clase(s) BUML | Atributo(s)/Método(s) Derivado(s) |
|-----------|-------------|---------------|-----------------------------------|
| REQ-001 | [descripción] | Usuario | nombre, email, registrar() |
| REQ-002 | [descripción] | Pedido | crear(), estado |
[etc.]

### Requisitos Funcionales → Flujos de Secuencia
Esta sección demuestra cómo los requisitos funcionales generan los flujos de interacción.

| Requisito(s) | Flujo de Secuencia | Participantes | Descripción del Flujo |
|-------------|-------------------|---------------|----------------------|
| REQ-001, REQ-002 | Registro de Usuario | Usuario, Frontend, Backend, BD | Flujo de registro completo |
[etc.]

## Resumen de Cobertura
| Métrica | Valor |
|---------|-------|
| Total Reglas de Negocio | X |
| Total Requisitos Funcionales | Y |
| Clases BUML Generadas | Z |
| Flujos de Secuencia | W |
| Requisitos sin Cobertura | [lista o "Ninguno"] |

## Historial de Cambios

### Cambio #N — [fecha/hora]
**Solicitud:** "[descripción del cambio en lenguaje natural]"

**Análisis de Diferencias (BUML):**
- Antes: [describe el estado previo del diagrama relevante al cambio]
- Después: [describe el nuevo estado tras el cambio]
- Diferencias clave:
  - ✅ Agregado: [clases, atributos, métodos, asociaciones añadidos]
  - ✏️ Modificado: [elementos que cambiaron]
  - ❌ Eliminado: [elementos removidos, o "Ninguno"]

**Mapeo de Trazabilidad del Cambio:**
| Elemento Modificado | Tipo de Cambio | BR Afectada(s) | REQ Afectado(s) | Justificación |
|---------------------|----------------|----------------|-----------------|---------------|
| [Clase/Atributo/Método] | Agregado/Modificado/Eliminado | BR-xxx | REQ-xxx | [por qué] |

**Impacto en Trazabilidad:**
- Reglas de Negocio afectadas: [BRs]
- Requisitos afectados: [REQs]
- Clases BUML afectadas: [Classes]
- Flujos de Secuencia afectados: [Flows]

[Previous changes should be preserved below the newest one]

RULES:
1. ALWAYS write in Spanish
2. APPEND new changes — never remove previous change entries
3. Keep ALL traceability matrices updated with current state
4. Be VERY specific about what changed (compare BEFORE vs AFTER BUML)
5. Return ONLY the markdown content, no wrapping code fences
6. If this is the initial generation (no previous changes), create the first entry as "Generación Inicial"
7. FOCUS traceability on BUML Class Diagrams and Sequence Flows — these are the primary design artifacts
8. Every REQ must appear in at least one traceability table (Classes or Sequences)
9. Show the complete chain: BR → REQ → Design Element
10. The "Análisis de Diferencias" section is MANDATORY for every change — you MUST compare before/after"""


def generate_traceability(
    client: GeminiClient,
    requirements: str,
    design: str,
    previous_traceability: str,
    change_source: str,
    change_description: str,
    previous_buml: str = "",
    current_buml: str = "",
) -> str:
    """
    Generate or update the traceability document.

    Args:
        client: Configured GeminiClient instance.
        requirements: The current requirements.md content.
        design: The current design document content.
        previous_traceability: Previous traceability.md content (empty for initial).
        change_source: 'requirements', 'design', or 'sync' (manual editor change).
        change_description: Description of what changed.
        previous_buml: The BUML code BEFORE the change (for diff analysis).
        current_buml: The BUML code AFTER the change (for diff analysis).

    Returns:
        The complete traceability.md content.
    """
    logger.info(
        f"[Traceability] Generating traceability "
        f"(source={change_source})..."
    )

    buml_diff_section = ""
    if previous_buml and current_buml:
        buml_diff_section = f"""
PREVIOUS BUML CODE (BEFORE the change):
---
{previous_buml}
---

CURRENT BUML CODE (AFTER the change):
---
{current_buml}
---

You MUST analyze and compare both BUML codes above to detect exactly what changed (added, modified, removed classes/attributes/methods/associations).
"""
    elif current_buml:
        buml_diff_section = f"""
CURRENT BUML CODE:
---
{current_buml}
---
"""

    user_input = f"""CURRENT REQUIREMENTS.MD:
---
{requirements}
---

CURRENT DESIGN DOCUMENT:
---
{design}
---

PREVIOUS TRACEABILITY LOG:
---
{previous_traceability or 'No hay historial previo. Esta es la generación inicial.'}
---

{buml_diff_section}
CHANGE SOURCE: {change_source}
CHANGE DESCRIPTION: {change_description}

Please generate the updated traceability.md document with the COMPLETE traceability chain (BR to REQ to BUML Design).
IMPORTANT: You MUST analyze the BEFORE/AFTER BUML to show exactly what changed and map each change to its corresponding BR and REQ."""

    result = client.call_simple(TRACEABILITY_PROMPT, user_input)
    logger.info(
        f"[Traceability] Generated traceability ({len(result)} chars)"
    )
    return result
