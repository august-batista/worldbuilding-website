import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function PUT(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = session.user as { role: string };
  if (user.role !== "GM") {
    return NextResponse.json({ error: "Only the GM can reorder pages" }, { status: 403 });
  }

  const { pageId, newParentId, newSortOrder } = await req.json();

  await prisma.page.update({
    where: { id: pageId },
    data: {
      parentId: newParentId ?? null,
      sortOrder: newSortOrder,
    },
  });

  return NextResponse.json({ success: true });
}
