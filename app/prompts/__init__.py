"""
Prompts Package

Centralized prompt management for RFP extraction.
All prompts are stored in separate files for easy modification.

Usage:
    from app.prompts import load_prompt, get_extraction_prompt

    prompt = load_prompt("eligibility_criteria")
    full_prompt = get_extraction_prompt("eligibility_criteria", document_text)
"""

from app.prompts.extraction_prompts import (
    load_prompt,
    get_extraction_prompt,
    PROMPTS_DIR
)

__all__ = [
    "load_prompt",
    "get_extraction_prompt",
    "PROMPTS_DIR"
]
