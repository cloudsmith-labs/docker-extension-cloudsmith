export const registry = "docker.cloudsmith.io";

export class SyncError extends Error {}

export interface Repository {
  workspace: string;
  repository: string;
}

interface Package {
  name: string;
  display_name?: string;
  version: string;
  type_display: string;
  architectures?: { name: string }[];
  tags?: Record<string, string[]> | null;
}

export interface Image {
  name: string;
  displayName?: string;
  digest: string;
  type: string;
  architectures: string[];
  labels: string[];
  tags: string[];
}

export async function listImages(
  { workspace, repository }: Repository,
  apiKey: string,
  signal: AbortSignal,
  onPage: (page: number) => void,
) {
  const slug = /^[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*$/;
  if (!slug.test(workspace) || !slug.test(repository)) {
    throw new SyncError(
      "Enter the workspace and repository slugs in lowercase, without the registry URL.",
    );
  }

  const images = new Map<string, Image>();
  const seen = new Set<string>();
  const url = new URL(`https://api.cloudsmith.io/v1/packages/${workspace}/${repository}/`);
  url.search = "query=format%3Adocker&sort=-date&page_size=500";
  for (let page = 1; ; page++) {
    onPage(page);
    url.searchParams.set("page", String(page));
    const response = await fetch(url, {
      headers: apiKey ? { "X-Api-Key": apiKey } : {},
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
    });
    if ([401, 403, 404].includes(response.status)) {
      throw new SyncError("Check the workspace, repository, and API key permissions.");
    }
    if (response.status === 429)
      throw new SyncError("Cloudsmith rate limit reached. Try again later.");
    if (!response.ok)
      throw new SyncError(`Cloudsmith returned HTTP ${response.status}. Try again later.`);

    const current = response.headers.get("X-Pagination-Page");
    const total = response.headers.get("X-Pagination-PageTotal");
    if ((current && current !== String(page)) || (total !== null && !/^\d+$/.test(total))) {
      throw new SyncError("Cloudsmith returned invalid pagination.");
    }

    const packages: Package[] = await response.json();
    if (!Array.isArray(packages)) throw new SyncError("Invalid package list.");
    const before = images.size;
    for (const pkg of packages) {
      if (!pkg.name || !/^[a-f0-9]{64}$/.test(pkg.version)) {
        throw new SyncError("Cloudsmith returned an invalid Docker image.");
      }
      const digest = `sha256:${pkg.version}`;
      const key = `${pkg.name}@${digest}`;
      if (images.has(key)) continue;

      // A mutable tag belongs to the newest build, even across page boundaries.
      const tags = (pkg.tags?.version ?? []).filter((tag) => {
        const ref = `${pkg.name}:${tag}`;
        if (seen.has(ref)) return false;
        seen.add(ref);
        return true;
      });
      images.set(key, {
        name: pkg.name,
        displayName: pkg.display_name,
        digest,
        type: pkg.type_display,
        architectures: (pkg.architectures ?? []).map((arch) => arch.name),
        labels: Object.values(pkg.tags ?? {}).flat(),
        tags,
      });
    }
    const more =
      total === null ? response.headers.get("Link")?.includes('rel="next"') : page < Number(total);
    if (!more) return [...images.values()];
    if (images.size === before)
      throw new SyncError("Cloudsmith returned an empty or repeated page.");
  }
}

export function filterImages(
  images: Image[],
  name: string,
  tag: string,
  group: boolean,
  path = "",
) {
  const query = name.replace(/\s*\/\s*/g, "/");
  const matches = images.filter(
    (image) =>
      (!query ||
        image.digest.includes(query) ||
        `${path}/${image.name}`.includes(query) ||
        (image.displayName && `${path}/${image.displayName}`.includes(query))) &&
      (!tag || image.labels.includes(tag)),
  );
  return group ? [...Map.groupBy(matches, (image) => image.name).values()].flat() : matches;
}

// Paginate after collapsing groups so hidden versions never consume the page limit.
export function visibleVersions(rows: Image[], expanded: Set<string>) {
  const visible: Image[] = [];
  const toggles = new Map<Image, number>();
  for (let start = 0; start < rows.length; ) {
    const name = rows[start].name;
    let end = start + 1;
    while (end < rows.length && rows[end].name === name) end++;
    const stop = expanded.has(name) ? end : Math.min(start + 3, end);
    for (let i = start; i < stop; i++) visible.push(rows[i]);
    if (end - start > 3) toggles.set(rows[stop - 1], end - stop);
    start = end;
  }
  return { visible, toggles };
}

export function imageReference(path: string, image: Image, tag: string, digestOnly: boolean) {
  const version = tag ? image.tags.find((value) => value === tag) : image.tags[0];
  const base = `${path}/${image.name}`;
  if (!digestOnly && version) return { reference: `${base}:${version}`, suffix: version };
  // Some versions in the original grouped cache only have a tag.
  if (!image.digest) return;
  return { reference: `${base}@${image.digest}`, suffix: image.digest };
}
