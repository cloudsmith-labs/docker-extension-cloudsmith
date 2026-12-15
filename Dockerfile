# mise run build produces the exact files used by local builds and releases.
FROM scratch
ARG VERSION=dev
LABEL org.opencontainers.image.title="Cloudsmith" \
    org.opencontainers.image.description="Browse and pull Docker images from public and private Cloudsmith repositories." \
    org.opencontainers.image.vendor="Cloudsmith Labs" \
    org.opencontainers.image.source="https://github.com/cloudsmith-labs/docker-extension-cloudsmith" \
    org.opencontainers.image.licenses="Apache-2.0" \
    org.opencontainers.image.version="${VERSION}" \
    com.docker.desktop.extension.api.version=">= 0.4.2" \
    com.docker.extension.screenshots='[{"url":"https://raw.githubusercontent.com/cloudsmith-labs/docker-extension-cloudsmith/main/screenshots/images.png","alt":"Cloudsmith images in Docker Desktop"},{"url":"https://raw.githubusercontent.com/cloudsmith-labs/docker-extension-cloudsmith/main/screenshots/images2.png","alt":"Image tags and architectures"}]' \
    com.docker.desktop.extension.icon="https://raw.githubusercontent.com/cloudsmith-labs/docker-extension-cloudsmith/main/ui/public/cloudsmith.svg" \
    com.docker.extension.publisher-url="https://github.com/cloudsmith-labs/docker-extension-cloudsmith" \
    com.docker.extension.additional-urls='[{"title":"Cloudsmith","url":"https://cloudsmith.io/"},{"title":"Report an issue","url":"https://github.com/cloudsmith-labs/docker-extension-cloudsmith/issues"},{"title":"Privacy policy","url":"https://cloudsmith.com/privacy-policy"}]' \
    com.docker.extension.categories="image-registry" \
    com.docker.extension.changelog="https://github.com/cloudsmith-labs/docker-extension-cloudsmith/releases" \
    com.docker.extension.detailed-description="<p>Browse Docker images in a Cloudsmith repository. Filter by name or tag, copy an image reference, or pull an image by tag or digest.</p><p>This experimental Cloudsmith Labs extension has limited support.</p>"

COPY metadata.json ui/build/cloudsmith.svg LICENSE /
COPY ui/build/ /ui/
