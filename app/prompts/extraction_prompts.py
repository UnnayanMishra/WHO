"""
Extraction Prompts Loader

Purpose:
    Load and manage prompts from text files for RFP extraction.
    Prompts are stored in separate .txt files for easy modification.

Usage:
    from app.prompts.extraction_prompts import load_prompt, get_extraction_prompt

    # Load raw prompt
    prompt = load_prompt("eligibility_criteria")

    # Get formatted prompt with document text
    full_prompt = get_extraction_prompt("eligibility_criteria", document_text)
"""

from pathlib import Path
import logging

logger = logging.getLogger("rfp_tool.prompts")

# Directory containing prompt files
PROMPTS_DIR = Path(__file__).parent


def load_prompt(prompt_name: str) -> str:
    """
    Load a prompt from a text file.

    Args:
        prompt_name: Name of the prompt file (without .txt extension)

    Returns:
        The prompt text content

    Raises:
        FileNotFoundError: If prompt file doesn't exist
    """
    prompt_path = PROMPTS_DIR / f"{prompt_name}.txt"

    if not prompt_path.exists():
        logger.error(f"Prompt file not found: {prompt_path}")
        raise FileNotFoundError(f"Prompt file not found: {prompt_name}.txt")

    content = prompt_path.read_text(encoding="utf-8")
    logger.debug(f"Loaded prompt: {prompt_name} ({len(content)} chars)")

    return content


def get_extraction_prompt(prompt_name: str, document_text: str) -> str:
    """
    Get a formatted extraction prompt with document text inserted.

    Args:
        prompt_name: Name of the prompt file
        document_text: The extracted text from the RFP document

    Returns:
        Complete prompt with document text inserted
    """
    base_prompt = load_prompt(prompt_name)

    # Replace placeholder with actual document text
    formatted_prompt = base_prompt.replace("{DOCUMENT_TEXT}", document_text)

    return formatted_prompt


def get_all_prompts() -> dict:
    """
    Load all available prompts.

    Returns:
        Dictionary of prompt_name -> prompt_content
    """
    prompts = {}

    for prompt_file in PROMPTS_DIR.glob("*.txt"):
        prompt_name = prompt_file.stem
        try:
            prompts[prompt_name] = load_prompt(prompt_name)
        except Exception as e:
            logger.warning(f"Failed to load prompt {prompt_name}: {e}")

    return prompts
