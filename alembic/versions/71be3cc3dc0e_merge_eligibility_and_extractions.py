"""merge_eligibility_and_extractions

Revision ID: 71be3cc3dc0e
Revises: 011_add_extractions, 011_add_eligibility_testing
Create Date: 2025-11-24 13:06:39.726580

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '71be3cc3dc0e'
down_revision: Union[str, None] = ('011_add_extractions', '011_add_eligibility_testing')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
