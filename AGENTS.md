# AGENTS

This repository is one team's hackathon project. The team works in it together, people and agents.

## Where things go

- **Code**: `src/`.
- **Data**: `data/`. Large files go through Git LFS.
- **Knowledge**: `docs/`, an Obsidian vault. Start at `docs/index.md`; the mission or project is at its top.
- **Tasks**: GitHub Issues in this repository. See `docs/agents/issue-tracker.md`.
- **Agent config**: `AGENTS.md` and `.agents/skills/` are canonical; `CLAUDE.md` and `.claude/skills/` are thin shims for Claude Code. Edit the canonical files only.

## Working together

- **Start** every session with `git pull --rebase` on `dev`, before you read or change any file.
- **After a pull** that brings in commits, run `git diff --name-only ORIG_HEAD HEAD -- AGENTS.md CLAUDE.md .agents docs/agents` and re-read every file it lists: the copy in your context is out of date.
- **Branches**: `dev` is the working trunk, where feature pull requests merge. `main` is the stable release branch: only `dev` merges into it, at team milestones; never commit directly to `main`.
- **Code** goes through the issue's branch and a pull request into `dev` (`/implement`, `/close`): one issue, one branch. The pull request body names the issue with `Closes #<n>`, so merging closes it.
- **Knowledge** goes to `dev` through `/promote`.
- **Instructions** (`AGENTS.md`, `.agents/skills/`, `docs/agents/`) go to `dev` directly: commit and push each change right away, so every teammate's agent runs on the same rules.
- **Rejected push**: `git pull --rebase`, resolve the conflict, push again; never force-push.
- **Personal notes** stay in `docs/personal/` and never sync.

Secrets stay in your password manager or environment, never in files, issues or commits.

## Agent skills

### Issue tracker

GitHub Issues in this repository, through the `gh` CLI. See `docs/agents/issue-tracker.md`. To switch trackers, copy the matching seed from `.agents/skills/setup-agent-harness/` (such as `issue-tracker-local.md` or `issue-tracker-linear.md`) over `issue-tracker.md`, and update this line and **Tasks** above.

### Domain docs

The knowledge base is the `docs/` vault. See `docs/agents/domain.md`.
