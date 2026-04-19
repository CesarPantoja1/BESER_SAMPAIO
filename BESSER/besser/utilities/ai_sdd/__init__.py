"""
AI-SDD (AI Spec-Driven Development) Module
==========================================

Isolated module containing 4 AI agents for spec-driven development:
- Business Analyst: Generates requirements (BR → REQ)
- Software Architect: Generates BUML class diagram from requirements
- Vibe Modeling: Applies natural language changes to BUML
- Traceability: Maintains BR → REQ → Design chain

Designed for future extraction to an MCP (Model Context Protocol) server.
"""

__version__ = "1.0.0"
