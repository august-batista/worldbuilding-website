import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import crypto from "crypto";

export async function POST() {
  const session = await auth();
  if (!session?.user || (session.user as { role: string }).role !== "GM") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const code = crypto.randomBytes(4).toString("hex").toUpperCase();

  const invite = await prisma.inviteCode.create({
    data: {
      code,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
    },
  });

  return NextResponse.json({ code: invite.code, id: invite.id });
}

export async function GET() {
  const session = await auth();
  if (!session?.user || (session.user as { role: string }).role !== "GM") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const invites = await prisma.inviteCode.findMany({
    include: {
      usedBy: { select: { name: true, email: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(invites);
}
