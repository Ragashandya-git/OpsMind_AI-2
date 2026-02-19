// import dotenv from 'dotenv';
// import path from 'path';
// import { fileURLToPath } from 'url';
// import fs from 'fs';
// import mongoose from 'mongoose'; // Added for the view-chunks route

// // 1. Setup paths for ES Modules
// const __filename = fileURLToPath(import.meta.url);
// const __dirname = path.dirname(__filename);

// // 2. Load .env from the ROOT folder (one level up from /server)
// const envPath = path.resolve(__dirname, '../.env');

// if (fs.existsSync(envPath)) {
//     console.log("📂 System: .env file found at", envPath);
//     dotenv.config({ path: envPath });
// } else {
//     console.log("⚠️ System: .env file NOT found at", envPath);
// }

// // 3. Fallback for safety (Optional, but keeps the server running if .env fails)
// if (!process.env.MONGO_URI) {
//     process.env.MONGO_URI = "mongodb+srv://opsmindadmin:opsmindadmin123@cluster1.cr2ffv6.mongodb.net/OpsMind?retryWrites=true&w=majority";
// }
// if (!process.env.GEMINI_API_KEY) {
//     process.env.GEMINI_API_KEY = "AIzaSyDZtsWprZ72yjdG4bmR7zneiZGYsCqlIy8";
// }

// console.log("Checking MONGO_URI:", process.env.MONGO_URI ? "Found ✅" : "NOT FOUND ❌");

// // 4. Imports (Executed after Environment is loaded)
// import express from 'express';
// import pdf from 'pdf-parse';
// import connectDB from './config/db.js'; 
// import upload from './middleware/upload.js';
// import { processAndStore } from './controllers/ingest.js';

// const app = express();

// // Connect to MongoDB
// connectDB();

// // 5. Middleware
// app.use(express.json());
// // Serves your frontend files from the 'client' folder in the root
// app.use(express.static(path.join(__dirname, '../client')));

// // --- ROUTES ---

// // Ingestion Route: PDF -> Text -> Chunks -> Embeddings -> MongoDB
// app.post('/api/ingest', upload.single('file'), async (req, res) => {
//     try {
//         if (!req.file) return res.status(400).send("No file uploaded.");

//         console.log(`📄 Received file: ${req.file.originalname}`);

//         // Read and Parse PDF
//         const dataBuffer = fs.readFileSync(req.file.path);
//         const data = await pdf(dataBuffer);

//         // Send text to the Brain (Controllers)
//         await processAndStore(data.text, req.file.originalname);

//         res.status(200).json({
//             message: "OpsMind AI has ingested the document!",
//             fileName: req.file.originalname,
//             status: "Success"
//         });
//     } catch (error) {
//         console.error("❌ Ingestion Error:", error);
//         res.status(500).json({ error: "Error during ingestion" });
//     }
// });

// // View Data Route: Lets the frontend "peek" at the database chunks
// app.get('/api/view-chunks', async (req, res) => {
//     try {
//         const collection = mongoose.connection.db.collection("knowledge_chunks");
//         // Retrieve the 5 most recent entries to verify ingestion worked
//         const chunks = await collection.find({}).sort({_id: -1}).limit(5).toArray();
//         res.json(chunks);
//     } catch (error) {
//         res.status(500).json({ error: "Could not fetch data from database" });
//     }
// });

// // Root Health Check
// app.get('/health', (req, res) => res.send("OpsMind AI Server is Running 🚀"));

// const PORT = process.env.PORT || 5000;
// app.listen(PORT, () => {
//     console.log(`🚀 Server running on port ${PORT}`);
//     console.log(`🔗 Web Dashboard: http://localhost:${PORT}`);
// });





import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import mongoose from 'mongoose';
import express from 'express';
import pdf from 'pdf-parse';

// 1. Setup paths for ES Modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 2. Load .env from the ROOT folder
const envPath = path.resolve(__dirname, '../.env');

if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
    console.log("📂 System: .env file found and loaded.");
} else {
    console.log("⚠️ System: .env file NOT found at root. Please check your folder structure.");
}

// 3. Security Guard: Stop the server if critical keys are missing
if (!process.env.MONGO_URI || !process.env.GEMINI_API_KEY) {
    console.error("❌ FATAL ERROR: Missing MONGO_URI or GEMINI_API_KEY in .env file.");
    console.error("Shutting down to prevent security or runtime issues...");
    process.exit(1); // Stop the server immediately
}

console.log("✅ Security Check: API keys and Database URI detected.");

// 4. Imports (Local files imported AFTER environment check)
import connectDB from './config/db.js'; 
import upload from './middleware/upload.js';
import { processAndStore } from './controllers/ingest.js';
import { handleChat } from './controllers/chat.js';

const app = express();

// Connect to MongoDB
connectDB();

// 5. Middleware
app.use(express.json());
// Serves your frontend files from the 'client' folder in the root
app.use(express.static(path.join(__dirname, '../client')));

// --- ROUTES ---

// Ingestion Route: PDF -> Text -> Chunks -> Embeddings -> MongoDB
app.post('/api/ingest', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ error: "No file uploaded." });

        console.log(`📄 Received file: ${req.file.originalname}`);

        const dataBuffer = fs.readFileSync(req.file.path);
        const data = await pdf(dataBuffer);

        // Process and store vectors
        await processAndStore(data.text, req.file.originalname);

        res.status(200).json({
            message: "OpsMind AI has ingested the document!",
            fileName: req.file.originalname,
            status: "Success"
        });
    } catch (error) {
        console.error("❌ Ingestion Error:", error.message);
        res.status(500).json({ error: "Error during ingestion process" });
    }
});
app.post('/api/chat', handleChat);

// View Data Route: Dashboard "peek"
app.get('/api/view-chunks', async (req, res) => {
    try {
        const collection = mongoose.connection.db.collection("knowledge_chunks");
        const chunks = await collection.find({}).sort({_id: -1}).limit(5).toArray();
        res.json(chunks);
    } catch (error) {
        res.status(500).json({ error: "Could not fetch database records" });
    }
});

app.get('/health', (req, res) => res.send("OpsMind AI Server is Running 🚀"));

// 6. Listener with Port conflict protection
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
    console.log(`🔗 Web Dashboard: http://localhost:${PORT}`);
}).on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
        console.error(`❌ Port ${PORT} is busy. Try changing the PORT in your .env file.`);
        process.exit(1);
    }
});    