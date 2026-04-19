"""
BUML Structural Diff
=====================

Parses two BUML Python code strings and computes a precise structural diff.
This avoids formatting/variable-naming differences from confusing the
traceability agent when comparing AI-generated BUML vs editor-exported BUML.

Extracts: classes (with attributes, methods), associations, enumerations,
generalizations.  Then compares by NAME to detect added/removed/modified
elements.
"""

import re
import logging
from dataclasses import dataclass, field

logger = logging.getLogger(__name__)


# ── Data structures ──────────────────────────────────────────────

@dataclass
class BUMLAttribute:
    name: str
    attr_type: str = ""

@dataclass
class BUMLMethod:
    name: str
    return_type: str = ""
    parameters: list[str] = field(default_factory=list)

@dataclass
class BUMLClass:
    name: str
    attributes: dict[str, BUMLAttribute] = field(default_factory=dict)
    methods: dict[str, BUMLMethod] = field(default_factory=dict)

@dataclass
class BUMLAssociation:
    name: str
    end1_class: str = ""
    end1_role: str = ""
    end1_mult: str = ""
    end2_class: str = ""
    end2_role: str = ""
    end2_mult: str = ""

@dataclass
class BUMLEnumeration:
    name: str
    literals: list[str] = field(default_factory=list)

@dataclass
class BUMLGeneralization:
    general: str
    specific: str

@dataclass
class BUMLModel:
    classes: dict[str, BUMLClass] = field(default_factory=dict)
    associations: dict[str, BUMLAssociation] = field(default_factory=dict)
    enumerations: dict[str, BUMLEnumeration] = field(default_factory=dict)
    generalizations: list[BUMLGeneralization] = field(default_factory=list)


# ── Parsing ──────────────────────────────────────────────────────

def _parse_buml(code: str) -> BUMLModel:
    """Parse BUML Python code into a BUMLModel structure."""
    model = BUMLModel()
    if not code:
        return model

    lines = code.split("\n")

    # 1. Find class definitions: ClassName = Class(name="ClassName")
    class_pattern = re.compile(
        r'(\w+)\s*=\s*Class\s*\(\s*name\s*=\s*["\'](\w+)["\']',
    )
    for line in lines:
        m = class_pattern.search(line)
        if m:
            var_name, class_name = m.group(1), m.group(2)
            model.classes[class_name] = BUMLClass(name=class_name)

    # 2. Find attribute definitions:
    #    ClassName_attrName: Property = Property(name="attrName", type=StringType)
    #  or ClassName_attrName = Property(name="attrName", type=StringType)
    attr_pattern = re.compile(
        r'(\w+?)_(\w+)\s*(?::.*?)?\s*=\s*Property\s*\(\s*name\s*=\s*["\'](\w+)["\']\s*,\s*type\s*=\s*(\w+)',
    )
    for line in lines:
        m = attr_pattern.search(line)
        if m:
            class_prefix, attr_suffix, attr_name, attr_type = (
                m.group(1), m.group(2), m.group(3), m.group(4),
            )
            # Find the class this belongs to
            target_class = None
            for cn in model.classes:
                if cn == class_prefix or cn.lower() == class_prefix.lower():
                    target_class = cn
                    break
            if target_class:
                model.classes[target_class].attributes[attr_name] = BUMLAttribute(
                    name=attr_name, attr_type=attr_type,
                )

    # 2b. Also detect .attributes = {set_of_previously_defined_names}
    #     This is a fallback for when attributes are assigned in bulk
    attrs_assign_pattern = re.compile(
        r'(\w+)\.attributes\s*=\s*\{([^}]+)\}',
    )
    for line in lines:
        m = attrs_assign_pattern.search(line)
        if m:
            class_var = m.group(1)
            attr_refs = m.group(2)
            # Find the class by variable name
            target_class = None
            for cn in model.classes:
                if cn == class_var or cn.lower() == class_var.lower():
                    target_class = cn
                    break
            if target_class:
                # Extract attribute variable references
                ref_names = [r.strip() for r in attr_refs.split(",")]
                for ref in ref_names:
                    ref = ref.strip()
                    if not ref:
                        continue
                    # Try to find this attribute in previously parsed attributes
                    # e.g. ref could be "Cuenta_impuesto"
                    parts = ref.split("_", 1)
                    if len(parts) == 2:
                        attr_name_candidate = parts[1]
                        if attr_name_candidate not in model.classes[target_class].attributes:
                            model.classes[target_class].attributes[attr_name_candidate] = BUMLAttribute(
                                name=attr_name_candidate,
                            )

    # 3. Find method definitions:
    #    ClassName_m_methodName: Method = Method(name="methodName", ...)
    method_pattern = re.compile(
        r'(\w+?)_m_(\w+)\s*(?::.*?)?\s*=\s*Method\s*\(\s*name\s*=\s*["\'](\w+)["\']',
    )
    for line in lines:
        m = method_pattern.search(line)
        if m:
            class_prefix, method_suffix, method_name = (
                m.group(1), m.group(2), m.group(3),
            )
            target_class = None
            for cn in model.classes:
                if cn == class_prefix or cn.lower() == class_prefix.lower():
                    target_class = cn
                    break
            if target_class:
                model.classes[target_class].methods[method_name] = BUMLMethod(
                    name=method_name,
                )

    # 3b. Also detect .methods = {set}
    methods_assign_pattern = re.compile(
        r'(\w+)\.methods\s*=\s*\{([^}]+)\}',
    )
    for line in lines:
        m = methods_assign_pattern.search(line)
        if m:
            class_var = m.group(1)
            method_refs = m.group(2)
            target_class = None
            for cn in model.classes:
                if cn == class_var or cn.lower() == class_var.lower():
                    target_class = cn
                    break
            if target_class:
                ref_names = [r.strip() for r in method_refs.split(",")]
                for ref in ref_names:
                    ref = ref.strip()
                    if not ref:
                        continue
                    # e.g. ref could be "Cuenta_m_calcular"
                    parts = ref.split("_m_", 1)
                    if len(parts) == 2:
                        method_name_candidate = parts[1]
                        if method_name_candidate not in model.classes[target_class].methods:
                            model.classes[target_class].methods[method_name_candidate] = BUMLMethod(
                                name=method_name_candidate,
                            )

    # 4. Find associations (BinaryAssociation or Association)
    #    We search for the full block since ends span multiple lines
    assoc_block_pattern = re.compile(
        r'(\w+)\s*(?::.*?)?\s*=\s*BinaryAssociation\s*\(\s*'
        r'name\s*=\s*["\'](\w+)["\']',
    )
    for m in assoc_block_pattern.finditer(code):
        assoc_name = m.group(2)
        model.associations[assoc_name] = BUMLAssociation(name=assoc_name)

        # Try to parse the ends from the surrounding context
        start = m.start()
        # Find the closing parenthesis of the BinaryAssociation
        depth = 0
        end_pos = start
        for i in range(start, min(start + 1000, len(code))):
            if code[i] == '(':
                depth += 1
            elif code[i] == ')':
                depth -= 1
                if depth == 0:
                    end_pos = i + 1
                    break
        block = code[start:end_pos]

        # Extract Property ends
        end_pattern = re.compile(
            r'Property\s*\(\s*name\s*=\s*["\'](\w+)["\']\s*,\s*type\s*=\s*(\w+)',
        )
        ends = end_pattern.findall(block)
        if len(ends) >= 2:
            model.associations[assoc_name].end1_role = ends[0][0]
            model.associations[assoc_name].end1_class = ends[0][1]
            model.associations[assoc_name].end2_role = ends[1][0]
            model.associations[assoc_name].end2_class = ends[1][1]

    # 5. Find enumerations
    enum_pattern = re.compile(
        r'(\w+)\s*(?::.*?)?\s*=\s*Enumeration\s*\(\s*name\s*=\s*["\'](\w+)["\']',
    )
    for m in enum_pattern.finditer(code):
        enum_name = m.group(2)
        model.enumerations[enum_name] = BUMLEnumeration(name=enum_name)
        # Find literals
        start = m.start()
        depth = 0
        end_pos = start
        for i in range(start, min(start + 500, len(code))):
            if code[i] == '(':
                depth += 1
            elif code[i] == ')':
                depth -= 1
                if depth == 0:
                    end_pos = i + 1
                    break
        block = code[start:end_pos]
        lit_pattern = re.compile(r'EnumerationLiteral\s*\(\s*name\s*=\s*["\'](\w+)["\']')
        for lit_match in lit_pattern.finditer(block):
            model.enumerations[enum_name].literals.append(lit_match.group(1))

    # 6. Find generalizations
    gen_pattern = re.compile(
        r'Generalization\s*\(\s*general\s*=\s*(\w+)\s*,\s*specific\s*=\s*(\w+)',
    )
    for m in gen_pattern.finditer(code):
        model.generalizations.append(BUMLGeneralization(
            general=m.group(1), specific=m.group(2),
        ))

    return model


# ── Diffing ──────────────────────────────────────────────────────

@dataclass
class DiffEntry:
    element_type: str   # "Clase", "Atributo", "Método", "Asociación", "Enumeración", "Generalización"
    element_name: str   # e.g., "Cuenta.impuesto"
    change_type: str    # "Agregado", "Eliminado", "Modificado"
    details: str = ""   # e.g., "en clase Cuenta"

@dataclass
class BUMLDiff:
    entries: list[DiffEntry] = field(default_factory=list)
    has_changes: bool = False

    def to_description(self) -> str:
        """Generate a human-readable description of the changes."""
        if not self.entries:
            return "No se detectaron cambios estructurales."

        lines = [f"Se detectaron {len(self.entries)} cambio(s) estructural(es):\n"]

        added = [e for e in self.entries if e.change_type == "Agregado"]
        modified = [e for e in self.entries if e.change_type == "Modificado"]
        removed = [e for e in self.entries if e.change_type == "Eliminado"]

        if added:
            lines.append("ELEMENTOS AGREGADOS:")
            for e in added:
                detail = f" ({e.details})" if e.details else ""
                lines.append(f"  ✅ {e.element_type}: {e.element_name}{detail}")

        if modified:
            lines.append("\nELEMENTOS MODIFICADOS:")
            for e in modified:
                detail = f" ({e.details})" if e.details else ""
                lines.append(f"  ✏️ {e.element_type}: {e.element_name}{detail}")

        if removed:
            lines.append("\nELEMENTOS ELIMINADOS:")
            for e in removed:
                detail = f" ({e.details})" if e.details else ""
                lines.append(f"  ❌ {e.element_type}: {e.element_name}{detail}")

        return "\n".join(lines)


def compute_buml_diff(before_code: str, after_code: str) -> BUMLDiff:
    """
    Compare two BUML code strings and return a structured diff.

    This performs structural comparison (by element names) so it is
    immune to formatting/variable-naming differences between
    AI-generated BUML and editor-exported BUML.
    """
    diff = BUMLDiff()

    before = _parse_buml(before_code)
    after = _parse_buml(after_code)

    logger.info(
        "[BUMLDiff] Before: %d classes, %d associations | After: %d classes, %d associations",
        len(before.classes), len(before.associations),
        len(after.classes), len(after.associations),
    )

    # ── Compare classes ──
    before_class_names = set(before.classes.keys())
    after_class_names = set(after.classes.keys())

    # Added classes
    for cn in after_class_names - before_class_names:
        attrs = ", ".join(after.classes[cn].attributes.keys())
        diff.entries.append(DiffEntry(
            element_type="Clase",
            element_name=cn,
            change_type="Agregado",
            details=f"con atributos: {attrs}" if attrs else "sin atributos",
        ))

    # Removed classes
    for cn in before_class_names - after_class_names:
        diff.entries.append(DiffEntry(
            element_type="Clase",
            element_name=cn,
            change_type="Eliminado",
        ))

    # Modified classes (compare attributes and methods)
    for cn in before_class_names & after_class_names:
        bc = before.classes[cn]
        ac = after.classes[cn]

        # Compare attributes
        before_attrs = set(bc.attributes.keys())
        after_attrs = set(ac.attributes.keys())

        for attr in after_attrs - before_attrs:
            attr_type = ac.attributes[attr].attr_type
            diff.entries.append(DiffEntry(
                element_type="Atributo",
                element_name=f"{cn}.{attr}",
                change_type="Agregado",
                details=f"tipo: {attr_type}" if attr_type else "en clase " + cn,
            ))

        for attr in before_attrs - after_attrs:
            diff.entries.append(DiffEntry(
                element_type="Atributo",
                element_name=f"{cn}.{attr}",
                change_type="Eliminado",
                details=f"de la clase {cn}",
            ))

        # Check for type changes in existing attributes
        for attr in before_attrs & after_attrs:
            bt = bc.attributes[attr].attr_type
            at = ac.attributes[attr].attr_type
            if bt and at and bt != at:
                diff.entries.append(DiffEntry(
                    element_type="Atributo",
                    element_name=f"{cn}.{attr}",
                    change_type="Modificado",
                    details=f"tipo cambió de {bt} a {at}",
                ))

        # Compare methods
        before_methods = set(bc.methods.keys())
        after_methods = set(ac.methods.keys())

        for meth in after_methods - before_methods:
            diff.entries.append(DiffEntry(
                element_type="Método",
                element_name=f"{cn}.{meth}()",
                change_type="Agregado",
                details=f"en clase {cn}",
            ))

        for meth in before_methods - after_methods:
            diff.entries.append(DiffEntry(
                element_type="Método",
                element_name=f"{cn}.{meth}()",
                change_type="Eliminado",
                details=f"de la clase {cn}",
            ))

    # ── Compare associations ──
    before_assoc_names = set(before.associations.keys())
    after_assoc_names = set(after.associations.keys())

    for an in after_assoc_names - before_assoc_names:
        a = after.associations[an]
        diff.entries.append(DiffEntry(
            element_type="Asociación",
            element_name=an,
            change_type="Agregado",
            details=f"{a.end1_class} ↔ {a.end2_class}" if a.end1_class else "",
        ))

    for an in before_assoc_names - after_assoc_names:
        diff.entries.append(DiffEntry(
            element_type="Asociación",
            element_name=an,
            change_type="Eliminado",
        ))

    # ── Compare enumerations ──
    before_enum_names = set(before.enumerations.keys())
    after_enum_names = set(after.enumerations.keys())

    for en in after_enum_names - before_enum_names:
        literals = ", ".join(after.enumerations[en].literals)
        diff.entries.append(DiffEntry(
            element_type="Enumeración",
            element_name=en,
            change_type="Agregado",
            details=f"literales: {literals}" if literals else "",
        ))

    for en in before_enum_names - after_enum_names:
        diff.entries.append(DiffEntry(
            element_type="Enumeración",
            element_name=en,
            change_type="Eliminado",
        ))

    # Compare enum literals for shared enums
    for en in before_enum_names & after_enum_names:
        bl = set(before.enumerations[en].literals)
        al = set(after.enumerations[en].literals)
        for lit in al - bl:
            diff.entries.append(DiffEntry(
                element_type="Literal de Enumeración",
                element_name=f"{en}.{lit}",
                change_type="Agregado",
            ))
        for lit in bl - al:
            diff.entries.append(DiffEntry(
                element_type="Literal de Enumeración",
                element_name=f"{en}.{lit}",
                change_type="Eliminado",
            ))

    # ── Compare generalizations ──
    before_gens = {(g.general, g.specific) for g in before.generalizations}
    after_gens = {(g.general, g.specific) for g in after.generalizations}

    for gen, spec in after_gens - before_gens:
        diff.entries.append(DiffEntry(
            element_type="Generalización",
            element_name=f"{spec} → {gen}",
            change_type="Agregado",
            details=f"{spec} hereda de {gen}",
        ))

    for gen, spec in before_gens - after_gens:
        diff.entries.append(DiffEntry(
            element_type="Generalización",
            element_name=f"{spec} → {gen}",
            change_type="Eliminado",
        ))

    diff.has_changes = len(diff.entries) > 0
    logger.info("[BUMLDiff] Found %d structural changes", len(diff.entries))
    return diff
