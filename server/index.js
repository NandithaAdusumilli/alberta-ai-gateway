import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import OpenAI from "openai";
import { MongoClient, ObjectId } from "mongodb";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import multer from "multer";
import FormData from "form-data";
import axios from "axios";

dotenv.config();

const app = express();

// ===================================
// ---- 1. CORS (Allows Vercel Previews) ----
// ===================================
const allowedOrigins = [
  "https://alberta-ai.netlify.app",
  "https://alberta-ai-gateway.vercel.app",
  "http://localhost:5173",
  "http://localhost:5174",
];

app.use(
  cors({
    origin: function (origin, callback) {
      // Allow requests with no origin (mobile apps, curl).
      if (!origin) return callback(null, true);

      if (allowedOrigins.indexOf(origin) !== -1) {
        return callback(null, true);
      }

      // Allow dynamic vercel preview subdomains like foo--my-app.vercel.app
      if (origin.endsWith(".vercel.app")) {
        return callback(null, true);
      }

      // DEBUG: show blocked origins
      console.log("BLOCKED BY CORS:", origin);
      const msg =
        "The CORS policy for this site does not allow access from the specified Origin.";
      return callback(new Error(msg), false);
    },
    credentials: true,
  })
);

app.use(express.json({ limit: "15mb" }));

// Set up multer for in-memory file storage
const storage = multer.memoryStorage();
const upload = multer({ storage: storage });

// ---- Environment checks (always warn if missing)
if (!process.env.MONGODB_URI) console.error("❌ Missing MONGODB_URI");
if (!process.env.OPENAI_API_KEY) console.error("❌ Missing OPENAI_API_KEY");
if (!process.env.GEMINI_KEY) console.error("❌ Missing GEMINI_KEY");
if (!process.env.JWT_SECRET) console.error("❌ Missing JWT_SECRET");

// ---- Mongo (connect once)
const client = new MongoClient(process.env.MONGODB_URI || "");

async function connectDB() {
  try {
    await client.connect();
    console.log("✅ Connected to MongoDB");
  } catch (err) {
    console.error("❌ MongoDB connection failed:", err?.message || err);
  }
}
connectDB();

const db = client.db("alberta");
const groups = db.collection("groups");
const guides = db.collection("guides");
const itineraries = db.collection("itineraries");
const users = db.collection("users");

// ---- OpenAI client
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// ===================================
// ---- AUTH MIDDLEWARE ----
// ===================================
const authMiddleware = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "No token provided, authorization denied" });
  }

  try {
    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (e) {
    res.status(401).json({ error: "Token is not valid" });
  }
};

// ---- Health
app.get("/api/health", (_req, res) => res.json({ ok: true, env: process.env.NODE_ENV }));

// ---- Quick weather note (uses node fetch; Node 18+ has fetch)
async function getWeatherNote(city) {
  try {
    if (!city || !process.env.OPENWEATHER_API_KEY) return "";
    const q = encodeURIComponent(city);
    const url = `https://api.openweathermap.org/data/2.5/weather?q=${q}&appid=${process.env.OPENWEATHER_API_KEY}&units=metric`;

    const w = await fetch(url).then((r) => r.json());

    if (w?.weather?.[0]?.description && w?.main?.temp != null) {
      return `Weather: ${w.weather[0].description}, ${Math.round(w.main.temp)}°C.`;
    }
  } catch (e) {
    console.warn("Weather fetch failed:", e?.message || e);
  }
  return "";
}

// ===================================
// ---- API ENDPOINTS ----
// ===================================

// ---- 1) PLAN itinerary
app.post("/api/plan", async (req, res) => {
  try {
    const { prompt, lang = "en", city = "Banff", dates = [] } = req.body;

    const weatherNote = await getWeatherNote(city);
    const checkedAtMST = new Date().toLocaleString("en-CA", {
      timeZone: "America/Edmonton",
    });

    const system = `You are an Alberta travel planner. Reply in ${lang}.
Return JSON only with this shape:
{
  "days":[
    {"title":"Day X Title","stops":[{"name":"","why":"","source":"https://www.travelalberta.com"}]}
  ],
  "notes":[]
}
If a weather note is provided, add ONE short sentence into "notes". Keep names real, concise.`;

    const user = `Request: ${prompt}
City: ${city}
WeatherNote: ${weatherNote}
Dates: ${Array.isArray(dates) ? dates.join(", ") : ""}`;

    const resp = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0.5,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    });

    const content = resp.choices?.[0]?.message?.content || "{}";
    const plan = JSON.parse(content);

    const planTitle = `AI Plan: ${prompt.substring(0, 40)}...`;
    plan.title = planTitle;
    plan.prompt = prompt;

    res.json({ plan, weatherNote, checkedAtMST });
  } catch (e) {
    console.error("/api/plan error", e?.message || e);
    res.status(500).json({ error: "planner_failed", message: (e?.message || String(e)) });
  }
});

// ---- 2) Text-to-Speech
app.post("/api/tts", async (req, res) => {
  try {
    const { text, voice = "alloy" } = req.body;

    if (!text || !text.trim()) {
      return res.status(400).json({ error: "no_text" });
    }

    const speech = await openai.audio.speech.create({
      model: "tts-1",
      voice,
      input: text,
      response_format: "mp3",
    });

    const buf = Buffer.from(await speech.arrayBuffer());
    res.json({
      audioBase64: `data:audio/mp3;base64,${buf.toString("base64")}`,
    });
  } catch (e) {
    console.error("/api/tts error:", e?.message || e);
    res.status(500).json({ error: "tts_failed", message: (e?.message || String(e)) });
  }
});

// ---- 3) Group join
app.post("/api/group/join", async (req, res) => {
  try {
    const { destination, date, user = "guest@demo" } = req.body;
    const key = `${destination}:${date}`;

    let g = await groups.findOne({ key });
    if (!g) {
      g = { key, destination, date, max: 10, members: [], status: "forming" };
      await groups.insertOne(g);
    }

    if (!g.members.includes(user) && g.members.length < g.max) {
      await groups.updateOne({ key }, { $addToSet: { members: user } });
      g = await groups.findOne({ key });
    }

    const guide = (await guides.findOne({ verified: true })) || {
      name: "Demo Guide",
      contact: "guide@demo",
    };

    const filled = g.members.length >= g.max;
    res.json({ group: g, guide, filled });
  } catch (e) {
    console.error("/api/group/join error:", e?.message || e);
    res.status(500).json({ error: "group_failed", message: (e?.message || String(e)) });
  }
});

// ---- 4) Privacy
app.get("/api/privacy", (_req, res) => {
  res.json({
    mic: "Used only to transcribe your request. No recordings stored.",
    location: "Used for weather and nearby places during the session.",
    delete: "Request deletion in-app anytime.",
  });
});

// ---- 5) General Chatbot
app.post("/api/chat", async (req, res) => {
  try {
    const { messages = [], lang = "en" } = req.body;
    const limited = messages.slice(-10);

    const system = `You are a helpful assistant focused on Alberta, Canada.
Answer briefly and clearly in ${lang}.
Topics: culture, Indigenous heritage, education, trade, sports, tourism.`;

    const resp = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0.4,
      messages: [
        { role: "system", content: system },
        ...limited.map((m) => ({ role: m.role, content: m.content })),
      ],
    });

    const text = resp.choices?.[0]?.message?.content || "";
    res.json({ reply: text });
  } catch (e) {
    console.error("/api/chat error:", e?.message || e);
    res.status(500).json({ error: "chat_failed", message: (e?.message || String(e)) });
  }
});

// ---- 6) Weather Endpoint
app.get("/api/weather", async (req, res) => {
  try {
    const { data } = await axios.get(
      `https://api.openweathermap.org/data/2.5/weather?q=Banff&appid=${process.env.OPENWEATHER_API_KEY}&units=metric`
    );
    res.json({
      temp: Math.round(data.main.temp),
      main: data.weather[0]?.main || "N/A",
      wind: Math.round(data.wind.speed * 3.6),
      humidity: data.main.humidity,
    });
  } catch (error) {
    console.error("Weather API error:", error?.message || error);
    res.json({ temp: 15, main: "Clear (Mock)", wind: 10, humidity: 40 });
  }
});

// ---- 7) Events Endpoint
app.get("/api/events", async (req, res) => {
  try {
    const { data } = await axios.get(
      `https://app.ticketmaster.com/discovery/v2/events.json?apikey=${process.env.TICKETMASTER_API_KEY}&countryCode=CA&stateCode=AB&sort=date,asc&size=10&classificationName=music,sports,arts`
    );
    res.json({ events: data._embedded?.events || [] });
  } catch (error) {
    console.error("Events API error:", error?.message || error);
    res.json({ events: [] });
  }
});

// ---- 8) Whisper Transcription
app.post("/api/transcribe", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "No audio file uploaded." });
    if (!process.env.OPENAI_API_KEY) return res.status(500).json({ error: "Server key missing." });

    const form = new FormData();
    form.append("file", req.file.buffer, { filename: "audio.webm", contentType: req.file.mimetype });
    form.append("model", "whisper-1");

    const { speechLang } = req.body;
    let endpoint = "https://api.openai.com/v1/audio/transcriptions";
    if (speechLang === "translate") {
      endpoint = "https://api.openai.com/v1/audio/translations";
    } else if (speechLang && speechLang !== "en") {
      form.append("language", speechLang);
    }

    const { data } = await axios.post(endpoint, form, {
      headers: { ...form.getHeaders(), Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      maxBodyLength: Infinity,
    });

    res.json({ text: data.text });
  } catch (error) {
    console.error("Whisper API error:", error?.message || error);
    res.status(500).json({ error: "Failed to transcribe audio", message: (error?.message || String(error)) });
  }
});

// ===================================
// ---- 9) FIXED / ROBUST GEMINI ENDPOINT ----
// ===================================
app.post("/api/gemini-text", async (req, res) => {
  try {
    const { systemPrompt = "", userQuery = "" } = req.body;

    if (!process.env.GEMINI_KEY) {
      console.error("❌ GEMINI_KEY is missing");
      return res.status(500).json({ error: "Server GEMINI_KEY missing." });
    }

    // Prepare prompt
    const finalPrompt = `${systemPrompt}\n\n----------------\nUSER REQUEST:\n${userQuery}`;

    // First attempt: use v1beta with a safe model name that typically exists in v1beta.
    // This avoids calling a model that only exists in v1 (which caused the 404 in your earlier message).
    const tryConfigs = [
      {
        apiBase: "https://generativelanguage.googleapis.com/v1beta",
        modelName: "gemini-1.5-flash", // safe fallback for v1beta
        pathSuffix: ":generateContent",
      },
      // Fallback: try v1 with the 002 model variant
      {
        apiBase: "https://generativelanguage.googleapis.com/v1",
        modelName: "gemini-1.5-flash-002",
        pathSuffix: ":generateContent",
      },
    ];

    let lastError = null;
    let successText = null;

    for (const cfg of tryConfigs) {
      const apiUrl = `${cfg.apiBase}/models/${cfg.modelName}${cfg.pathSuffix}?key=${process.env.GEMINI_KEY}`;

      const payload = {
        contents: [{ parts: [{ text: finalPrompt }] }],
      };

      try {
        const { data } = await axios.post(apiUrl, payload, {
          headers: { "Content-Type": "application/json" },
          timeout: 15000,
        });

        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) {
          successText = text;
          break;
        } else {
          // If the response didn't have text, capture and continue to fallback
          lastError = new Error("Empty response from Gemini (no text candidate)");
        }
      } catch (err) {
        // If Google returned a 404 or NOT_FOUND, we'll try the next config. Otherwise capture error and continue.
        const status = err?.response?.status;
        const body = err?.response?.data;
        console.warn(`Gemini attempt failed for ${cfg.modelName} @ ${cfg.apiBase}`, status, body?.error?.message || err?.message);
        lastError = err;
        // continue to next config
      }
    }

    if (!successText) {
      console.error("Gemini API Error (all attempts):", (lastError?.response?.data || lastError?.message || lastError));
      return res.status(500).json({ error: "AI generation failed. Please try again." });
    }

    res.json({ text: successText });
  } catch (e) {
    console.error("Gemini API Error (unexpected):", e?.response?.data || e?.message || e);
    res.status(500).json({ error: "AI generation failed. Please try again." });
  }
});

// ---- 10) Gemini Image (using OpenAI image API / DALL-E)
app.post("/api/gemini-image", async (req, res) => {
  try {
    const { prompt } = req.body;
    if (!process.env.OPENAI_API_KEY) return res.status(500).json({ error: "Server OPENAI_API_KEY missing." });

    const openaiImg = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const response = await openaiImg.images.generate({
      model: "dall-e-2",
      prompt: prompt,
      n: 1,
      size: "512x512",
      response_format: "b64_json",
    });

    const base64Data = response.data[0].b64_json;
    res.json({ base64Data });
  } catch (e) {
    console.error("Image Gen error:", e?.message || e);
    res.status(500).json({ error: "Failed to generate image", message: (e?.message || String(e)) });
  }
});

// ===================================
// ---- AUTH ROUTES (signup/login/me) ----
// ===================================

// ---- 11) AUTH SIGNUP
app.post("/api/signup", async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) return res.status(400).json({ error: "Fill all fields" });

    const existingUser = await users.findOne({ email: email.toLowerCase() });
    if (existingUser) return res.status(400).json({ error: "User exists" });

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const newUser = await users.insertOne({
      name,
      email: email.toLowerCase(),
      passwordHash,
      createdAt: new Date(),
    });

    const token = jwt.sign(
      { userId: newUser.insertedId.toHexString(), name, email },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );

    res.status(201).json({ token, user: { id: newUser.insertedId.toHexString(), name, email } });
  } catch (e) {
    console.error("Signup error", e?.message || e);
    res.status(500).json({ error: "Signup failed", message: (e?.message || String(e)) });
  }
});

// ---- 12) AUTH LOGIN
app.post("/api/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: "Provide email/password" });

    const user = await users.findOne({ email: email.toLowerCase() });
    if (!user) return res.status(400).json({ error: "Invalid credentials" });

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) return res.status(400).json({ error: "Invalid credentials" });

    const token = jwt.sign(
      { userId: user._id.toHexString(), name: user.name, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );

    res.status(200).json({ token, user: { id: user._id.toHexString(), name: user.name, email: user.email } });
  } catch (e) {
    console.error("Login error", e?.message || e);
    res.status(500).json({ error: "Login failed", message: (e?.message || String(e)) });
  }
});

// ---- 13) GET CURRENT USER
app.get("/api/me", authMiddleware, async (req, res) => {
  try {
    const { userId } = req.user;
    const user = await users.findOne({ _id: new ObjectId(userId) }, { projection: { passwordHash: 0 } });
    if (!user) return res.status(404).json({ error: "User not found" });

    user.id = user._id.toHexString();
    delete user._id;
    res.status(200).json({ user });
  } catch (e) {
    console.error("/api/me error:", e?.message || e);
    res.status(500).json({ error: "Fetch failed", message: (e?.message || String(e)) });
  }
});

// ===================================
// ---- SAVED PLAN ROUTES (PROTECTED) ----
// ===================================

// ---- 14) SAVE A PLAN
app.post("/api/my-plans", authMiddleware, async (req, res) => {
  try {
    const { plan, weatherNote } = req.body;
    const { userId } = req.user;

    if (!plan || !plan.days) return res.status(400).json({ error: "Invalid plan data" });

    const savedPlan = await itineraries.insertOne({
      userId: new ObjectId(userId),
      plan,
      weatherNote: weatherNote || "",
      prompt: plan.prompt || "",
      title: plan.title || "My AI Plan",
      createdAt: new Date(),
    });

    res.status(201).json({ success: true, planId: savedPlan.insertedId.toHexString() });
  } catch (e) {
    console.error("Save plan error:", e?.message || e);
    res.status(500).json({ error: "Failed to save plan", message: (e?.message || String(e)) });
  }
});

// ---- 15) GET SAVED PLANS
app.get("/api/my-plans", authMiddleware, async (req, res) => {
  try {
    const { userId } = req.user;
    const plans = await itineraries.find({ userId: new ObjectId(userId) }).sort({ createdAt: -1 }).toArray();

    const formattedPlans = plans.map((p) => {
      p.id = p._id.toHexString();
      delete p._id;
      return p;
    });

    res.status(200).json({ plans: formattedPlans });
  } catch (e) {
    console.error("Get plans error:", e?.message || e);
    res.status(500).json({ error: "Failed to fetch plans", message: (e?.message || String(e)) });
  }
});

// ---- Start server
const PORT = process.env.PORT || 5001;
app.listen(PORT, () => {
  console.log(`🚀 API on Port ${PORT}`);
});