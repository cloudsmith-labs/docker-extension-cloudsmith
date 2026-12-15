# Release the Docker Desktop extension

## Configure GitHub

1. Keep `main` as the default branch. Enable **Allow squash merging** and
   **Allow auto-merge** in the repository settings. Use the pull request title
   as the default squash commit message.
2. Allow GitHub Actions to run. Add `CLOUDSMITH_BOT_PR_TOKEN` to both
   **Actions** and **Dependabot** secrets. Use a Cloudsmith Bot token scoped
   to this repository with write access to contents and pull requests.
   The Actions secret lets release-please open pull requests that trigger
   continuous integration (CI). The Dependabot secret lets the bot approve
   and merge dependency updates.
3. If the branch rules require signed commits, add the bot's private SSH
   signing key as the `CLOUDSMITH_BOT_SSH_KEY` Actions secret. Register its
   public key as a signing key on the bot account. The Release workflow
   signs the commit on the release branch when both bot secrets are present.
4. After the first CI and Security runs, protect `main`. Require pull
   requests, an up-to-date branch, and the following checks.
   - **Verify extension**
   - **Audit GitHub Actions workflows**
   - **Scan for committed secrets**
5. Enable the dependency graph, Dependabot alerts, and Dependabot security
   updates. Keep the **auto-merge** job out of the required checks because
   it waits for them.
6. Configure CodeQL for JavaScript/TypeScript and GitHub Actions. Keep the
   language list aligned with the sources on `main`. Scans for removed
   languages fail when CodeQL finds no source files.

Without the bot token, release-please falls back to `GITHUB_TOKEN`. This
requires **Allow GitHub Actions to create and approve pull requests** in
**Settings > Actions > General**. If CI doesn't start on a release pull
request, check the bot token and the repository's workflow permissions.

## Manage dependency updates

Dependabot checks pnpm packages and GitHub
Actions weekly. It groups minor and patch updates and applies a seven-day
cooldown to version updates. Security updates have a separate group.
GitHub uses the `npm` ecosystem for [pnpm lockfiles](https://docs.github.com/en/code-security/reference/supply-chain-security/supported-ecosystems-and-repositories).

The auto-merge workflow only approves pull requests opened and updated by
Dependabot in this repository. For patch and minor updates, it waits for
the required checks, requests a rebase if the branch is behind `main`, and
otherwise enables squash merging for the checked commit. Review major
updates and updates without a recognized version change manually.

## Configure Cloudsmith dependency resolution

Trusted builds in `cloudsmith-labs/docker-extension-cloudsmith` use the
Cloudsmith Meta repository for pnpm packages. Set up a
read-only service account and a GitHub Actions OpenID Connect (OIDC)
provider. Set its `repository` claim to the full GitHub repository name.
The provider must allow pull requests from branches in this repository
as well as pushes to `main`.

Add these Actions secrets before running CI in Cloudsmith Labs.

| Secret | Value |
| --- | --- |
| `CLOUDSMITH_DEPS_ORG` | Workspace slug |
| `CLOUDSMITH_DEPS_REPO` | Repository slug |
| `CLOUDSMITH_DEPS_SERVICE_SLUG` | Service account slug |
| `CLOUDSMITH_DEPS_NPM_DOMAIN` | Workspace-specific npm host without a scheme or repository path |
| `CLOUDSMITH_DEPS_API_HOST` | Cloudsmith API host without a scheme |

The setup action uses the Cloudsmith CLI from mise to exchange the GitHub
OIDC token for a short-lived credential. The pnpm configuration file
stays in the runner's temporary directory. Meta enforces the cooldown, so
pnpm skips the local age check for packages that Meta just cached.
The Docker build receives only the dashboard, extension metadata, and license.

Forks, other repositories and Dependabot pull requests use public
registries. Trusted Labs builds fail if the configuration is incomplete.

## Publish a release

The manifest starts at `0.1.2`, the existing Docker Hub version. The
`bootstrap-sha` in `release-please-config.json` excludes commits through the
last change before automated releases.

1. To publish images, set the Actions secrets `DOCKERHUB_USERNAME` and
   `DOCKERHUB_TOKEN` for an account that can push to
   `cloudsmith/docker-desktop-extension`. Set the repository variable
   `PUBLISH_TO_DOCKER_HUB` to `true`. Leave it unset for GitHub-only releases.
2. Squash merge changes to `main`. [release-please](https://github.com/googleapis/release-please)
   opens or updates a release pull request when there are releasable changes.
   A `fix` increments the patch version and a `feat` increments the minor
   version. A breaking change such as `feat!` increments the minor version
   before 1.0 and the major version afterward.
3. Review `CHANGELOG.md`, `version.txt`, and `.release-please-manifest.json`.
   Verify that the signed commit has a parent on `main` and that the checks
   pass. Keep the release pull request open for explicit maintainer approval.
   Merging it triggers publication.
4. Check the [GitHub release](https://github.com/cloudsmith-labs/docker-extension-cloudsmith/releases)
   and its `vX.Y.Z` tag. The workflow tests, audits, and builds that tag.
   When publishing is enabled, it pushes `X.Y.Z` to Docker Hub. Replace `X.Y.Z` with the release
   version and confirm the image includes `linux/amd64` and `linux/arm64`.

   ```sh
   docker buildx imagetools inspect cloudsmith/docker-desktop-extension:X.Y.Z
   ```

If Docker Hub publishing fails, rerun the failed job. To publish a missing
image manually, check out the release tag in a clean checkout, sign in
with `docker login`, and run `TAG="v$(cat version.txt)" mise run publish`.
The target checks that the tag matches the release and stops if it finds an
existing image.
