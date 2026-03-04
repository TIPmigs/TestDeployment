require("dotenv").config();
const express = require("express");
const sqlite3 = require("sqlite3").verbose();
const path = require("path");
const fs = require("fs");
const { exec } = require("child_process");
const bodyParser = require("body-parser");

const app = express();
const PORT = process.env.PORT || 3000;
const DB_PATH = path.join(__dirname, "database.sqlite");

// Middleware
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, "public")));

// --------------------
// Initialize SQLite
// --------------------
const dbExists = fs.existsSync(DB_PATH);
const db = new sqlite3.Database(DB_PATH, (err) => {
  if (err) console.error(err.message);
  else console.log("Connected to SQLite DB");
});

// Create table if DB is new
if (!dbExists) {
  db.run(
    `CREATE TABLE tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT,
      status TEXT
    )`
  );
}

// --------------------
// Routes
// --------------------

// Home page
app.get("/", (req, res) => {
  db.all("SELECT * FROM tickets", (err, rows) => {
    if (err) return res.send("Error fetching tickets");

    res.send(`
      <h1>Tickets Test App</h1>
      <form method="POST" action="/add">
        <input name="title" placeholder="Ticket title" required/>
        <select name="status">
          <option value="Open">Open</option>
          <option value="Closed">Closed</option>
        </select>
        <button type="submit">Add Ticket</button>
      </form>
      <ul>
        ${rows
          .map(
            (t) =>
              `<li>${t.title} [${t.status}] 
                <a href="/delete/${t.id}">Delete</a>
              </li>`
          )
          .join("")}
      </ul>

      <h2>Admin Sync</h2>
      <form id="syncForm">
        <input type="password" name="password" placeholder="Admin password" />
        <button type="submit">Sync DB to GitHub</button>
      </form>
      <p id="syncMsg"></p>

      <script>
        document.getElementById("syncForm").addEventListener("submit", async e => {
          e.preventDefault();
          const password = e.target.password.value;
          const res = await fetch("/admin/sync-db", {
            method: "POST",
            headers: {"Content-Type":"application/json"},
            body: JSON.stringify({ password })
          });
          document.getElementById("syncMsg").innerText = await res.text();
        });
      </script>
    `);
  });
});

// Add ticket
app.post("/add", (req, res) => {
  const { title, status } = req.body;
  db.run("INSERT INTO tickets(title, status) VALUES(?, ?)", [title, status], (err) => {
    if (err) console.error(err);
    res.redirect("/");
  });
});

// Delete ticket
app.get("/delete/:id", (req, res) => {
  db.run("DELETE FROM tickets WHERE id=?", [req.params.id], (err) => {
    if (err) console.error(err);
    res.redirect("/");
  });
});

// --------------------
// Admin GitHub Sync
// --------------------
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123";

app.post("/admin/sync-db", (req, res) => {
  const password = req.body.password;
  if (password !== ADMIN_PASSWORD) return res.status(403).send("Forbidden");

  exec(
    `
    git add database.sqlite &&
    git commit -m "Admin DB sync" &&
    git push origin main
    `,
    { cwd: __dirname },
    (err, stdout, stderr) => {
      if (err) {
        console.error(stderr);
        return res.status(500).send("Failed to sync DB");
      }
      res.send("Database synced to GitHub successfully!");
    }
  );
});

// --------------------
// Start server
// --------------------
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});