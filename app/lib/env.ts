// Loads the single root .env so both planes share one config file.
// Imported for side effects by any server-side module that needs env vars.
import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: resolve(process.cwd(), "..", ".env") });

export const env = {
  llmProvider: (process.env.LLM_PROVIDER ?? "ollama") as "ollama" | "anthropic",
  ollamaHost: process.env.OLLAMA_HOST ?? "http://localhost:11434",
  ollamaModel: process.env.OLLAMA_MODEL ?? "llama3.1:8b",
  anthropicKey: process.env.ANTHROPIC_API_KEY ?? "",
  anthropicModel: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-6",
  mlApiUrl: process.env.ML_API_URL ?? "http://localhost:8000",
  maxEvalSpendUsd: Number(process.env.MAX_EVAL_SPEND_USD ?? "5"),
};
