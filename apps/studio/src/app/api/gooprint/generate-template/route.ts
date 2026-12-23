import { NextRequest, NextResponse } from "next/server";
import { getUserAccess, isAnonymous } from "@/lib/access-guard";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const access = await getUserAccess(req);
    if (isAnonymous(access) || access.isDemo) {
      return NextResponse.json({ success: false, error: "Silakan login sebagai pemilik/admin." }, { status: 403 });
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        { success: false, error: "GEMINI_API_KEY belum diset di environment variable." },
        { status: 500 }
      );
    }

    const body = await req.json();
    const topic = typeof body.topic === "string" ? body.topic.trim() : "";
    if (!topic) {
      return NextResponse.json({ success: false, error: "Topik template wajib diisi." }, { status: 400 });
    }

    const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
    const systemInstruction = `Kamu adalah ahli 3D printing praktis. Buatkan template artikel tips & settingan 3D printing dalam Bahasa Indonesia yang rapi dan mudah diedit sendiri oleh user.
Jawab HANYA JSON valid (tanpa markdown fence) dengan format:
{
  "title": string,
  "category": "Settingan" | "Bahan" | "Maintenance" | "Troubleshooting" | "Tips & Trik",
  "summary": string,
  "printer": string,
  "nozzle": string,
  "material": string,
  "slicerSettings": [{"label": string, "value": string}],
  "content": string
}`;

    const userPrompt = `Topik: ${topic}
Printer (opsional): ${body.printer || "-"}
Nozzle (opsional): ${body.nozzle || "-"}
Bahan (opsional): ${body.material || "-"}`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.4,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return NextResponse.json(
        { success: false, error: `Gemini API gagal (${res.status}): ${errText.slice(0, 250)}` },
        { status: 502 }
      );
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return NextResponse.json({ success: false, error: "Respons Gemini kosong." }, { status: 502 });
    }

    const parsed = JSON.parse(rawText);
    return NextResponse.json({ success: true, data: parsed });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
