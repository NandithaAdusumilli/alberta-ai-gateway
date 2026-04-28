# Alberta AI Gateway 🤖

A full-stack AI application that integrates multiple AI models (OpenAI GPT and Google Gemini) behind a single professional web interface — built with React, Node.js, Express, and MongoDB.

🥈 **2nd Place — Community Code Days Hackathon**

🔗 **Live Demo:** [alberta-ai-gateway.vercel.app](https://alberta-ai-gateway.vercel.app)
🔗 **GitHub:** [github.com/NandithaAdusumilli/alberta-ai-gateway](https://github.com/NandithaAdusumilli/alberta-ai-gateway)

---

## The Problem

Accessing multiple AI models typically requires jumping between different platforms, interfaces, and API keys. There was no single, unified, authenticated interface that let users interact with both OpenAI GPT and Google Gemini seamlessly in one place.

## The Solution

Alberta AI Gateway is a production-ready platform that brings OpenAI and Google Gemini together under one authenticated interface — with a polished, animated UI, secure user accounts, and file upload support.

---

## Tech Stack

### Frontend
| Technology | Version | Purpose |
|-----------|---------|---------|
| React | 19.1.1 | UI framework |
| Vite | 7.1.7 | Build tool with HMR |
| Tailwind CSS | 3.4.18 | Styling |
| Framer Motion | 12.23.24 | Animations |
| Lucide React | 0.552.0 | Icons |
| Google Model Viewer | 4.1.0 | 3D model rendering |
| Axios | 1.13.2 | HTTP client |

### Backend
| Technology | Version | Purpose |
|-----------|---------|---------|
| Node.js + Express | 5.1.0 | Server and API routing |
| MongoDB | 6.20.0 | Database |
| JWT | — | User authentication |
| bcryptjs | 2.4.3 | Password hashing |
| Multer | 2.0.2 | File upload handling |
| OpenAI SDK | 6.8.1 | GPT integration |
| Axios | — | Gemini API requests |
| Nodemon | 3.1.10 | Dev auto-reload |

---

## Key Features

### 🤖 Multi-AI Model Support
Routes user requests to either OpenAI GPT or Google Gemini 1.5-flash depending on user selection. Both models are accessible from the same interface without switching platforms.

### 🔐 Authentication System
Full JWT-based user authentication with secure password hashing using bcryptjs. Protected API endpoints ensure only authenticated users can access AI features.

### 🗄️ Database Integration
MongoDB handles user data persistence — accounts, sessions, and interaction history are stored and managed reliably.

### 📁 File Upload
Multer-based file handling allows users to upload files as part of their AI interactions, supporting complex multimodal use cases.

### 🎨 Modern Animated UI
- Smooth page and component transitions with Framer Motion
- 3D model viewer integration via Google Model Viewer
- Responsive layout with Tailwind CSS
- Clean iconography with Lucide React

### ⚡ Developer Experience
- Vite HMR for instant frontend updates during development
- Nodemon for automatic backend restarts
- ESLint for code quality

---

## Project Structure

```
alberta-ai-gateway/
│
├── client/                    # React frontend
│   ├── src/                   # Components, pages, hooks
│   ├── package.json
│   └── vite.config.js
│
├── server/                    # Express backend
│   ├── index.js               # Main server entry point
│   └── package.json
│
├── .gitignore
└── .gitattributes
```

---

## Getting Started

### Prerequisites
- Node.js 18+
- MongoDB instance (local or MongoDB Atlas)
- OpenAI API key
- Google Gemini API key

### Installation

```bash
# Clone the repository
git clone https://github.com/NandithaAdusumilli/alberta-ai-gateway.git
cd alberta-ai-gateway
```

**Setup the backend:**
```bash
cd server
npm install
```

Create a `.env` file in `/server`:
```env
PORT=5000
MONGODB_URI=your-mongodb-connection-string
JWT_SECRET=your-jwt-secret
OPENAI_API_KEY=your-openai-api-key
GEMINI_API_KEY=your-gemini-api-key
```

**Setup the frontend:**
```bash
cd ../client
npm install
```

Create a `.env` file in `/client`:
```env
VITE_API_URL=http://localhost:5000
```

### Running the App

```bash
# Start the backend (from /server)
npm run dev

# Start the frontend (from /client)
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Available Scripts

### Client
```bash
npm run dev       # Start Vite dev server with HMR
npm run build     # Production build
npm run lint      # ESLint checks
npm run preview   # Preview production build
```

### Server
```bash
npm run dev       # Start with Nodemon (auto-reload)
npm run start     # Start production server
```

---

## Deployment

- **Frontend:** Deployed on [Vercel](https://vercel.com)
- **Backend:** Node.js compatible — deployable on Railway, Render, or any Node.js host

Live at: [https://alberta-ai-gateway.vercel.app](https://alberta-ai-gateway.vercel.app)

---

## What This Project Demonstrates

- Full-stack web development (React + Node.js + MongoDB)
- Third-party AI API integration (OpenAI GPT + Google Gemini)
- Authentication and Authorization system design
- Modern frontend practices (React 19, Tailwind CSS, Vite)
- Scalable Express backend architecture
- File upload handling
- Production deployment
- Building and shipping a complete product under hackathon constraints

---

## Hackathon

This project was built for and submitted to the **Community Code Days Hackathon**, where it won **🥈 2nd Place**.

---

## Built By

**Nanditha Adusumilli** — [GitHub](https://github.com/NandithaAdusumilli)

Collaborator: Tarun K — [GitHub](https://github.com/Tarunk1109)
