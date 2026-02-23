import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const query = searchParams.get("q")?.trim();

  if (!query) {
    return NextResponse.json([]);
  }

  const user = session.user as { id: string; role: string };
  const isGM = user.role === "GM";

  const pages = await prisma.page.findMany({
    where: {
      title: { contains: query, mode: "insensitive" },
      ...(isGM
        ? {}
        : {
            sections: {
              some: {
                OR: [
                  { visibility: "PARTY" },
                  {
                    visibility: "SPECIFIC_PLAYERS",
                    playerAccess: { some: { userId: user.id } },
                  },
                ],
              },
            },
          }),
    },
    select: { id: true, title: true, typeTag: true },
    take: 20,
    orderBy: { updatedAt: "desc" },
  });

  return NextResponse.json(pages);
}
