# Contribute to Cloudsmith for Docker Desktop

Bug reports, feature requests, documentation fixes, and code changes are
welcome. For security issues, follow the [security policy](SECURITY.md).

## Set up your development environment

1. Fork the repository, clone your fork, and open the project directory.
2. Install [mise](https://mise.jdx.dev/getting-started.html). Review
   `mise.toml`, then install the pinned Node.js, pnpm, and development tools.

   ```sh
   mise trust
   mise install
   ```

3. To run the checks before each commit, run `mise run hooks`.

The React dashboard in `ui/` calls the Cloudsmith packages API directly
over HTTPS. Docker Desktop supplies the client for local image operations.
The image contains the compiled dashboard, icon, license, and `metadata.json`.
There is no service to run.

## Run the checks

| Command | What it checks |
| --- | --- |
| `mise run deps` | Frozen pnpm install |
| `mise run test` | Upgrades, cached images, sync, grouping, search, Docker references and pull progress |
| `mise run lint` | Pre-commit checks including Biome, TypeScript, actionlint, and zizmor |
| `mise run audit` | pnpm dependency advisories |
| `mise run secrets` | Working tree and Git history for exposed credentials |
| `mise run build` | Production dashboard in `ui/build/` |
| `mise run image` | Compare files in both AMD64 and ARM64 images with the build |
| `mise run ci` | Lint, tests, audit, and both image builds |

Unit tests use local data and require no Cloudsmith credentials. Image builds
require a running Docker engine and Buildx. Run `mise run local` to build
and load a development image without installing it.

Update tool versions in `mise.toml` and refresh `mise.lock` with `mise lock`.
Commit dashboard dependency changes with `ui/pnpm-lock.yaml`. The dashboard's
seven-day cooldown applies when you update the lockfile.

```sh
mise exec -- biome check --write ui/src ui/test ui/vite.config.ts
mise exec -- pnpm --dir ui outdated
```

## Preview in a browser

Run `mise run deps`, then `mise exec -- pnpm --dir ui dev`.
Open [the dashboard](http://localhost:3000/) to enter a repository or
[the live demo](http://localhost:3000/?demo) to browse the public
`isc/docker` repository. Search, grouping, and copying work in a browser.
Pulling and removing images require Docker Desktop.

The browser uses a preview theme. Inside Docker Desktop, the extension uses
the [Docker MUI theme](https://docs.docker.com/extensions/extensions-sdk/design/mui-best-practices/)
for typography, colours, and controls. Keep React and MUI within the theme
package's supported peer versions. The Cloudsmith wordmark lives in
`ui/src/Logo.tsx` and the extension icon in `ui/public/cloudsmith.svg`.

## Test in Docker Desktop

Start Docker Desktop and [enable extensions](https://docs.docker.com/extensions/settings-feedback/).
Run `mise run install` for the first build. If you already have the
extension, run `mise run update`. Both commands use the local
`cloudsmith/docker-desktop-extension:dev` image. Run `mise run debug` to update
an installed extension and open the debugger.

Follow the [instructions for browsing images](README.md#browse-images) with a
test repository. Check that you can sync, filter, copy a reference, and pull
the image. Confirm that removing the local image leaves it in Cloudsmith.

## Submit a pull request

1. Start a branch from `main`. Keep the change focused, add tests for changes
   in behavior, and update the documentation.
2. Run `mise run ci` and `mise run secrets`. Remove credentials and private
   package details from screenshots, logs, and test data.
3. Open a pull request against `main`. Describe the problem, how you tested
   the change, and any compatibility impact.

Use [Conventional Commits](https://www.conventionalcommits.org/) for commit
messages and pull request titles. For example, `fix: preserve the digest when
copying an image reference` requests a patch release. Maintainers squash
merge pull requests using the title as the commit message.
See [Releasing](RELEASING.md) for versioning details.

Contributions use the project's [Apache License 2.0](LICENSE).
