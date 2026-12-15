import assert from "node:assert/strict";
import test from "node:test";
import { imageReference, listImages } from "../src/packages.ts";
import { nextSettings, parseSettings, savedKeyFor } from "../src/settings.ts";

const original = {
  creds: { organization: "acme", repo: "containers", api_key: "example" },
  groupImages: true,
  pullByVersion: true,
  images: [{ name: "old cached image" }],
};

test("an original login authenticates on upgrade and survives a sync and reload", async (t) => {
  const saved = parseSettings(JSON.stringify(original));
  assert.equal(saved.workspace, "acme");
  assert.equal(saved.repository, "containers");
  assert.equal(saved.groupImages, true);
  assert.equal(saved.pullByVersion, true);
  assert.equal("images" in saved, false);
  const fetch = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url.pathname, "/v1/packages/acme/containers/");
    assert.equal(options.headers["X-Api-Key"], "example");
    return Response.json([]);
  });
  const reloaded = parseSettings(JSON.stringify(nextSettings(saved, saved, "")));
  for (const settings of [saved, reloaded]) {
    const key = savedKeyFor(settings, settings.creds);
    await listImages(settings, key, new AbortController().signal, () => {});
  }
  assert.equal(fetch.mock.callCount(), 2);
});

test("syncing another repository neither uses nor drops the original key", () => {
  const saved = parseSettings(JSON.stringify(original));
  for (const repo of [
    { ...saved, workspace: "other" },
    { ...saved, repository: "public" },
  ]) {
    const next = parseSettings(JSON.stringify(nextSettings(saved, repo, "")));
    assert.equal(savedKeyFor(next, next.creds), "");
    assert.equal(savedKeyFor(saved, next.creds), "example");
  }
});

test("a replacement key is scoped to its new repository and can be forgotten", () => {
  const saved = parseSettings(JSON.stringify(original));
  const next = nextSettings(saved, { workspace: "new", repository: "private" }, "replacement");
  assert.equal(savedKeyFor(next, next.creds), "replacement");
  assert.equal(savedKeyFor(saved, next.creds), "");
  const forgotten = parseSettings(JSON.stringify({ ...next, creds: undefined }));
  assert.equal(savedKeyFor(next, forgotten.creds), "");
  assert.equal(forgotten.workspace, "new");
});

test("repository-only and incomplete saved settings need no credentials", () => {
  const repo = { workspace: "acme", repository: "containers" };
  const saved = parseSettings(JSON.stringify(repo));
  assert.equal(saved.workspace, repo.workspace);
  assert.equal(saved.repository, repo.repository);
  for (const raw of [
    null,
    JSON.stringify(repo),
    '{"creds":{"api_key":"unscoped"}}',
    '{"creds":{"repo":"containers","api_key":123}}',
  ]) {
    assert.equal(parseSettings(raw).creds, undefined);
  }
});

test("original grouped cache retains each version and never borrows a sibling digest", () => {
  const pkg = {
    namespace: "acme",
    repository: "containers",
    name: "web",
    display_name: "Web Service",
    version: "a".repeat(64),
    pullTags: [
      { tag: "3.20", tags: { version: ["3.20"] }, type: "image", architectures: ["amd64"] },
      { tag: "3.19", tags: { version: ["3.19"] }, type: "image", architectures: ["arm64"] },
      { tag: `sha256:${"b".repeat(64)}`, tags: {} },
    ],
  };
  const saved = parseSettings(
    JSON.stringify({
      ...original,
      images: [pkg, { ...pkg, repository: "other" }],
    }),
  );
  assert.equal(saved.cache.length, 3);
  const [first, second, third] = saved.cache;
  assert.equal(first.displayName, "Web Service");
  assert.equal(first.digest, `sha256:${pkg.version}`);
  assert.equal(second.digest, "");
  assert.equal(second.type, "image");
  assert.deepEqual(second.architectures, ["arm64"]);
  assert.deepEqual(second.tags, ["3.19"]);
  assert.equal(imageReference("repo", second, "", false).reference, "repo/web:3.19");
  assert.equal(imageReference("repo", second, "", true), undefined);
  assert.equal(third.digest, pkg.pullTags[2].tag);
  assert.deepEqual(parseSettings(JSON.stringify(saved)), saved);
  assert.equal(
    nextSettings(saved, { workspace: "acme", repository: "other" }, "").cache,
    undefined,
  );
});

test("invalid cache entries do not discard saved credentials or preferences", () => {
  for (const cache of [null, {}, [null], [{ name: "web", digest: "bad" }]]) {
    const saved = parseSettings(JSON.stringify({ ...original, cache }));
    assert.equal(saved.cache, undefined);
    assert.deepEqual(saved.creds, original.creds);
    assert.equal(saved.groupImages, true);
  }
});
