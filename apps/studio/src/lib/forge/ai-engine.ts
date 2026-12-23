import { ForgeAiCapability } from "./types";

export interface AiSourceItem {
  title: string;
  url?: string;
  retrievedAt?: string;
  kind?: "fact" | "estimate" | "internal";
  keyFinding?: string;
}

export interface GeneratedProposalDraft {
  title: string;
  rationale: string;
  assumptions: string[];
  sources: AiSourceItem[];
  proposedAction:
    | "create_tasks"
    | "create_bom_items"
    | "update_idea"
    | "create_knowledge_doc"
    | "create_content_brief"
    | "create_experiment"
    | "suggest_graph_links"
    | "advisory_only";
  beforeData: Record<string, unknown> | null;
  payload: Record<string, unknown>;
  modelUsed: string;
}

interface AiGenerationInput {
  capability: ForgeAiCapability;
  prompt: string;
  contextType: string;
  contextId?: string | null;
  contextObject?: Record<string, any> | null;
  relatedKnowledge?: Array<{ title: string; summary?: string | null }>;
  localAiEndpoint?: string | null;
  enableLocalAi?: boolean;
  preferredModel?: string | null;
}

function getActionForCapability(capability: ForgeAiCapability): GeneratedProposalDraft["proposedAction"] {
  switch (capability) {
    case "project_planner":
      return "create_tasks";
    case "bom_assistant":
      return "create_bom_items";
    case "idea_assistant":
      return "update_idea";
    case "knowledge_assistant":
      return "create_knowledge_doc";
    case "content_assistant":
      return "create_content_brief";
    case "technical_assistant":
      return "create_experiment";
    case "review_assistant":
      return "suggest_graph_links";
    default:
      return "advisory_only";
  }
}

export async function generateForgeAiProposal(
  input: AiGenerationInput
): Promise<GeneratedProposalDraft> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY belum diset di environment variable. Tambahkan GEMINI_API_KEY di Render / .env lalu coba lagi."
    );
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const ctxTitle =
    input.contextObject?.title ||
    input.contextObject?.name ||
    "Workspace Engineering";
  const nowIso = new Date().toISOString();
  const proposedAction = getActionForCapability(input.capability);
  const targetProjectId =
    input.contextType === "project" || input.contextType === "bom"
      ? input.contextId || null
      : null;

  const internalSources: AiSourceItem[] = (input.relatedKnowledge || [])
    .slice(0, 5)
    .map((doc) => ({
      title: `Knowledge: ${doc.title}`,
      kind: "internal",
      retrievedAt: nowIso,
      keyFinding: doc.summary || "Dokumen teknis terkait di GooForge Knowledge Library.",
    }));

  const payloadInstructions: Record<string, string> = {
    create_tasks: `{"projectId": ${JSON.stringify(targetProjectId)}, "tasks": [{"title": string, "description": string, "priority": "high"|"medium"|"low", "status": "todo"|"backlog", "estimatedMinutes": number, "isNextAction": boolean}]}`,
    create_bom_items: `{"projectId": ${JSON.stringify(targetProjectId)}, "items": [{"customName": string, "unit": string, "requiredQty": number, "estimatedUnitPrice": number, "notes": string, "stockStatus": "belum_punya"}]}`,
    update_idea: `{"ideaId": ${JSON.stringify(input.contextId || null)}, "problemStatement": string, "proposedSolution": string, "features": string[], "risks": string[]}`,
    create_knowledge_doc: `{"title": string, "summary": string, "content": string, "tags": string[]}`,
    create_content_brief: `{"title": string, "format": string, "hook": string, "scriptOutline": string}`,
    create_experiment: `{"projectId": ${JSON.stringify(targetProjectId)}, "title": string, "hypothesis": string, "procedure": string, "successCriteria": string}`,
    suggest_graph_links: `{"summary": string, "links": [{"from": string, "to": string, "relationType": string}]}`,
    advisory_only: `{"summary": string, "recommendations": string[]}`,
  };

  const systemInstruction = `Kamu adalah GooForge Engineering AI Copilot (Bahasa Indonesia).
Tugasmu adalah membantu user merencanakan proyek hardware/3D printing/elektronik secara konkret, ringkas, dan realistis.
ATURAN:
- Jawab HANYA dalam JSON valid (tanpa markdown fence).
- Semua teks dalam Bahasa Indonesia yang jelas dan langsung bisa dieksekusi.
- Untuk BOM item, selalu gunakan stockStatus "belum_punya" (GooFlow adalah satu-satunya sumber stok fisik).
- Format JSON wajib:
{
  "title": string,
  "rationale": string,
  "assumptions": string[],
  "payload": ${payloadInstructions[proposedAction]}
}`;

  const userMessage = `Capability: ${input.capability}
Context Type: ${input.contextType}
Context Title: ${ctxTitle}
Context Data: ${JSON.stringify(input.contextObject || {}).slice(0, 3000)}
Knowledge Terkait: ${JSON.stringify(input.relatedKnowledge || []).slice(0, 1000)}
Permintaan User: ${input.prompt}`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: "user", parts: [{ text: userMessage }] }],
      generationConfig: {
        temperature: 0.4,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Gemini API gagal (${res.status}): ${errText.slice(0, 300) || res.statusText}`);
  }

  const data = await res.json();
  const rawText: string | undefined =
    data?.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!rawText) {
    throw new Error("Gemini API mengembalikan respons kosong.");
  }

  let parsed: any;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error("Gemini API mengembalikan format JSON yang tidak valid.");
  }

  return {
    title: typeof parsed.title === "string" && parsed.title.trim()
      ? parsed.title.trim()
      : `Draft AI: ${ctxTitle}`,
    rationale: typeof parsed.rationale === "string" && parsed.rationale.trim()
      ? parsed.rationale.trim()
      : "Draft dibuat oleh Gemini berdasarkan konteks dan permintaan Anda.",
    assumptions: Array.isArray(parsed.assumptions)
      ? parsed.assumptions.map(String)
      : [],
    sources: [
      ...internalSources,
      {
        title: `Gemini (${model})`,
        kind: "estimate",
        retrievedAt: nowIso,
        keyFinding: "Dihasilkan secara dinamis dari prompt dan konteks GooForge. Wajib ditinjau sebelum Approve.",
      },
    ],
    proposedAction,
    beforeData: {
      contextType: input.contextType,
      targetTitle: ctxTitle,
    },
    payload:
      parsed.payload && typeof parsed.payload === "object"
        ? parsed.payload
        : {},
    modelUsed: model,
  };
}
