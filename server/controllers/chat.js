import { MongoDBAtlasVectorSearch } from "@langchain/mongodb";
import { GoogleGenerativeAIEmbeddings } from "@langchain/google-genai";
import { GoogleGenerativeAI, HarmBlockThreshold, HarmCategory } from "@google/generative-ai";
import mongoose from "mongoose";

export const handleChat = async (req, res) => {
    try {
        const { question } = req.body;
        if (!question) return res.status(400).json({ error: "Missing question" });

        const collection = mongoose.connection.db.collection("knowledge_chunks");
        
        // 1. Vector Search
        const embeddings = new GoogleGenerativeAIEmbeddings({
            apiKey: process.env.GEMINI_API_KEY,
            modelName: "gemini-embedding-001", // Standard 2026 embedding model
        });

        const vectorStore = new MongoDBAtlasVectorSearch(embeddings, {
            collection,
            indexName: "vector_index", 
            textKey: "text",
            embeddingKey: "embedding",
        });

        const contextDocs = await vectorStore.similaritySearch(question, 3);
        const contextText = contextDocs.length > 0 
            ? contextDocs.map(d => d.pageContent).join("\n\n") 
            : "No specific info found in the SOP.";

        // 2. Multi-Model Waterfall Fallback (7 Models)
        const modelsToTry = [
            "gemini-3-flash-preview",  // High intelligence, high speed (Primary)
            "gemini-2.5-flash",        // Very stable, long-term support
            "gemini-2.5-flash-lite",   // Ultra-fast backup
            "gemini-3-pro-preview",    // Powerful but higher latency
            "gemini-2.5-pro",          // Stable Pro model
            "gemini-2.0-flash-001",    // Legacy backup (available until Mar 31, 2026)
            "gemini-flash-latest"      // Dynamic alias
        ];

        const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
        let finalResponse = null;
        let activeModelName = "";

        for (const modelName of modelsToTry) {
            try {
                console.log(`🤖 Attempting response with: ${modelName}`);
                const model = genAI.getGenerativeModel({ 
                    model: modelName,
                    safetySettings: [
                        { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
                        { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
                        { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
                        { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
                    ],
                });

                const prompt = `You are OpsMind AI. Answer based ONLY on the context below.
                Context: ${contextText}
                Question: ${question}`;

                const result = await model.generateContent(prompt);
                const response = await result.response;
                finalResponse = response.text();
                activeModelName = modelName;

                if (finalResponse) break; // Exit loop if successful
            } catch (err) {
                console.warn(`⚠️ Model ${modelName} failed or not found. Trying next...`);
                continue; 
            }
        }

        if (!finalResponse) {
            throw new Error("All 7 models failed to respond. Check API Key or Internet.");
        }

        res.json({ 
            answer: finalResponse,
            modelUsed: activeModelName,
            sources: contextDocs.map(d => d.metadata?.source || "SOP")
        });

    } catch (error) {
        console.error("❌ Fatal Chat Error:", error.message);
        res.status(500).json({ error: "System overload. Please try again in a moment." });
    }
};