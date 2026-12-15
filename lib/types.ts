export type Model = { id: string; name: string; context?: number; created?: number; prompt: number; completion: number };
export type Role = "system" | "user" | "assistant";
export type Msg = { role: Role; content: string };
export type Mode = "chat" | "compare" | "council" | "auto-route";
export type RouteCategory = "coding" | "writing" | "reasoning" | "creative" | "quick";
export const ROUTE_CATEGORIES: { key: RouteCategory; label: string; hint: string }[] = [
  { key: "coding", label: "Coding", hint: "Scripts, code, configs" },
  { key: "writing", label: "Writing", hint: "Emails, policies, reports" },
  { key: "reasoning", label: "Reasoning", hint: "Analysis, plans, math" },
  { key: "creative", label: "Creative", hint: "Ideas, names, stories" },
  { key: "quick", label: "Quick answers", hint: "Short simple questions" }
];

export type Settings = {
  freeOnly: boolean;
  systemPrompt: string;
  chatModel: string;
  compareModels: string[];
  councilMembers: string[];
  councilJudge: string;
  routerModel: string;
  routes: Partial<Record<RouteCategory, string>>;
  smartPickOn: boolean;
  maxCompareCost: number;
};

export const DEFAULT_SETTINGS: Settings = {
  freeOnly: false,
  systemPrompt: "",
  chatModel: "",
  compareModels: [],
  councilMembers: [],
  councilJudge: "",
  routerModel: "",
  routes: {},
  smartPickOn: true,
  maxCompareCost: 0.05
};

export function isFree(m?: Model) {
  return !!m && (m.id.endsWith(":free") || (m.prompt === 0 && m.completion === 0));
}

export type Usage = { prompt_tokens?: number; completion_tokens?: number; cost?: number };
