import assert from "node:assert/strict";
import test from "node:test";
import { pullImage } from "../src/pull.ts";

function dockerStream() {
  const streams = new Map();
  const cli = {
    exec(command, [ref], { stream }) {
      assert.equal(command, "pull");
      assert.equal(stream.splitOutputLines, true);
      streams.set(ref, stream);
    },
  };
  return { cli, streams };
}

test("concurrent pulls track independent layer progress and exit codes", async () => {
  const docker = dockerStream();
  const progress = [];
  const first = pullImage(docker, "web:latest", (value) => progress.push(value));
  const other = [];
  const second = pullImage(docker, "worker:2", (value) => other.push(value));
  const web = docker.streams.get("web:latest");
  const worker = docker.streams.get("worker:2");
  web.onOutput({ stdout: "latest: Pulling from web" });
  web.onOutput({ stdout: "123456789abc: Pulling fs layer" });
  worker.onOutput({ stderr: "123456789abc: Already exists" });
  web.onOutput({ stdout: "3456789abcde: Already exists" });
  web.onOutput({ stdout: "123456789abc: Download complete" });
  web.onOutput({ stdout: "123456789abc: Download complete" });
  web.onOutput({ stdout: "123456789abc: Pull complete" });
  assert.deepEqual(progress, [20, 60, 90, 99]);
  assert.deepEqual(other, [99]);
  web.onClose(0);
  await first;
  worker.onClose(1);
  await assert.rejects(second, /code 1/);
});

test("a Docker stream error cannot turn into a successful pull on close", async () => {
  const docker = dockerStream();
  const result = pullImage(docker, "app", () => assert.fail());
  const stream = docker.streams.get("app");
  stream.onError(new Error("Disconnected"));
  stream.onClose(0);
  await assert.rejects(result, /Disconnected/);
});
