import { createDockerDesktopClient } from "@docker/extension-api-client";

export const client = "ddClient" in window ? createDockerDesktopClient() : undefined;

export function openExternal(url: string) {
  if (client) client.host.openExternal(url);
  else window.open(url, "_blank", "noopener,noreferrer");
}

export async function copyToClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    client?.desktopUI.toast.success("Copied to clipboard");
  } catch {
    const message = "Couldn't copy to the clipboard.";
    if (client) client.desktopUI.toast.error(message);
    else window.alert(message);
  }
}

interface LocalImage {
  RepoTags?: string[];
  RepoDigests?: string[];
}

export async function localReferences() {
  if (!client) return new Set<string>();
  const images = (await client.docker.listImages({ digests: true })) as LocalImage[];
  return new Set(
    images.flatMap((image) => [...(image.RepoTags ?? []), ...(image.RepoDigests ?? [])]),
  );
}
