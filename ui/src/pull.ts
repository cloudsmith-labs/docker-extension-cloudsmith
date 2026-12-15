import type { v1 } from "@docker/extension-api-client-types";

// Docker reports stages for each layer, not a byte total for the whole image.
const stages = new Map([
  ["Pulling fs layer", 1],
  ["Waiting", 1],
  ["Downloading", 2],
  ["Verifying Checksum", 3],
  ["Download complete", 4],
  ["Extracting", 4],
  ["Already exists", 5],
  ["Pull complete", 5],
]);

export function pullImage(
  docker: v1.Docker,
  reference: string,
  onProgress: (percent: number) => void,
) {
  const layers = new Map<string, number>();
  let total = 0;
  return new Promise<void>((resolve, reject) => {
    docker.cli.exec("pull", [reference], {
      stream: {
        splitOutputLines: true,
        onOutput({ stdout, stderr }) {
          const match = (stdout ?? stderr ?? "").trim().match(/^([a-f0-9]{12}): (.+)$/i);
          if (!match) return;
          const [, id, status] = match;
          const stage = stages.get(status);
          const previous = layers.get(id) ?? 0;
          if (!stage || stage <= previous) return;
          total += stage - previous;
          layers.set(id, stage);
          // The manifest still has to finish after the final layer.
          onProgress(Math.min(99, Math.round((total * 20) / layers.size)));
        },
        onError: reject,
        onClose(code) {
          if (code === 0) resolve();
          else reject(new Error(`Pull exited with code ${code}`));
        },
      },
    });
  });
}
