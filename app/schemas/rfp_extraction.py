"""
RFP Extraction Schemas

Pydantic schemas for RFP extraction API requests/responses
"""

from pydantic import BaseModel, Field
from typing import Optional, Dict, Any
from datetime import datetime
from uuid import UUID


class ExtractionResponse(BaseModel):
    """
    Full extraction response for project-level extraction

    extracted_data contains:
    - eligibility_criteria: str
    - evaluation_criteria: str (JSON array of KPIs)
    - score_criteria: str
    """
    id: UUID
    project_id: UUID
    extracted_data: Dict[str, Any] = Field(
        default_factory=dict,
        description="JSON containing eligibility, evaluation, and score criteria"
    )
    extraction_status: str = Field(..., description="Status: pending, processing, completed, failed")
    extraction_error: Optional[str] = Field(None, description="Error message if failed")
    extracted_at: Optional[datetime] = Field(None, description="When extraction completed")
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True
