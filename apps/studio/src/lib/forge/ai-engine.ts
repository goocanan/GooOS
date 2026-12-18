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

async function tryLocalOllamaInference(
  endpoint: string,
  systemPrompt: string,
  userPrompt: string
): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`${endpoint.replace(/\/$/, "")}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "llama3.1",
        prompt: `${systemPrompt}\n\nUser request:\n${userPrompt}`,
        stream: false,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data?.response === "string" ? data.response : null;
  } catch {
    return null;
  }
}

export async function generateForgeAiProposal(
  input: AiGenerationInput
): Promise<GeneratedProposalDraft> {
  const ctxTitle =
    input.contextObject?.title ||
    input.contextObject?.name ||
    "Workspace Engineering";
  const nowIso = new Date().toISOString();

  const internalSources: AiSourceItem[] = (input.relatedKnowledge || [])
    .slice(0, 3)
    .map((doc) => ({
      title: `Knowledge: ${doc.title}`,
      kind: "internal",
      retrievedAt: nowIso,
      keyFinding: doc.summary || "Dokumen teknis terkait di GooForge Knowledge Library.",
    }));

  // Optional local Ollama enrichment (non-blocking fallback to structured engineering engine)
  let ollamaSummary: string | null = null;
  if (input.enableLocalAi && input.localAiEndpoint) {
    ollamaSummary = await tryLocalOllamaInference(
      input.localAiEndpoint,
      "You are GooForge Engineering AI Copilot. Respond concisely in Indonesian with actionable engineering bullets.",
      `Context (${input.contextType}: ${ctxTitle}). Prompt: ${input.prompt}`
    );
  }

  switch (input.capability) {
    case "project_planner": {
      const targetProjectId =
        input.contextType === "project" ? input.contextId || null : null;
      return {
        title: `Draft Task Plan & Next Action: ${ctxTitle}`,
        rationale:
          ollamaSummary ||
          `Memecah target '${ctxTitle}' menjadi langkah eksekusi terurut agar proyek memiliki Next Action yang jelas dan terukur sesuai prinsip GooForge.`,
        assumptions: [
          "Estimasi durasi task mengasumsikan pekerjaan dilakukan oleh satu engineer.",
          "Task pertama ditandai sebagai Next Action aktif bila disetujui.",
        ],
        sources: [
          ...internalSources,
          {
            title: "GooForge Engineering Execution Pattern",
            kind: "fact",
            retrievedAt: nowIso,
            keyFinding: "Setiap proyek aktif membutuhkan min. 1 Next Action konkret (< 2 jam kerja per blok).",
          },
        ],
        proposedAction: "create_tasks",
        beforeData: {
          contextType: input.contextType,
          targetTitle: ctxTitle,
          existingTasks: input.contextObject?.tasksCount ?? 0,
        },
        payload: {
          projectId: targetProjectId,
          tasks: [
            {
              title: `[Validasi] Cek spesifikasi & batasan teknis ${ctxTitle}`,
              description: `Breakdown awal dari prompt AI: ${input.prompt}`,
              priority: "high",
              status: "todo",
              estimatedMinutes: 45,
              isNextAction: true,
            },
            {
              title: `[Prototipe] Rakit & uji fungsional inti ${ctxTitle}`,
              description: "Lakukan pengukuran bench sebelum integrasi casing final.",
              priority: "medium",
              status: "backlog",
              estimatedMinutes: 120,
              isNextAction: false,
            },
            {
              title: `[Dokumentasi] Catat temuan & wiring final ke Knowledge Library`,
              description: "Pastikan pinout, revisi, dan lesson learned tersimpan.",
              priority: "medium",
              status: "backlog",
              estimatedMinutes: 30,
              isNextAction: false,
            },
          ],
        },
        modelUsed: ollamaSummary ? "ollama-local" : input.preferredModel || "goo-copilot-hybrid",
      };
    }

    case "bom_assistant": {
      const targetProjectId =
        input.contextType === "project" || input.contextType === "bom"
          ? input.contextId || null
          : null;
      return {
        title: `Draft Estimasi Tambahan BOM untuk ${ctxTitle}`,
        rationale:
          ollamaSummary ||
          `Menyarankan komponen proteksi, konektor, dan material cetak pendukung agar estimasi BOM '${ctxTitle}' lebih realistis dan siap difabrikasi.`,
        assumptions: [
          "Harga satuan dihitung sebagai estimasi awal IDR sebelum sinkronisasi toko / GooFlow.",
          "Kuantitas aktual dapat dicatat terpisah saat perakitan berlangsung.",
        ],
        sources: [
          ...internalSources,
          {
            title: "Estimasi Pasar Komponen Elektronika Lokal (ID)",
            kind: "estimate",
            retrievedAt: nowIso,
            keyFinding: "Harga fuse holder, heatsink, dan PETG estimasi rata-rata toko komponen Indonesia.",
          },
        ],
        proposedAction: "create_bom_items",
        beforeData: { projectId: targetProjectId, bomFocus: ctxTitle },
        payload: {
          projectId: targetProjectId,
          items: [
            {
              customName: "Fuse Holder + Sekring Pengaman 10A",
              unit: "pcs",
              requiredQty: 1,
              estimatedUnitPrice: 8500,
              notes: "Rekomendasi safety protection AI BOM Assistant.",
            },
            {
              customName: "Thermal Pad / Heatsink Tambahan 20x20mm",
              unit: "pcs",
              requiredQty: 2,
              estimatedUnitPrice: 6000,
              notes: "Antisipasi kenaikan suhu pada beban kontinu.",
            },
            {
              customName: "Sekrup M3x10 Stainless Steel Socket Cap",
              unit: "pcs",
              requiredQty: 8,
              estimatedUnitPrice: 700,
              notes: "Pasangan dengan M3 brass heat-set insert.",
            },
          ],
        },
        modelUsed: ollamaSummary ? "ollama-local" : input.preferredModel || "goo-copilot-hybrid",
      };
    }

    case "content_assistant": {
      const targetProjectId =
        input.contextType === "project" ? input.contextId || null : null;
      return {
        title: `Draft Content Brief & Hook: ${ctxTitle}`,
        rationale:
          ollamaSummary ||
          `Mengubah progres engineering '${ctxTitle}' menjadi konsep konten edukatif dengan hook teknis yang kuat dan shot list siap rekam.`,
        assumptions: [
          "Format utama disarankan YouTube Long Form / Reels yang menyoroti problem -> build -> proof test.",
        ],
        sources: [
          ...internalSources,
          {
            title: "GooForge Content Architecture",
            kind: "fact",
            retrievedAt: nowIso,
            keyFinding: "Konten terbaik lahir dari masalah nyata dan hasil eksperimen proyek aktif.",
          },
        ],
        proposedAction: "create_content_brief",
        beforeData: { projectTitle: ctxTitle },
        payload: {
          projectId: targetProjectId,
          title: `Behind the Build: ${ctxTitle}`,
          objective: `Mendokumentasikan tantangan teknis dan solusi praktis di balik ${ctxTitle}.`,
          targetAudience: "Maker, engineer embedded, dan antusias 3D printing",
          angle: "Engineering teardown + validasi eksperimen nyata tanpa gimmick",
          hook: `Banyak yang gagal saat bikin ${ctxTitle} karena satu detail ini — ini cara mengujinya!`,
          script: `[00:00 HOOK] Tunjukkan unit prototipe menyala & sebut masalah utamanya.\n[00:20 DESIGN] Jelaskan pilihan komponen dan enclosure 3D.\n[01:10 TEST] Tunjukkan angka hasil uji dari Experiments.\n[02:00 CTA] Ajak diskusi varian modifikasi di komentar.`,
          platform: "youtube",
          format: "YouTube Long Form",
          shotList: [
            { id: "ai_s1", scene: "Hook Close-Up", visual: "Unit menyala di meja lab", audio: "Voiceover hook", durationSec: 10, done: false },
            { id: "ai_s2", scene: "Wiring / Assembly", visual: "Top-down proses perakitan", audio: "Penjelasan blok diagram", durationSec: 30, done: false },
          ],
        },
        modelUsed: ollamaSummary ? "ollama-local" : input.preferredModel || "goo-copilot-hybrid",
      };
    }

    case "technical_assistant": {
      return {
        title: `Draft Rencana Eksperimen Validasi: ${ctxTitle}`,
        rationale:
          ollamaSummary ||
          `Merumuskan hipotesis terukur dan variabel uji untuk memitigasi risiko teknis pada '${ctxTitle}'.`,
        assumptions: [
          "Pengukuran dilakukan pada suhu ruang lab (~27–30°C) menggunakan multimeter / beban uji standar.",
        ],
        sources: [
          ...internalSources,
          {
            title: "Engineering Bench Validation Guidelines",
            kind: "estimate",
            retrievedAt: nowIso,
            keyFinding: "Pengujian stress minimal 30 menit efektif mengungkap drift thermal awal.",
          },
        ],
        proposedAction: "create_experiment",
        beforeData: { contextType: input.contextType, target: ctxTitle },
        payload: {
          projectId: input.contextType === "project" ? input.contextId || null : null,
          ideaId: input.contextType === "idea" ? input.contextId || null : null,
          title: `Validasi Teknis: ${ctxTitle}`,
          hypothesis: `Konfigurasi saat ini memenuhi target keandalan dan efisiensi tanpa overheating pada siklus kerja penuh.`,
          setupNotes: `Diinisiasi dari pertanyaan Copilot: "${input.prompt}"`,
          expectedOutcome: "Suhu kerja < 70°C, deviasi tegangan < 2%, dan tidak ada kegagalan mekanis.",
          variables: [
            { key: "Durasi Uji", value: "30", unit: "menit" },
            { key: "Margin Beban", value: "80", unit: "% rated" },
          ],
        },
        modelUsed: ollamaSummary ? "ollama-local" : input.preferredModel || "goo-copilot-hybrid",
      };
    }

    case "knowledge_assistant": {
      return {
        title: `Draft Dokumentasi Teknis & Riset: ${ctxTitle}`,
        rationale:
          ollamaSummary ||
          `Menyusun ringkasan teknis terstruktur agar keputusan desain dan referensi dari '${input.prompt}' tidak hilang.`,
        assumptions: [
          "Fakta diambil dari catatan internal; angka estimasi ditandai eksplisit untuk verifikasi datasheet.",
        ],
        sources: [
          ...internalSources,
          {
            title: "Technical Research & Datasheet Check",
            url: "https://scholar.google.com",
            kind: "estimate",
            retrievedAt: nowIso,
            keyFinding: "Selalu verifikasi absolut maximum ratings pada datasheet pabrikan sebelum penyambungan daya.",
          },
        ],
        proposedAction: "create_knowledge_doc",
        beforeData: { docCountIncrement: "+1" },
        payload: {
          projectId: input.contextType === "project" ? input.contextId || null : null,
          scope: input.contextType === "project" ? "project" : "reusable",
          docType: "research",
          title: `Research Note: ${input.prompt.slice(0, 80)}`,
          summary: `Catatan analisis AI Copilot terkait ${ctxTitle}.`,
          content:
            ollamaSummary ||
            `## Ringkasan Analisis\nTopik: **${input.prompt}**\n\n### Fakta & Prinsip Utama\n- Pastikan margin arus komponen minimal 1.5x beban puncak.\n- Pisahkan ground sinyal sensitif (I2S/Analog) dari jalur switching arus tinggi.\n\n### Estimasi & Batasan\n- Nilai toleransi mekanis cetak 3D disarankan mulai dari \`0.20mm - 0.25mm\` untuk fitment PETG.\n- Cek ulang dimensi aktual komponen dengan kaliper sebelum final export STL.`,
          tags: ["ai-research", "engineering-note"],
        },
        modelUsed: ollamaSummary ? "ollama-local" : input.preferredModel || "goo-copilot-hybrid",
      };
    }

    case "review_assistant": {
      return {
        title: `Review Risiko & Kesiapan Eksekusi: ${ctxTitle}`,
        rationale:
          ollamaSummary ||
          `Melakukan tinjauan menyeluruh pada kesiapan desain, potensi titik gagal (failure mode), serta rekomendasi hubungan antarobjek.`,
        assumptions: [
          "Penilaian mencakup kelengkapan Next Action, risiko material, dan dokumentasi.",
        ],
        sources: [
          ...internalSources,
          {
            title: "GooForge Pre-Execution Readiness Checklist",
            kind: "fact",
            retrievedAt: nowIso,
            keyFinding: "Ide siap dikonversi saat Problem, Solution, Minimal Risk, dan Effort jelas.",
          },
        ],
        proposedAction:
          input.contextType === "graph" ? "suggest_graph_links" : "advisory_only",
        beforeData: { contextType: input.contextType, target: ctxTitle },
        payload:
          input.contextType === "graph"
            ? {
                newNodeLabel: `Safety Review: ${ctxTitle}`,
                newNodeType: "reference",
                relationType: "references",
                notes: "Node referensi hasil review arsitektur oleh AI Copilot.",
              }
            : {
                checklistRecommendations: [
                  "Pastikan ada 1 Next Action non-done yang langsung bisa dikerjakan hari ini.",
                  "Dokumentasikan alasan perubahan penting pada Knowledge Library.",
                  "Rekam minimal 1 eksperimen validasi untuk poin risiko terbesar.",
                ],
              },
        modelUsed: ollamaSummary ? "ollama-local" : input.preferredModel || "goo-copilot-hybrid",
      };
    }

    case "idea_assistant":
    default: {
      const targetIdeaId =
        input.contextType === "idea" ? input.contextId || null : null;
      return {
        title: `Pengembangan Ide & Identifikasi Risiko: ${ctxTitle}`,
        rationale:
          ollamaSummary ||
          `Memperkuat problem statement, usulan solusi teknis, fitur inti, dan mitigasi risiko agar '${ctxTitle}' siap diprioritaskan atau dikonversi ke Proyek.`,
        assumptions: [
          "Rekomendasi pengembangan menjaga konteks asli rawInput tetap utuh.",
        ],
        sources: [
          ...internalSources,
          {
            title: "GooForge Idea Maturation Model",
            kind: "fact",
            retrievedAt: nowIso,
            keyFinding: "Pemisahan masalah, solusi, fitur, dan risiko mempercepat konversi ide menjadi proyek.",
          },
        ],
        proposedAction: targetIdeaId ? "update_idea" : "advisory_only",
        beforeData: input.contextObject
          ? {
              status: input.contextObject.status,
              problemStatement: input.contextObject.problemStatement,
              proposedSolution: input.contextObject.proposedSolution,
            }
          : null,
        payload: targetIdeaId
          ? {
              ideaId: targetIdeaId,
              status:
                input.contextObject?.status === "inbox"
                  ? "developing"
                  : input.contextObject?.status || "developing",
              problemStatement:
                input.contextObject?.problemStatement ||
                `Kebutuhan solusi praktis untuk ${ctxTitle} yang terukur dan mudah dirawat.`,
              proposedSolution:
                input.contextObject?.proposedSolution ||
                `Bangun prototipe modular berbasis komponen standar + enclosure 3D print dengan dokumentasi BOM terstruktur.`,
              features: [
                ...(Array.isArray(input.contextObject?.features)
                  ? input.contextObject.features
                  : []),
                "Desain modular mudah servis",
                "Proteksi dasar / fail-safe check",
              ],
              risks: [
                ...(Array.isArray(input.contextObject?.risks)
                  ? input.contextObject.risks
                  : []),
                "Toleransi part cetak 3D butuh kalibrasi awal",
              ],
            }
          : {
              suggestions: [
                "Definisikan Problem Statement spesifik dalam 1-2 kalimat.",
                "Tambahkan 2 risiko teknis paling mungkin terjadi sebelum membeli komponen.",
              ],
            },
        modelUsed: ollamaSummary ? "ollama-local" : input.preferredModel || "goo-copilot-hybrid",
      };
    }
  }
}
