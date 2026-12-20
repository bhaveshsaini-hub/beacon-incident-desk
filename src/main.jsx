import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { stages, services, priorities } from "../shared";
import "./style.css";

async function request(path = "", method = "GET", data) {
  const response = await fetch("/api/incidents" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error);
  return body;
}
const time = (date) =>
  new Date(date).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
function Menu({ name, options, ...props }) {
  return (
    <select name={name} aria-label={name} {...props}>
      {options.map((option) => (
        <option key={option}>{option}</option>
      ))}
    </select>
  );
}

function Editor({ item, close, saved }) {
  const dialog = useRef();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const next = item && stages[stages.indexOf(item.status) + 1];
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  async function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    try {
      saved(
        item
          ? await request("/" + item._id, "PATCH", { ...values, status: next })
          : await request("", "POST", values),
      );
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="heading"
      onCancel={(e) => (busy ? e.preventDefault() : close())}
    >
      <button
        className="close"
        aria-label="Close"
        disabled={busy}
        onClick={close}
      >
        ×
      </button>
      <small>
        {item ? item.service + " / " + item.priority : "INCIDENT DESK"}
      </small>
      <h2 id="heading">{item?.title || "New incident"}</h2>
      {item?.history.map((h) => (
        <section key={h.status}>
          <b>{h.status}</b> · {time(h.at)}
          <div>{h.note}</div>
        </section>
      ))}
      {(!item || next) && (
        <form onSubmit={submit}>
          {item ? (
            <label>
              What changed?
              <textarea name="note" required maxLength={300} />
            </label>
          ) : (
            <>
              <label>
                Incident title
                <input
                  name="title"
                  required
                  minLength={4}
                  maxLength={100}
                  placeholder="Describe the issue"
                />
              </label>
              <label>
                Service
                <Menu name="service" options={services} />
              </label>
              <label>
                Severity
                <Menu
                  name="priority"
                  options={priorities}
                  defaultValue="Major"
                />
              </label>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy}>
            {busy ? "Saving…" : item ? "Move to " + next : "Create incident"}
          </button>
        </form>
      )}
    </dialog>
  );
}

function App() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [stage, setStage] = useState("All");
  const [query, setQuery] = useState("");
  const [service, setService] = useState("All services");
  const [editor, setEditor] = useState(false);
  async function refresh() {
    setLoading(true);
    try {
      setRows(await request());
      setError("");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    refresh();
  }, []);
  function saved(row) {
    setRows((previous) => [row, ...previous.filter((r) => r._id !== row._id)]);
    setEditor(false);
    setStage("All");
    setQuery("");
    setService("All services");
  }
  const matches = rows.filter(
    (r) =>
      (service === "All services" || service === r.service) &&
      r.title.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const filtered = (s) => matches.filter((r) => s === "All" || r.status === s);
  return (
    <>
      <header>
        <nav>
          <strong>
            <i>ϟ</i> Beacon
          </strong>
          <span>Operations</span>
          <button onClick={refresh} disabled={loading}>
            ↻ Refresh
          </button>
        </nav>
      </header>
      <main>
        <div className="bar">
          <h1>Incident desk</h1>
          <button
            className="primary"
            disabled={loading || !!error}
            onClick={() => setEditor(null)}
          >
            ＋ New incident
          </button>
        </div>
        <div className="tabs">
          {["All", ...stages].map((s) => (
            <button
              key={s}
              aria-pressed={stage === s}
              onClick={() => setStage(s)}
            >
              {s} <b>{filtered(s).length}</b>
            </button>
          ))}
        </div>
        <article>
          <div className="tools">
            <input
              aria-label="Search incidents"
              placeholder="Search incidents…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <Menu
              name="Service filter"
              options={["All services", ...services]}
              value={service}
              onChange={(e) => setService(e.target.value)}
            />
          </div>
          <div className="row labels">
            <span>Incident</span>
            <span>Severity</span>
            <span>Status</span>
            <span>Last update</span>
          </div>
          {loading ? (
            <p>Loading incidents…</p>
          ) : error ? (
            <p role="alert">{error} · Use Refresh to retry.</p>
          ) : filtered(stage).length ? (
            filtered(stage).map((r) => (
              <button className="row" key={r._id} onClick={() => setEditor(r)}>
                <div>
                  {r.title}
                  <small>{r.service}</small>
                </div>
                <span className={r.priority}>▴ {r.priority}</span>
                <span className={r.status}>● {r.status}</span>
                <time>{time(r.updatedAt)}</time>
                <span>›</span>
              </button>
            ))
          ) : (
            <p>
              {rows.length
                ? "No matches. Adjust your filters."
                : "No incidents yet. Create one to get started."}
            </p>
          )}
        </article>
      </main>
      {editor !== false && (
        <Editor item={editor} close={() => setEditor(false)} saved={saved} />
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
