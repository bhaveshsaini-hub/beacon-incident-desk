import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { MongoClient, ObjectId } from "mongodb";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { createApp } from "../server/app.js";

test("incident lifecycle against an isolated MongoDB server", async (t) => {
  const db = await MongoMemoryServer.create({
    binary: { version: "7.0.24" },
    instance: { launchTimeout: 120000 },
  });
  const client = new MongoClient(db.getUri());
  const collection = client.db("test").collection("incidents");
  const server = createApp(collection).listen(0, "127.0.0.1");
  t.after(async () => {
    server.close();
    await client.close();
    await db.stop();
  });
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port + "/api/incidents";
  const sendJson = (json, path = "") =>
    fetch(base + path, {
      method: path ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: json,
    });
  const send = (body, path) => sendJson(JSON.stringify(body), path);
  const sample = {
    title: "  Slow requests  ",
    service: "API",
    priority: "Major",
  };
  await t.test("invalid input never creates an incident", async () => {
    assert.equal((await sendJson("{oops")).status, 400);
    assert.equal(
      (await send({ ...sample, title: "a".repeat(9000) })).status,
      413,
    );
    for (const change of [
      { title: "   " },
      { title: "  abc  " },
      { title: "a".repeat(101) },
      { title: 123 },
      { service: "Unknown" },
      { priority: null },
    ])
      assert.equal((await send({ ...sample, ...change })).status, 400);
    assert.equal(await collection.countDocuments(), 0);
  });
  const response = await send({
    ...sample,
    status: "Resolved",
    history: [{ status: "Resolved", note: "Untrusted note" }],
  });
  assert.equal(response.status, 201);
  const incident = await response.json();
  assert.equal(incident.title, "Slow requests");
  assert.equal(incident.status, "Investigating");
  assert.deepEqual(incident.history, [
    { status: "Investigating", at: incident.updatedAt },
  ]);
  const path = "/" + incident._id;
  const monitor = { status: "Monitoring", note: "Raised capacity" };
  const resolve = { status: "Resolved", note: "Latency normal" };
  assert.equal((await send(monitor, "/bad")).status, 400);
  assert.equal((await send(monitor, "/" + new ObjectId())).status, 404);
  assert.equal((await send(resolve, path)).status, 409);
  assert.equal((await send({ ...monitor, note: " " }, path)).status, 400);
  const attempts = [monitor, { ...monitor, note: "Restarted workers" }];
  const race = await Promise.all(attempts.map((body) => send(body, path)));
  assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
  const winner = attempts[race.findIndex((r) => r.status === 200)];
  const afterRace = await collection.findOne({
    _id: new ObjectId(incident._id),
  });
  assert.equal(afterRace.history.length, 2);
  assert.equal(afterRace.history[1].note, winner.note);
  assert.equal((await send(resolve, path)).status, 200);
  const [saved] = await (await fetch(base)).json();
  assert.equal(saved.status, "Resolved");
  assert.deepEqual(
    saved.history.map((h) => h.note),
    [undefined, winner.note, resolve.note],
  );
  assert.equal((await collection.findOne()).history.length, 3);
});
