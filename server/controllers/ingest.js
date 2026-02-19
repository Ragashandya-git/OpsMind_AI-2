import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { GoogleGenerativeAIEmbeddings } from "@langchain/google-genai";
import { MongoDBAtlasVectorSearch } from "@langchain/mongodb";
import mongoose from "mongoose";

export const processAndStore = async (text, fileName) => {
  try {
    // 1. Double-check text content
    if (!text || text.trim().length < 5) {
      throw new Error("PDF text extraction resulted in empty content.");
    }

    // 2. Split text into 1000-character chunks with 20% overlap
    const splitter = new RecursiveCharacterTextSplitter({
      chunkSize: 1000,
      chunkOverlap: 200,
    });

    const docs = await splitter.createDocuments([text], [{ source: fileName }]);
    
    if (!docs || docs.length === 0) {
      throw new Error("Text splitter failed to generate chunks.");
    }

    console.log(`✂️ Created ${docs.length} chunks. Starting embedding...`);

    // 3. UPDATED: Using the current stable gemini-embedding-001 model
    const embeddings = new GoogleGenerativeAIEmbeddings({
      apiKey: process.env.GEMINI_API_KEY,
      modelName: "gemini-embedding-001", // This model uses 3072 dimensions
    });

    const collection = mongoose.connection.db.collection("knowledge_chunks");

    // 4. Store in MongoDB Atlas
    await MongoDBAtlasVectorSearch.fromDocuments(docs, embeddings, {
      collection,
      indexName: "vector_index", 
      textKey: "text", 
      embeddingKey: "embedding",
    });

    console.log(`✅ Success: ${fileName} is now in the Brain.`);
    return true;
  } catch (error) {
    console.error("❌ Ingest Failure:", error.message);
    throw error;
  }
};