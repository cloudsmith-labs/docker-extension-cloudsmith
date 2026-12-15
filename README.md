# Cloudsmith for Docker Desktop

Find Docker images in a public or private [Cloudsmith](https://cloudsmith.com/)
repository and pull them into Docker Desktop. You can search by name or tag,
check which architectures an image supports, and copy an image reference for
the Docker CLI.

> [!NOTE]
> This experimental [Cloudsmith Labs](https://github.com/cloudsmith-labs)
> project has limited support. Features can change between releases.
> [Open an issue](https://github.com/cloudsmith-labs/docker-extension-cloudsmith/issues)
> to report a bug or suggest a change.

![Docker Desktop showing Cloudsmith images, tags, and supported architectures](screenshots/images.png)

## Install the extension

Start Docker Desktop and enable [Docker Extensions](https://docs.docker.com/extensions/settings-feedback/).
Your settings must allow [extensions outside the Docker Marketplace](https://docs.docker.com/extensions/non-marketplace/).

For private repositories, use the current source build until a release newer
than `0.1.2` is available. To build and install the extension, clone this
repository and install [mise](https://mise.jdx.dev/getting-started.html).
Review `mise.toml`, then run these commands from the project directory.

```sh
mise trust
mise install
mise run install
```

To install a published release instead, replace `VERSION` with a tag from
[Docker Hub](https://hub.docker.com/r/cloudsmith/docker-desktop-extension/tags).
Docker Hub tags omit the `v` prefix.

```sh
docker extension install cloudsmith/docker-desktop-extension:VERSION
docker extension ls
```

## Browse images

1. In Docker Desktop, open **Cloudsmith** under **Extensions** and select **Config**.
2. Enter **Organization (workspace)** and **Repository**. For
   `docker.cloudsmith.io/acme/containers/web:latest`, use `acme` and `containers`.
3. For a private repository, enter an API key with read access. Select
   **Remember API key on this device** to save it after a successful sync.
4. Select **Sync images**. The extension opens **Images** and searches across
   every page. **Show more** displays another 100 results.

The extension reopens the last repository you synced. It reuses an existing
saved API key for the matching organization and repository, including keys
saved by the original extension. Docker Desktop stores one remembered key in
the extension’s local storage. **Forget key** in **Config** clears the key and
cached list. Docker’s registry login stays unchanged.

Docker Desktop caches the last synced image list for offline browsing, including
tags and architectures. The extension shows **Cached** until a refresh succeeds.
It skips the offline cache for private images accessed with a session-only key.
If an older cache has only a tag for a version, sync to get its digest.

Search by organization, repository, image name, display name or digest. Click a
tag to filter by it, or type it in **Exact tag**. Click the selected tag again
to clear the filter. In **Config**, **Group images by name** shows three versions
per image. Select **See more** to expand a group. Search includes hidden versions.

## Pull an image

For private images, sign in to the [Cloudsmith Docker registry](https://docs.cloudsmith.com/formats/docker-registry)
first. Docker uses its own credentials. For an entitlement token, enter
`WORKSPACE/REPOSITORY` as the username and the token as the password.

```sh
docker login docker.cloudsmith.io
```

Select **Pull** to download the displayed reference. You can pull several
images at once. Each row shows an estimated percentage when Docker reports
layer progress. A storage icon marks a local reference and a cloud icon marks
a remote one. Click the tag or digest in **Pull reference** to copy the full
reference for the CLI.

```sh
docker pull docker.cloudsmith.io/acme/containers/web:latest
```

To select a particular tag, enter it in **Exact tag**. For a specific build,
enable **Only pull by digest** in **Config**. Untagged builds and older builds that shared a tag
use their digest when no current tag is available.

**Remove** removes the displayed reference from local Docker. It leaves the
Cloudsmith package intact. **Pull** stays available to refresh a local tag.

## Update or remove the extension

Use an in-place update to preserve your settings. Uninstalling the extension
clears its local storage. Replace `VERSION` with the Docker Hub tag you want to install.

```sh
docker extension update cloudsmith/docker-desktop-extension:VERSION
```

To uninstall the extension, run this command.

```sh
docker extension rm cloudsmith/docker-desktop-extension
```

## Contribute

See the [contribution guide](CONTRIBUTING.md) to build, test, and submit a
change. Maintainers can follow the [release guide](RELEASING.md).
Report vulnerabilities privately as described in the [security policy](SECURITY.md).

## License

[Apache License 2.0](LICENSE).
