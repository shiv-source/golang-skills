# Project prompt examples

Copy-paste Markdown prompts for using the installed skills in your own Go or Echo project. Prompt files contain only the
prompt; metadata and installation notes live here.

## Prompt metadata

| Prompt                                | File                                                                     | Skills                                           | Use when                                                                                    | Output                                                                                    |
| ------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------ | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Upgrade an existing Go project        | [golang-migration-upgrade.md](golang-migration-upgrade.md)               | `golang-migration`                               | The module is on Go 1.25.x or 1.26.x and needs one adjacent Go minor hop                    | Phased, task-by-task migration with one focused commit per task and a checkpoint          |
| Improve an existing Go 1.27 project   | [golang-quality-improvement.md](golang-quality-improvement.md)           | `golang`; matching `golang-<package>` when used  | The module is already on Go 1.27.x and needs a quality/best-practices review and fixes      | Prioritized findings, phased task-by-task fixes, verification evidence, and deferred work |
| Upgrade an existing Echo v4 project   | [golang-echo-migration-upgrade.md](golang-echo-migration-upgrade.md)     | `golang-echo-migration`                          | The module is on Go 1.27.x and Echo v4; needs one adjacent Echo major hop to v5.5.0         | Phased, task-by-task migration with one focused commit per task and a checkpoint          |
| Improve an existing Echo v5.5 project | [golang-echo-quality-improvement.md](golang-echo-quality-improvement.md) | `golang-echo`; `golang`; matching package skills | The module is on Go 1.27.x and Echo v5.5.x; needs a quality/best-practices review and fixes | Prioritized findings, phased task-by-task fixes, verification evidence, and deferred work |

All prompts require an execution plan in the response split into small, independent, testable tasks, phased execution,
and one focused Conventional Commit per completed task after its checks pass, with a non-empty body explaining why and
recording verification evidence. None pushes or opens a pull request without explicit approval.

## Install skills

Install the skill required for the prompt in your project before using it. Replace `claude-code` with your agent ID and
add `-y` to skip confirmation prompts; see the [repository README](../README.md#install) for all install options.

```bash
# Go 1.27 quality improvement
npx skills add shiv-source/golang-skills --skill golang -a claude-code

# Echo v5.5 quality improvement (install golang above first)
npx skills add shiv-source/golang-skills --skill golang-echo -a claude-code

# Go minor-version migration
npx skills add shiv-source/golang-skills --skill golang-migration -a claude-code

# Echo v4 to v5.5 migration (standalone; Go 1.27.x first)
npx skills add shiv-source/golang-skills --skill golang-echo-migration -a claude-code

# Additional package skill for a supported version (repeat as needed)
npx skills add shiv-source/golang-skills --skill golang-cobra -a claude-code
```

Use `golang-echo`, `golang-cobra`, `golang-jose`, or `golang-pgx` only when the project matches that skill’s supported
version; each skill owns its version gate. See the [repository README](../README.md#install) for all install options,
the [golang skill](../skills/golang/SKILL.md) and [golang-echo skill](../skills/golang-echo/SKILL.md) for current
guidance, and the [golang-migration skill](../skills/golang-migration/SKILL.md) and
[golang-echo-migration skill](../skills/golang-echo-migration/SKILL.md) for their workflow contracts.
