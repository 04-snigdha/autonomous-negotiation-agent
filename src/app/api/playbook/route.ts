import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const playbookPath = path.join(process.cwd(), "playbook.md");

export async function GET() {
  if (fs.existsSync(playbookPath)) {
    const content = fs.readFileSync(playbookPath, "utf-8");
    return NextResponse.json({ playbook: content });
  }
  return NextResponse.json({ playbook: "# Negotiation Playbook\n\nNo insights yet." });
}

export async function POST(req: Request) {
  const { playbook } = await req.json();
  fs.writeFileSync(playbookPath, playbook, "utf-8");
  return NextResponse.json({ success: true });
}
