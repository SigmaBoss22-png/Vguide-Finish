// V-Guide Backend – Node.js + Express + SQLite + JWT + OpenAI
require("dotenv").config();
const path = require("path");
const express = require("express");
const bodyParser = require("body-parser");
const cors = require("cors");
const sqlite3 = require("sqlite3").verbose();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { OpenAI } = require("openai");

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || "CHANGE_THIS_SECRET";
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || "";
const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL || "patrick-schnei@icloud.com";

app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, "public")));

const dbPath = path.join(__dirname, "vguide.db");
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_email TEXT,
    payload TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`);
});

function createToken(email) {
  return jwt.sign({ email }, JWT_SECRET, { expiresIn: "7d" });
}

app.post("/api/auth/register", (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password || password.length < 6) {
    return res.status(400).json({ message: "E-Mail und Passwort (min. 6 Zeichen) erforderlich." });
  }
  const createdAt = new Date().toISOString();
  const hash = bcrypt.hashSync(password, 10);
  db.run(
    "INSERT INTO users (email, password_hash, created_at) VALUES (?, ?, ?)",
    [email.toLowerCase(), hash, createdAt],
    function (err) {
      if (err) {
        if (err.code === "SQLITE_CONSTRAINT") {
          return res.status(409).json({ message: "Es existiert bereits ein Account mit dieser E-Mail." });
        }
        console.error("DB error register:", err);
        return res.status(500).json({ message: "Fehler bei der Registrierung." });
      }
      const token = createToken(email.toLowerCase());
      return res.json({ email: email.toLowerCase(), token });
    }
  );
});

app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ message: "E-Mail und Passwort erforderlich." });
  }
  db.get("SELECT * FROM users WHERE email = ?", [email.toLowerCase()], (err, row) => {
    if (err) {
      console.error("DB error login:", err);
      return res.status(500).json({ message: "Fehler beim Login." });
    }
    if (!row) return res.status(401).json({ message: "E-Mail oder Passwort falsch." });
    const ok = bcrypt.compareSync(password, row.password_hash);
    if (!ok) return res.status(401).json({ message: "E-Mail oder Passwort falsch." });
    const token = createToken(row.email);
    return res.json({ email: row.email, token });
  });
});

const catalogProducts = [
  {
    id: "polo",
    name: "Ralph Lauren Polo-Shirt",
    cnUrl: "https://cnfans.com/product?platform=WEIDIAN&id=7448218637&ref=15277816",
    priceUsd: 15.8,
    weightKg: 0.4,
    tag: "CN-Fans Weidian"
  },
  {
    id: "tshirt",
    name: "Ralph Lauren T-Shirt",
    cnUrl: "https://cnfans.com/product/?platform=WEIDIAN&id=7245508362&ref=15277816",
    priceUsd: 12.58,
    weightKg: 0.35,
    tag: "CN-Fans Weidian"
  },
  {
    id: "zipper",
    name: "Ralph Lauren Zipper",
    cnUrl: "https://cnfans.com/product?platform=WEIDIAN&id=7321689655&ref=15277816",
    priceUsd: 18.55,
    weightKg: 0.7,
    tag: "CN-Fans Weidian"
  },
  {
    id: "hoodie",
    name: "Ralph Lauren Hoodie",
    cnUrl: "https://cnfans.com/product/?platform=TAOBAO&id=760438413422&ref=15277816",
    priceUsd: 15.47,
    weightKg: 0.8,
    tag: "CN-Fans Taobao"
  }
];

app.get("/api/products", (req, res) => {
  res.json(catalogProducts);
});

app.post("/api/cn/lookup", (req, res) => {
  const { url } = req.body || {};
  if (!url) return res.status(400).json({ message: "URL fehlt." });
  const normalized = String(url).trim().replace(/\/$/, "");
  const match = catalogProducts.find((p) => p.cnUrl.replace(/\/$/, "") === normalized);
  if (!match) {
    return res.json({
      name: "",
      priceUsd: null,
      weightKg: null,
      notes: "Kein direktes Mapping gefunden – bitte manuell ausfüllen."
    });
  }
  return res.json({
    name: match.name,
    priceUsd: match.priceUsd,
    weightKg: match.weightKg,
    notes: match.tag || ""
  });
});

app.post("/api/orders", (req, res) => {
  const payload = JSON.stringify(req.body || {});
  const createdAt = new Date().toISOString();
  const authHeader = req.headers.authorization || "";
  let userEmail = null;
  if (authHeader.startsWith("Bearer ")) {
    try {
      const token = authHeader.split(" ")[1];
      const decoded = jwt.verify(token, JWT_SECRET);
      userEmail = decoded.email;
    } catch {}
  }
  db.run(
    "INSERT INTO orders (user_email, payload, created_at) VALUES (?, ?, ?)",
    [userEmail, payload, createdAt],
    function (err) {
      if (err) {
        console.error("DB error order:", err);
        return res.status(500).json({ message: "Fehler beim Speichern der Bestellung." });
      }
      return res.json({ ok: true, id: this.lastID });
    }
  );
});

let openai = null;
if (OPENAI_API_KEY) {
  openai = new OpenAI({ apiKey: OPENAI_API_KEY });
}

app.post("/api/chat", async (req, res) => {
  const { message } = req.body || {};
  if (!message || typeof message !== "string") {
    return res.status(400).json({ message: "Message fehlt." });
  }
  if (!openai) {
    return res.status(503).json({ message: "OpenAI API Key nicht konfiguriert.", reply: null });
  }
  try {
    const response = await openai.responses.create({
      model: "gpt-4.1-mini",
      input: [
        {
          role: "system",
          content:
            "Du bist der Support-Bot von V-Guide, einem Sammelbestell-Service für CN-Fans. Erkläre den Service kurz, freundlich und klar, antworte auf Deutsch."
        },
        { role: "user", content: message }
      ]
    });
    const reply =
      response.output &&
      response.output[0] &&
      response.output[0].content &&
      response.output[0].content[0] &&
      response.output[0].content[0].text
        ? response.output[0].content[0].text
        : "Ich konnte dazu gerade keine klare Antwort generieren.";
    return res.json({ reply });
  } catch (err) {
    console.error("OpenAI error:", err);
    return res.status(500).json({ message: "Fehler beim Aufruf der KI.", reply: null });
  }
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`V-Guide Backend läuft auf Port ${PORT}`);
});
