import { MongoClient } from "mongodb";
import { createApp } from "./app.js";
import { stages } from "../shared.js";

let temporary;
let uri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/beacon";
if (process.argv.includes("--demo")) {
  const { MongoMemoryServer } = await import("mongodb-memory-server-core");
  temporary = await MongoMemoryServer.create({
    binary: { version: "7.0.24" },
    instance: { launchTimeout: 120000 },
  });
  uri = temporary.getUri("demo");
}
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
await client.connect();
const collection = client.db().collection("incidents");
await collection.createIndex({ updatedAt: -1 });
if (temporary) {
  const samples = [
    ["Elevated latency on payment requests", "API", "Critical", 0],
    ["Delayed invoice deliveries", "Workers", "Major", 1],
    ["Sign-in timeout on mobile", "Auth", "Major", 0],
    ["Stale dashboard metrics", "Web", "Minor", 2],
    ["Read replica lag in EU West", "Database", "Minor", 1],
  ];
  await collection.insertMany(
    samples.map(([title, service, priority, index], i) => {
      const updatedAt = new Date(Date.now() - (4 + i * 17) * 60000);
      const history = stages.slice(0, index + 1).map((status, j) => ({
        status,
        at: new Date(+updatedAt - (index - j) * 600000),
        note:
          j === 0
            ? ""
            : j === 2
              ? "Metrics are current again."
              : [
                  "",
                  "Scaled the worker pool.",
                  "",
                  "Cleared the dashboard cache.",
                  "Rebalanced read traffic.",
                ][i],
      }));
      return {
        title,
        service,
        priority,
        status: stages[index],
        updatedAt,
        history,
      };
    }),
  );
}
const port = Number(process.env.PORT || 3000);
const server = createApp(collection).listen(port, "127.0.0.1", () =>
  console.log("Beacon http://127.0.0.1:" + port),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => {
    server.close(async () => {
      await client.close();
      await temporary?.stop();
    });
  });
