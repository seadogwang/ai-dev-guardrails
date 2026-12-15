---
name: kiro-spec-impl
description: Execute selected specification tasks using test-driven development
---



## Invocation contract

Use only arguments supplied in the explicit invocation. Angle-bracket names below are parsed values, not literal text. Never infer or add an approval flag; phase approval remains a human decision.

Steering files are optional: check that each referenced file exists before reading it. If absent, continue with AGENTS.md and the applicable .ai/rules instead of failing or inventing steering content.

# Execute Spec Tasks with TDD

Execute implementation tasks for **<feature-name>** using Kent Beck's Test-Driven Development methodology.

## Instructions

### Pre-Execution Validation
Validate required files exist for feature **<feature-name>**:
- Requirements: `.kiro/specs/<feature-name>/requirements.md`
- Design: `.kiro/specs/<feature-name>/design.md`  
- Tasks: `.kiro/specs/<feature-name>/tasks.md`
- Metadata: `.kiro/specs/<feature-name>/spec.json`

### Context Loading

**Core Steering:**
- Structure: `.kiro/steering/structure.md`
- Tech Stack: `.kiro/steering/tech.md`  
- Product: `.kiro/steering/product.md`

**Custom Steering:**
- Additional `*.md` files in `.kiro/steering/` (excluding structure.md, tech.md, product.md)

**Spec Documents for <feature-name>:**
- Metadata: `.kiro/specs/<feature-name>/spec.json`
- Requirements: `.kiro/specs/<feature-name>/requirements.md`
- Design: `.kiro/specs/<feature-name>/design.md`
- Tasks: `.kiro/specs/<feature-name>/tasks.md`

### Task Execution
1. **Feature**: <feature-name>  
2. **Task numbers**: <second-argument> (optional, defaults to all pending tasks)
3. **Load all context** (steering + spec documents)
4. **Execute selected tasks** using TDD methodology

### TDD Implementation
For each selected task:

1. **RED**: Write failing tests first
2. **GREEN**: Write minimal code to pass tests  
3. **REFACTOR**: Clean up and improve code structure
4. **Verify**: 
   - All tests pass
   - No regressions in existing tests
   - Code quality and test coverage maintained
5. **Mark Complete**: Update checkbox from `- [ ]` to `- [x]` in tasks.md

**Note**: Follow Kent Beck's TDD methodology strictly, implementing only the specific task requirements.

## Implementation Notes

- **Feature**: Use `<feature-name>` for feature name
- **Tasks**: Use `<second-argument>` for specific task numbers (optional)
- **Validation**: Check all required spec files exist
- **TDD Focus**: Always write tests before implementation
- **Task Tracking**: Update checkboxes in tasks.md as completed
