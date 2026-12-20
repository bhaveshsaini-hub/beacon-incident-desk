import express from "express";
import { ObjectId } from "mongodb";
import { stages, priorities, services } from "../shared.js";

const invalid = (res, error) => res.status(400).json({ error });

export function createApp(collection) {
  const app = express();
  app.use(express.json({ limit: "8kb" }));

  app.get("/api/incidents", async (_, res) => {
    res.json(await collection.find().sort({ updatedAt: -1 }).toArray());
  });

  app.post("/api/incidents", async (req, res) => {
    const { title, service, priority } = req.body ?? {};
    if (
      typeof title !== "string" ||
      title.trim().length < 4 ||
      title.trim().length > 100
    )
      return invalid(res, "Enter a title of 4 to 100 characters.");
    if (!services.includes(service) || !priorities.includes(priority))
      return invalid(res, "Choose a valid service and severity.");
    const updatedAt = new Date();
    const incident = {
      title: title.trim(),
      service,
      priority,
      status: stages[0],
      updatedAt,
      history: [{ status: stages[0], at: updatedAt }],
    };
    const { insertedId } = await collection.insertOne(incident);
    res.status(201).json({ ...incident, _id: insertedId });
  });

  app.patch("/api/incidents/:id", async (req, res) => {
    const { id } = req.params;
    const { status, note } = req.body ?? {};
    const index = stages.indexOf(status);
    if (!ObjectId.isValid(id) || index < 1)
      return invalid(res, "Invalid incident or stage.");
    if (typeof note !== "string" || !note.trim() || note.trim().length > 300)
      return invalid(res, "Describe the action in 1 to 300 characters.");
    const _id = new ObjectId(id);
    const at = new Date();
    // Compare the previous stage in the write so simultaneous updates cannot both win.
    const result = await collection.findOneAndUpdate(
      { _id, status: stages[index - 1] },
      {
        $set: { status, updatedAt: at },
        $push: { history: { status, at, note: note.trim() } },
      },
      { returnDocument: "after" },
    );
    if (result) return res.json(result);
    if (await collection.findOne({ _id }))
      return res
        .status(409)
        .json({ error: "Stage changed or skipped. Refresh the board." });
    res.status(404).json({ error: "Incident not found." });
  });

  app.use("/api", (_, res) =>
    res.status(404).json({ error: "Unknown route." }),
  );
  app.use(express.static("dist"));
  app.use((err, req, res, next) => {
    if (err.status === 413)
      return res.status(413).json({ error: "Request too large." });
    if (err.status === 400) return invalid(res, "Invalid JSON.");
    console.error(err.name);
    res.status(500).json({ error: "Service unavailable. Try again." });
  });
  return app;
}
