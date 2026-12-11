import Anthropic from "@anthropic-ai/sdk";
import { guard, safeError, extractText, safeJson } from "../../../lib/apiGuard";
import { NextRequest, NextResponse } from "next/server";
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
// Caps the prompt size per request: the endpoint is public and every call spends the API key.
const MAX_CONTENT_CHARS = 20_000;
export async function POST(req: NextRequest) {
  const _guard = guard(req);
  if (_guard) return _guard;
  const body = await req.json().catch(() => null);
  const { content, contentType, roles } = body ?? {};
  if (typeof content !== "string" || !content.trim()) return NextResponse.json({ error: "Content required" }, { status: 400 });
  if (content.length > MAX_CONTENT_CHARS) return NextResponse.json({ error: "Content too long" }, { status: 413 });
  if (!Array.isArray(roles) || roles.length < 1 || roles.length > 10 || !roles.every((r) => typeof r === "string" && r.length <= 100))
    return NextResponse.json({ error: "Roles required" }, { status: 400 });
  if (contentType !== undefined && (typeof contentType !== "string" || contentType.length > 100))
    return NextResponse.json({ error: "Invalid contentType" }, { status: 400 });
  const prompt = `You are TeamLens AI, a role-based review panel. Use expert ROLES (not real people) to pressure-test the following ${contentType || "plan"}. Surface risks, assumptions, missing info, and disagreement.
Roles on the panel: ${(roles as string[]).join(", ")}
Content:
${content}
Return JSON: { "reviews": [{ "role": "string", "verdict": "approve|concerns|block", "points": ["string"], "risks": ["string"] }], "consensus": "string", "blindSpots": ["string"], "decision": "string", "summary": "string" }
Return ONLY valid JSON.`;
  try {
    const msg = await client.messages.create({ model: "claude-sonnet-4-6", max_tokens: 2000, messages: [{ role: "user", content: prompt }] });
    return NextResponse.json(safeJson(extractText(msg)));
  } catch (e) { return safeError(e); }
}
