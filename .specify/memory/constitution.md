<!--
Sync Impact Report:
- Version change: [unversioned scaffold] → 1.0.0
- Modified principles: none; replaced all placeholder principles with project-specific principles
- Added sections: Core Principles, Documentation Quality, Development Workflow
- Removed sections: none
- Follow-up TODOs: RATIFICATION_DATE is unknown and is marked TODO
-->
# StateofSA Constitution

## Core Principles

### I. Clarity Before Complexity

Repository changes MUST favor clear, understandable solutions over unnecessary abstraction. New dependencies,
infrastructure, and abstractions require an explicit reason tied to a current project need. Keep public behavior,
configuration, and developer workflows documented and easy to discover.

### II. Library-First Development

Reusable functionality MUST be organized into cohesive, independently testable units with clear responsibilities.
Libraries and modules MUST define stable interfaces, document their purpose, and remain usable without
application-specific setup where feasible.

### III. Test-First Implementation

Every behavior change MUST begin with a reproducible failing test or explicit validation of the expected defect.
Tests MUST be reviewed for relevance before implementation, then the implementation MUST make the tests pass
without weakening assertions. The red-green-refactor cycle is the required default workflow.

### IV. Integration and Contract Validation

Changes crossing module, service, file-format, or configuration boundaries MUST include integration or contract
validation that demonstrates compatibility on both sides. Shared schemas and public interfaces MUST have explicit
compatibility expectations.

### V. Observability and Reproducibility

Operational behavior MUST be observable through structured logs, actionable errors, or documented diagnostics.
Build, test, review, and deployment steps MUST be reproducible from repository-owned commands and configuration.
Sensitive values MUST never be committed or written into logs.

## Documentation Quality

Project documentation MUST describe purpose, setup, use, constraints, and verification steps. Markdown and source
comments MUST remain accurate after code changes. Public behavior and configuration changes MUST include matching
documentation updates. Ambiguity in requirements MUST be resolved before implementation.

## Development Workflow

All changes MUST pass the applicable automated tests and static checks before review. Pull requests MUST explain the
problem, implementation, risks, and validation performed. Reviewers MUST verify requirement alignment, backward
compatibility, security, test coverage, and adherence to this constitution. Complexity, exceptions, and deferred
work MUST be documented and reassessed at the next governance review.

## Governance

This constitution supersedes conflicting repository conventions and practices. Amendments require a documented
proposal, review, migration plan for affected work, and an updated version and amendment date. The constitution
MUST be reviewed whenever a major architectural, testing, or governance practice changes.

Semantic versioning applies to constitution changes:

- MAJOR: Backward-incompatible governance or principle removals or redefinitions.
- MINOR: A new principle or section, or materially expanded guidance.
- PATCH: Clarifications, wording corrections, or non-semantic refinements.

Every pull request and constitution review MUST verify compliance with the current principles. Unresolved
compliance concerns MUST be recorded explicitly with an owner and follow-up action.

**Version**: 1.0.0 | **Ratified**: TODO(RATIFICATION_DATE): record the original project adoption date | **Last Amended**: 2026-11-29
