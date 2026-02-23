import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ userId: string }> }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = session.user as { role: string };
  if (user.role !== "GM") {
    return NextResponse.json({ error: "Only the GM can remove players" }, { status: 403 });
  }

  const { userId } = await params;

  // Verify the target is a PLAYER (not GM)
  const targetUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });

  if (!targetUser) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  if (targetUser.role !== "PLAYER") {
    return NextResponse.json({ error: "Cannot remove the GM" }, { status: 403 });
  }

  // Delete user — cascades will remove SectionPlayerAccess entries
  await prisma.user.delete({ where: { id: userId } });

  return NextResponse.json({ success: true });
}
