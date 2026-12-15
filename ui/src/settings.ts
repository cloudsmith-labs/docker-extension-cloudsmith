import type { Image, Repository } from "./packages";

// Keep the original credentials scoped to the repository they were saved for.
export interface Settings extends Repository {
  creds?: { organization: string; repo: string; api_key: string };
  groupImages: boolean;
  pullByVersion: boolean;
  cache?: Image[];
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function strings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function validImage(image: Image) {
  return (
    typeof image?.name === "string" &&
    !!image.name &&
    typeof image.digest === "string" &&
    typeof image.type === "string" &&
    (image.displayName == null || typeof image.displayName === "string") &&
    strings(image.labels) &&
    strings(image.tags) &&
    strings(image.architectures) &&
    (/^sha256:[a-f0-9]{64}$/.test(image.digest) || (!image.digest && !!image.tags.length))
  );
}

// The original extension stored one package per name when grouping was on.
// Only its first version owns the package digest. Other versions may only have a tag.
function originalImages(items: unknown, workspace: string, repository: string) {
  if (!Array.isArray(items) || !workspace || !repository) return;
  const images: Image[] = [];
  const seen = new Set<string>();
  for (const pkg of items) {
    if (pkg?.namespace !== workspace || pkg.repository !== repository) continue;
    const versions = Array.isArray(pkg.pullTags) && pkg.pullTags.length ? pkg.pullTags : [pkg];
    for (const [index, version] of versions.entries()) {
      if (!version) continue;
      const tag = text(version.tag);
      const digest = tag.startsWith("sha256:") ? tag : index === 0 ? `sha256:${pkg.version}` : "";
      const tags = version.tags?.version ?? (tag && !tag.startsWith("sha256:") ? [tag] : []);
      if (!strings(tags)) continue;
      const image = {
        name: pkg.name,
        displayName: text(pkg.display_name),
        digest,
        type: text(version.type ?? pkg.type_display),
        architectures: version.architectures ?? [],
        labels: Object.values(version.tags ?? {}).flat() as string[],
        tags: tags.filter((value) => !seen.has(`${pkg.name}:${value}`)),
      };
      if (validImage(image)) {
        images.push(image);
        for (const value of image.tags) seen.add(`${pkg.name}:${value}`);
      }
    }
  }
  return images.length ? images : undefined;
}

export function parseSettings(raw: string | null): Settings {
  const saved = JSON.parse(raw ?? "{}");
  const organization = text(saved?.creds?.organization);
  const repo = text(saved?.creds?.repo);
  const api_key = text(saved?.creds?.api_key);
  const workspace = text(saved?.workspace) || organization;
  const repository = text(saved?.repository) || repo;
  return {
    workspace,
    repository,
    cache:
      Array.isArray(saved?.cache) && saved.cache.every(validImage)
        ? saved.cache
        : originalImages(saved?.images, workspace, repository),
    creds: organization && repo && api_key ? { organization, repo, api_key } : undefined,
    groupImages: (saved?.groupImages ?? saved?.group) === true,
    pullByVersion: (saved?.pullByVersion ?? saved?.digestOnly) === true,
  };
}

export function savedKeyFor({ workspace, repository }: Repository, creds?: Settings["creds"]) {
  return creds?.organization === workspace && creds.repo === repository ? creds.api_key : "";
}

export function nextSettings(
  saved: Settings,
  { workspace, repository }: Repository,
  rememberKey: string,
): Settings {
  return {
    ...saved,
    workspace,
    repository,
    cache: undefined,
    creds: rememberKey
      ? { organization: workspace, repo: repository, api_key: rememberKey }
      : saved.creds,
  };
}
