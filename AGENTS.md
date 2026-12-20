# AGENTS.md

This file provides guidance to AI coding agents when working with code in this repository.

## DevContainer environment

This project runs pnpm only in a DevContainer, to isolate package code from the host. For the design of the isolation, see `.devcontainer/DESIGN.md`.

- Do not run npm, npx, or pnpm on the host. Run every pnpm command through `devcontainer exec`.
- The pre-commit git hook runs `pnpm run pre-commit` in the DevContainer of the working tree.

### Required setup

- Docker Desktop, installed and running
- DevContainer CLI (`npm install -g @devcontainers/cli`)

### Start the container

```bash
devcontainer up --workspace-folder .
```

Each git worktree has its own DevContainer. In a new worktree, run this command once before the other commands.

### Restart the container

Restart the container in these cases:

- Orphaned Chrome processes remain after a hung test process was killed.
- A watch mode ran for a long time.
- The message "Port 63315 is in use" appears.

Use these commands. `docker start` alone does not apply the DevContainer configuration, such as `--shm-size=2g`.

```bash
docker stop $(docker ps -q --filter "label=devcontainer.local_folder=$(pwd)")
devcontainer up --workspace-folder .
```

## Development commands

```bash
devcontainer exec --workspace-folder . pnpm run build
devcontainer exec --workspace-folder . pnpm run buildTS
devcontainer exec --workspace-folder . pnpm run watch:tsc
devcontainer exec --workspace-folder . pnpm run demo
devcontainer exec --workspace-folder . pnpm run start:dev
devcontainer exec --workspace-folder . pnpm run test
devcontainer exec --workspace-folder . pnpm run test:watch
devcontainer exec --workspace-folder . pnpm run coverage
devcontainer exec --workspace-folder . pnpm run lint
devcontainer exec --workspace-folder . pnpm exec biome check --write
```

## Generated files

Do not edit files in `docs/`. `pnpm run demo` generates `docs/demo/` from `demoSrc/` and overwrites manual changes. To change a demo page, edit `demoSrc/`.

## Test scope

The tests cover the behavior of this library, its error handling, its options, and its integration with Three.js and the DOM. Do not add tests for these areas:

- Type checks that the TypeScript compiler performs
- Failures of the JavaScript engine, such as memory corruption
- Bugs and non-standard behavior of browsers
- Failures of the operating system or the hardware
- Attacks, such as prototype pollution or the injection of malicious code

## Git branch strategy

This project follows [GitHub Flow](https://docs.github.com/en/get-started/using-github/github-flow). Create a branch from `main` for each change, and merge it through a pull request. Direct pushes to `main` are blocked.

## Text styling guidelines

@.claude/fragments/documentation/text-styling-guidelines.md

## JSDoc documentation guidelines

@.claude/fragments/documentation/jsdoc-guidelines.md

## Pull request guidelines

@.claude/fragments/documentation/pull-request-guidelines.md
