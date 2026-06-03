import { env } from "../env";
import { AnthropicProvider } from "./anthropic";
import { OllamaProvider } from "./ollama";
import type { Provider } from "./types";

export type ProviderName = "ollama" | "anthropic";

// Resolve a provider by name, defaulting to LLM_PROVIDER. The eval layer passes an explicit
// name to run the same pipeline across both backends.
export function getProvider(name: ProviderName = env.llmProvider): Provider {
  switch (name) {
    case "anthropic":
      return new AnthropicProvider();
    case "ollama":
    default:
      return new OllamaProvider();
  }
}

export * from "./types";
