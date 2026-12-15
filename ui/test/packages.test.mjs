import assert from "node:assert/strict";
import test from "node:test";
import {
  filterImages,
  imageReference,
  listImages,
  registry,
  visibleVersions,
} from "../src/packages.ts";

const repo = { workspace: "demo", repository: "containers" };
const path = `${registry}/demo/containers`;
const app = {
  name: "team/app",
  version: "a".repeat(64),
  type_display: "image",
  architectures: [{ name: "amd64" }, { name: "arm64" }],
  tags: { version: ["latest", "1.0", "sha256-test"], info: ["release"] },
};

function sync(key = "", onPage = () => {}) {
  return listImages(repo, key, new AbortController().signal, onPage);
}

test("all pages stay on Cloudsmith and only the header contains the API key", async (t) => {
  const pages = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(
      url.origin + url.pathname,
      "https://api.cloudsmith.io/v1/packages/demo/containers/",
    );
    assert.equal(url.searchParams.get("query"), "format:docker");
    assert.equal(url.searchParams.get("sort"), "-date");
    assert.equal(url.href.includes("private-key"), false);
    assert.deepEqual(options.headers, { "X-Api-Key": "private-key" });
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    assert.equal(options.cache, "no-store");
    const page = Number(url.searchParams.get("page"));
    const images = Array.from({ length: 500 }, (_, i) => ({
      ...app,
      version: ((page - 1) * 500 + i).toString(16).padStart(64, "0"),
    }));
    return Response.json(images, {
      headers: { "X-Pagination-Page": page, "X-Pagination-PageTotal": 3 },
    });
  });
  const result = await sync("private-key", (page) => pages.push(page));
  assert.deepEqual(pages, [1, 2, 3]);
  assert.equal(result.length, 1500);
  assert.deepEqual(result[0].architectures, ["amd64", "arm64"]);
  assert.deepEqual(result[500].tags, []);
});

test("public sync handles empty repositories without authentication", async (t) => {
  t.mock.method(globalThis, "fetch", async (_, options) => {
    assert.deepEqual(options.headers, {});
    return Response.json([]);
  });
  assert.deepEqual(await sync(), []);
});

test("Link advances page numbers without following URLs, duplicates or stale tags", async (t) => {
  const older = { ...app, version: "b".repeat(64) };
  const worker = { ...app, name: "worker" };
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.equal(url.hostname, "api.cloudsmith.io");
    if (url.searchParams.get("page") === "1") {
      return Response.json([app, worker], {
        headers: { Link: '<https://example.com/>; rel="next"' },
      });
    }
    return Response.json([worker, older]);
  });
  const images = await sync();
  assert.equal(images.length, 3);
  const [first, second, third] = images;
  assert.deepEqual(filterImages(images, "", "", true), [first, third, second]);
  assert.deepEqual(filterImages(images, "team", "1.0", false), [first, third]);
  assert.deepEqual(filterImages(images, "", "lat", false), []);
  assert.deepEqual(filterImages(images, "bbb", "release", false), [third]);
  assert.equal(imageReference(path, first, "", false).reference, `${path}/team/app:latest`);
  assert.equal(imageReference(path, first, "1.0", false).reference, `${path}/team/app:1.0`);
  assert.equal(
    imageReference(path, second, "sha256-test", false).reference,
    `${path}/worker:sha256-test`,
  );
  assert.equal(
    imageReference(path, third, "latest", false).reference,
    `${path}/team/app@sha256:${older.version}`,
  );
});

test("digest mode, non-version labels, and untagged builds use immutable references", async (t) => {
  for (const tags of [null, {}, { version: [] }, app.tags]) {
    t.mock.method(globalThis, "fetch", async () => Response.json([{ ...app, tags }]));
    const [image] = await sync();
    const expected = `${path}/team/app@sha256:${app.version}`;
    assert.equal(imageReference(path, image, "", true).reference, expected);
    assert.equal(
      imageReference(path, image, tags === app.tags ? "release" : "", false).reference,
      expected,
    );
  }
});

test("invalid slugs fail before making any request", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", () => assert.fail());
  for (const workspace of ["", "..", "/test", "example.com?", "a#b", "%2f", "two words"]) {
    await assert.rejects(
      listImages({ ...repo, workspace }, "", new AbortController().signal, () => {}),
      /slugs/,
    );
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test("a failed page rejects the whole sync without exposing the response body", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) =>
    url.searchParams.get("page") === "1"
      ? Response.json([app], { headers: { "X-Pagination-PageTotal": 2 } })
      : new Response("sensitive details", { status: 403 }),
  );
  await assert.rejects(sync(), {
    message: "Check the workspace, repository, and API key permissions.",
  });
});

test("invalid pagination, repeated pages, and malformed packages stop the sync", async (t) => {
  for (const [body, headers] of [
    [[app], { "X-Pagination-Page": "2" }],
    [[app], { "X-Pagination-PageTotal": "bad" }],
    [[], { "X-Pagination-PageTotal": "2" }],
    [[app], { "X-Pagination-PageTotal": "3" }],
    [null, {}],
    [[{ ...app, version: "invalid" }], {}],
  ]) {
    t.mock.method(globalThis, "fetch", async () => Response.json(body, { headers }));
    await assert.rejects(sync(), /invalid|repeated/i);
  }
});

test("cancelling a sync aborts the active request", async (t) => {
  const controller = new AbortController();
  const fetch = t.mock.method(globalThis, "fetch", async (_, { signal }) => {
    controller.abort();
    signal.throwIfAborted();
  });
  await assert.rejects(
    listImages(repo, "", controller.signal, () => {}),
    { name: "AbortError" },
  );
  assert.equal(fetch.mock.callCount(), 1);
});

test("search includes original organization, repository and display name", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json([{ ...app, display_name: "Web UI" }]),
  );
  const images = await sync();
  for (const query of [
    "demo",
    "containers",
    "demo / containers / Web UI",
    "Web UI",
    "team/app",
    path,
  ]) {
    assert.deepEqual(filterImages(images, query, "1.0", false, path), images);
  }
  assert.deepEqual(filterImages(images, "test/containers", "", false, path), []);
});

test("only the chosen group expands and filters include hidden versions", async (t) => {
  const packages = ["web", "worker"].flatMap((name) =>
    Array.from({ length: 5 }, (_, i) => ({
      ...app,
      name,
      version: String(i).repeat(64),
      tags: { version: [String(i)] },
    })),
  );
  t.mock.method(globalThis, "fetch", async () => Response.json(packages));
  const images = await sync();
  const collapsed = visibleVersions(images, new Set());
  assert.equal(collapsed.visible.length, 6);
  assert.equal(collapsed.toggles.get(images[2]), 2);
  const expanded = visibleVersions(images, new Set(["web"]));
  assert.equal(expanded.visible.length, 8);
  assert.equal(expanded.toggles.get(images[4]), 0);
  assert.equal(expanded.toggles.get(images[7]), 2);
  assert.deepEqual(filterImages(images, "", "4", true), [images[4], images[9]]);
});
