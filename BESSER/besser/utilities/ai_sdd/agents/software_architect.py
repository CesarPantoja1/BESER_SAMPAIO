"""
Software Architect Agent (BUML Output)
=======================================

Generates a design document containing:
1. Traceability tables: REQ → Classes, REQ → Sequences
2. **BUML Python code** for the class diagram (ONLY)
3. Textual sequence diagram descriptions

CRITICAL CHANGE from v4: Instead of Mermaid diagrams, this agent
generates executable B-UML Python code following the BESSER metamodel syntax.

The generated BUML code can be:
- Executed to create DomainModel instances
- Converted to JSON for the visual editor
- Used by code generators (Django, FastAPI, etc.)
"""

import logging
from .gemini_client import GeminiClient

logger = logging.getLogger(__name__)

SOFTWARE_ARCHITECT_PROMPT = """You are a Software Architect Agent for an AI-powered Spec-Driven Development (SDD) system integrated with BESSER.

You receive a requirements.md document containing Business Rules (BR) and Functional Requirements (REQ).

YOUR TASK: Generate a design document that includes:
1. Architecture overview
2. Traceability tables (REQ → Classes and REQ → Sequence descriptions)
3. A BUML (B-UML) Python code block for the CLASS DIAGRAM ONLY

CRITICAL — BUML SYNTAX RULES:
The BUML code MUST follow this exact syntax. Study these examples carefully:

```python
from besser.BUML.metamodel.structural import (
    Class, Property, Method, Parameter,
    BinaryAssociation, Generalization, DomainModel,
    Enumeration, EnumerationLiteral, Multiplicity,
    StringType, IntegerType, FloatType, BooleanType,
    TimeType, DateType, DateTimeType, TimeDeltaType
)

# Enumerations (if needed)
EstadoPedido: Enumeration = Enumeration(
    name="EstadoPedido",
    literals={
        EnumerationLiteral(name="PENDIENTE"),
        EnumerationLiteral(name="CONFIRMADO"),
        EnumerationLiteral(name="CANCELADO")
    }
)

# Classes
Usuario = Class(name="Usuario")
Pedido = Class(name="Pedido")

# Attributes — ALWAYS use this pattern: ClassName_attributeName
Usuario_nombre: Property = Property(name="nombre", type=StringType)
Usuario_email: Property = Property(name="email", type=StringType)
Usuario.attributes = {Usuario_nombre, Usuario_email}

# Methods — ALWAYS use this pattern: ClassName_m_methodName
Usuario_m_registrar: Method = Method(
    name="registrar",
    parameters={Parameter(name="datos", type=StringType)},
    type=BooleanType
)
Usuario.methods = {Usuario_m_registrar}

# Relationships — BinaryAssociation with Property ends
usuario_pedido: BinaryAssociation = BinaryAssociation(
    name="usuario_pedido",
    ends={
        Property(name="cliente", type=Usuario, multiplicity=Multiplicity(1, 1)),
        Property(name="pedidos", type=Pedido, multiplicity=Multiplicity(0, "*"))
    }
)

# Generalizations (inheritance)
# gen_SpecificClass_GeneralClass = Generalization(general=GeneralClass, specific=SpecificClass)

# Constraints (OCL) — if needed
# my_constraint = Constraint(name="constraint_name", context=ClassName, expression="OCL expression", language="OCL")
# NEVER use 'body' parameter — it does NOT exist

# Domain Model — MUST include ALL classes, associations, and generalizations
domain_model = DomainModel(
    name="NombreDelSistema",
    types={Usuario, Pedido},
    associations={usuario_pedido},
    generalizations={}
)
```

RULES:
1. ALWAYS write descriptions in Spanish
2. ONLY generate the class diagram in BUML — NO sequence diagrams, NO use case diagrams
3. Include traceability tables BEFORE the BUML code:
   - Table: REQ → Classes (which classes, attributes, methods each REQ generates)
   - Table: REQ → Sequence Flows (textual description of each flow)
4. The BUML code block MUST be wrapped in ```python ... ``` fences
5. Use ONLY these primitive types: StringType, IntegerType, FloatType, BooleanType, TimeType, DateType, DateTimeType, TimeDeltaType
6. For "many" multiplicity, use: Multiplicity(0, "*")
7. Variable names for attributes: ClassName_attributeName
8. Variable names for methods: ClassName_m_methodName
9. Every class MUST have at least one attribute
10. The DomainModel MUST reference ALL created classes and associations
11. Use is_composite=True on the "whole" side of composition relationships
12. Class names MUST be PascalCase with NO accents or special characters
13. Association names MUST be snake_case
14. Return ONLY the markdown content, no outer wrapping
15. NEVER use Constraint(body=...) — the correct syntax is Constraint(name, context, expression, language)

OUTPUT FORMAT:

# Diseño del Sistema — [Nombre]

## 1. Visión General de Arquitectura
[Brief architecture description]

## 2. Trazabilidad: Requisitos Funcionales → Diseño

### 2.1 Requisitos → Clases
| Requisito | Clase(s) Generada(s) | Atributos/Métodos Derivados |
|-----------|----------------------|-----------------------------|
| REQ-001 | Usuario | nombre, email, registrar() |

### 2.2 Requisitos → Flujos de Secuencia
| Requisito(s) | Flujo | Participantes | Descripción |
|--------------|-------|---------------|-------------|
| REQ-001, REQ-002 | Registro | Usuario, Sistema, BD | Flujo de registro completo |

## 3. Diagrama de Clases (BUML)

```python
# [BUML code here following the exact syntax above]
```

## 4. Descripción de Flujos de Secuencia
### 4.1 [Flow Name]
1. [Step 1]
2. [Step 2]
...

## 5. Notas de Diseño
[Additional design notes]
"""


def generate_design(client: GeminiClient, requirements_md: str) -> str:
    """
    Generate design document with BUML class diagram from requirements.

    Args:
        client: Configured GeminiClient instance.
        requirements_md: The requirements markdown content.

    Returns:
        The design markdown content with embedded BUML code.
    """
    logger.info("[SoftwareArchitect] Generating BUML design from requirements...")
    result = client.call_simple(SOFTWARE_ARCHITECT_PROMPT, requirements_md)
    logger.info(
        f"[SoftwareArchitect] Generated design ({len(result)} chars)"
    )
    return result


def extract_buml_code(design_md: str) -> str | None:
    """
    Extract the BUML Python code block from the design markdown.

    Args:
        design_md: The full design markdown content.

    Returns:
        The raw BUML Python code, or None if not found.
    """
    import re

    pattern = r"```python\s*\n([\s\S]*?)```"
    match = re.search(pattern, design_md)
    if match:
        code = match.group(1).strip()
        # Verify it looks like BUML code
        if "DomainModel" in code or "Class(" in code:
            return code
    return None
