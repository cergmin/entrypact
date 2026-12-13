# EntryPact memory bank

Start with the [product brief](product.md) and [current state](active.md). Use the table to find the document that owns each topic. Write all entries in English.

| Question | Where to read and update |
| --- | --- |
| Who uses EntryPact and why? | [Product brief](product.md) |
| What works today and what is unresolved? | [Current state](active.md) |
| Why did we choose this approach? | [Decisions](decisions.md) |
| How do I format TypeScript? | [Code style](../README.md#code-style) |
| Where do shared utilities live and how do imports resolve? | [Import aliases](../README.md#import-aliases) |
| How do pages and navigation work? | [01 · Static frontend](specs/01-frontend.md) |
| How do users sign in and who checks access? | [02 · Authentication and authorization](specs/02-auth.md) |
| How do operators configure applications and roles? | [03 · Configuration and roles](specs/03-configuration.md) |
| How are services started, stopped and packaged? | [04 · Development and production infrastructure](specs/04-infrastructure.md) |
| How do I test behavior, security and screenshots? | [05 · Regression tests](specs/05-testing.md) |
| How do users choose a language and region? | [06 · Language and region](specs/06-localization.md) |
| How do I add a requirement? | [Spec template](specs/_template.md) and [update rules](../AGENTS.md) |
| How do I reproduce the setup? | [Development guide](../README.md) and [deployment example](../example/README.md) |

Keep requirements in specs and exact versions in manifests and the lockfile. Keep `active.md` short and current. Git records edits. Use `decisions.md` to explain choices whose rationale would otherwise be lost.

The structure adapts [Cline Memory Bank](https://cline.bot/blog/memory-bank-how-to-make-cline-an-ai-agent-that-never-forgets) to separate durable context from current work. The spec format draws on [GitHub Spec Kit](https://github.com/github/spec-kit/blob/main/templates/spec-template.md) for scenarios, verifiable outcomes and explicit assumptions. Agents enter through [AGENTS.md](https://developers.openai.com/codex/guides/agents-md/).
