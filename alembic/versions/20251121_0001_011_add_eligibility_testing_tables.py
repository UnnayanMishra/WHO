"""add eligibility testing tables

Revision ID: 011_add_eligibility_testing
Revises: 010_add_tags_table
Create Date: 2025-11-21 00:01:00.000000

Purpose:
    Add eligibility testing tables for automated vendor proposal evaluation

    Features:
    - AI-extracted eligibility criteria from RFP documents
    - Proposal eligibility test runs with overall status
    - Per-criterion test results with AI reasoning
    - Confidence scoring for AI decisions
    - Test history tracking

Business Rules:
    - Criteria extracted from RFP DOCX documents using Azure OpenAI
    - PROJECT_MANAGER can run eligibility tests
    - Overall PASSED status requires all mandatory criteria to pass
    - Tests can be re-run if criteria or proposals change
    - Soft delete preserves historical test results
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.mssql import UNIQUEIDENTIFIER


# revision identifiers, used by Alembic.
revision = '011_add_eligibility_testing'
down_revision = '010_add_tags'
branch_labels = None
depends_on = None


def upgrade() -> None:
    """
    Create eligibility testing tables and update vendor_proposals

    Tables Created:
    1. eligibility_criteria - AI-extracted criteria from RFP documents
    2. proposal_eligibility_tests - Test run metadata
    3. proposal_eligibility_results - Per-criterion test results

    Vendor Proposals Updates:
    - Add eligibility_status column (pending/passed/failed/error)
    - Add last_eligibility_test_id foreign key
    """

    # ========================================================================
    # 1. Create eligibility_criteria table
    # ========================================================================
    op.create_table(
        'eligibility_criteria',
        sa.Column('id', UNIQUEIDENTIFIER(), nullable=False, comment='Unique identifier for this criterion'),
        sa.Column('project_id', UNIQUEIDENTIFIER(), nullable=False, comment='Project this criterion belongs to'),
        sa.Column('extracted_from_document_id', UNIQUEIDENTIFIER(), nullable=True, comment='RFP document this criterion was extracted from'),
        sa.Column('criterion_text', sa.Text(), nullable=False, comment='The eligibility requirement text extracted from RFP'),
        sa.Column('is_mandatory', sa.Boolean(), nullable=False, server_default='1', comment='If True, failing this criterion means proposal is ineligible'),
        sa.Column('display_order', sa.Integer(), nullable=False, server_default='0', comment='Controls presentation order in UI'),
        sa.Column('created_at', sa.DateTime(), nullable=False, server_default=sa.func.getutcdate(), comment='When criterion was extracted'),
        sa.Column('updated_at', sa.DateTime(), nullable=False, server_default=sa.func.getutcdate(), comment='Last update timestamp'),
        sa.Column('deleted_at', sa.DateTime(), nullable=True, comment='Soft delete timestamp (NULL = not deleted)'),
        sa.PrimaryKeyConstraint('id'),
        sa.ForeignKeyConstraint(['project_id'], ['projects.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['extracted_from_document_id'], ['rfp_documents.id'], ondelete='NO ACTION'),
        comment='Eligibility criteria extracted from RFP documents using AI'
    )

    # Create indexes for eligibility_criteria
    op.create_index('ix_eligibility_criteria_id', 'eligibility_criteria', ['id'])
    op.create_index('ix_eligibility_criteria_project_id', 'eligibility_criteria', ['project_id'])
    op.create_index('ix_eligibility_criteria_extracted_from_document_id', 'eligibility_criteria', ['extracted_from_document_id'])

    # ========================================================================
    # 2. Create proposal_eligibility_tests table
    # ========================================================================
    op.create_table(
        'proposal_eligibility_tests',
        sa.Column('id', UNIQUEIDENTIFIER(), nullable=False, comment='Unique identifier for this test run'),
        sa.Column('project_id', UNIQUEIDENTIFIER(), nullable=False, comment='Project this test belongs to'),
        sa.Column('vendor_proposal_id', UNIQUEIDENTIFIER(), nullable=False, comment='Vendor proposal being tested'),
        sa.Column('tested_by_user_id', UNIQUEIDENTIFIER(), nullable=True, comment='User who triggered the eligibility test'),
        sa.Column('overall_status', sa.String(50), nullable=False, server_default='pending', comment='Overall eligibility test status: pending/passed/failed/error'),
        sa.Column('error_message', sa.Text(), nullable=True, comment='Error details if overall_status is ERROR'),
        sa.Column('tested_at', sa.DateTime(), nullable=False, server_default=sa.func.getutcdate(), comment='When test was executed'),
        sa.Column('created_at', sa.DateTime(), nullable=False, server_default=sa.func.getutcdate(), comment='Record creation timestamp'),
        sa.Column('updated_at', sa.DateTime(), nullable=False, server_default=sa.func.getutcdate(), comment='Last update timestamp'),
        sa.PrimaryKeyConstraint('id'),
        sa.ForeignKeyConstraint(['project_id'], ['projects.id'], ondelete='NO ACTION'),
        sa.ForeignKeyConstraint(['vendor_proposal_id'], ['vendor_proposals.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['tested_by_user_id'], ['users.id'], ondelete='NO ACTION'),
        comment='Eligibility test runs for vendor proposals'
    )

    # Create indexes for proposal_eligibility_tests
    op.create_index('ix_proposal_eligibility_tests_id', 'proposal_eligibility_tests', ['id'])
    op.create_index('ix_proposal_eligibility_tests_project_id', 'proposal_eligibility_tests', ['project_id'])
    op.create_index('ix_proposal_eligibility_tests_vendor_proposal_id', 'proposal_eligibility_tests', ['vendor_proposal_id'])
    op.create_index('ix_proposal_eligibility_tests_tested_by_user_id', 'proposal_eligibility_tests', ['tested_by_user_id'])
    op.create_index('ix_proposal_eligibility_tests_tested_at', 'proposal_eligibility_tests', ['tested_at'])

    # ========================================================================
    # 3. Create proposal_eligibility_results table
    # ========================================================================
    op.create_table(
        'proposal_eligibility_results',
        sa.Column('id', UNIQUEIDENTIFIER(), nullable=False, comment='Unique identifier for this result'),
        sa.Column('test_id', UNIQUEIDENTIFIER(), nullable=False, comment='Eligibility test this result belongs to'),
        sa.Column('criterion_id', UNIQUEIDENTIFIER(), nullable=False, comment='Eligibility criterion being evaluated'),
        sa.Column('passed', sa.Boolean(), nullable=False, comment='Whether proposal passed this specific criterion'),
        sa.Column('ai_reasoning', sa.Text(), nullable=False, comment='AI-generated explanation of why criterion passed or failed'),
        sa.Column('confidence_score', sa.Float(), nullable=True, comment='AI confidence level in the decision (0.0 to 1.0)'),
        sa.Column('created_at', sa.DateTime(), nullable=False, server_default=sa.func.getutcdate(), comment='When result was created'),
        sa.PrimaryKeyConstraint('id'),
        sa.ForeignKeyConstraint(['test_id'], ['proposal_eligibility_tests.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['criterion_id'], ['eligibility_criteria.id'], ondelete='NO ACTION'),
        comment='Per-criterion eligibility test results with AI reasoning'
    )

    # Create indexes for proposal_eligibility_results
    op.create_index('ix_proposal_eligibility_results_id', 'proposal_eligibility_results', ['id'])
    op.create_index('ix_proposal_eligibility_results_test_id', 'proposal_eligibility_results', ['test_id'])
    op.create_index('ix_proposal_eligibility_results_criterion_id', 'proposal_eligibility_results', ['criterion_id'])

    # ========================================================================
    # 4. Update vendor_proposals table - Add eligibility fields
    # ========================================================================
    op.add_column(
        'vendor_proposals',
        sa.Column(
            'eligibility_status',
            sa.String(50),
            nullable=False,
            server_default='pending',
            comment='Eligibility test status: pending/passed/failed/error'
        )
    )

    op.add_column(
        'vendor_proposals',
        sa.Column(
            'last_eligibility_test_id',
            UNIQUEIDENTIFIER(),
            nullable=True,
            comment='Most recent eligibility test run for this proposal'
        )
    )

    # Create indexes for new vendor_proposals columns
    op.create_index('ix_vendor_proposals_eligibility_status', 'vendor_proposals', ['eligibility_status'])
    op.create_index('ix_vendor_proposals_last_eligibility_test_id', 'vendor_proposals', ['last_eligibility_test_id'])

    # Add foreign key constraint for last_eligibility_test_id
    # NOTE: Using NO ACTION to avoid cascade path conflicts with SQL Server
    op.create_foreign_key(
        'fk_vendor_proposals_last_eligibility_test_id',
        'vendor_proposals',
        'proposal_eligibility_tests',
        ['last_eligibility_test_id'],
        ['id'],
        ondelete='NO ACTION'
    )


def downgrade() -> None:
    """
    Rollback eligibility testing feature

    Drops:
    - eligibility_criteria table
    - proposal_eligibility_tests table
    - proposal_eligibility_results table
    - vendor_proposals eligibility columns
    """

    # Drop foreign key and columns from vendor_proposals
    op.drop_constraint('fk_vendor_proposals_last_eligibility_test_id', 'vendor_proposals', type_='foreignkey')
    op.drop_index('ix_vendor_proposals_last_eligibility_test_id', 'vendor_proposals')
    op.drop_index('ix_vendor_proposals_eligibility_status', 'vendor_proposals')
    op.drop_column('vendor_proposals', 'last_eligibility_test_id')
    op.drop_column('vendor_proposals', 'eligibility_status')

    # Drop proposal_eligibility_results table
    op.drop_index('ix_proposal_eligibility_results_criterion_id', 'proposal_eligibility_results')
    op.drop_index('ix_proposal_eligibility_results_test_id', 'proposal_eligibility_results')
    op.drop_index('ix_proposal_eligibility_results_id', 'proposal_eligibility_results')
    op.drop_table('proposal_eligibility_results')

    # Drop proposal_eligibility_tests table
    op.drop_index('ix_proposal_eligibility_tests_tested_at', 'proposal_eligibility_tests')
    op.drop_index('ix_proposal_eligibility_tests_tested_by_user_id', 'proposal_eligibility_tests')
    op.drop_index('ix_proposal_eligibility_tests_vendor_proposal_id', 'proposal_eligibility_tests')
    op.drop_index('ix_proposal_eligibility_tests_project_id', 'proposal_eligibility_tests')
    op.drop_index('ix_proposal_eligibility_tests_id', 'proposal_eligibility_tests')
    op.drop_table('proposal_eligibility_tests')

    # Drop eligibility_criteria table
    op.drop_index('ix_eligibility_criteria_extracted_from_document_id', 'eligibility_criteria')
    op.drop_index('ix_eligibility_criteria_project_id', 'eligibility_criteria')
    op.drop_index('ix_eligibility_criteria_id', 'eligibility_criteria')
    op.drop_table('eligibility_criteria')
