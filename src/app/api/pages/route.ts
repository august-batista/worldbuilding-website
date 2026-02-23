import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = session.user as { id: string; role: string };
  const isGM = user.role === "GM";

  if (isGM) {
    const pages = await prisma.page.findMany({
      select: {
        id: true,
        title: true,
        typeTag: true,
        parentId: true,
        sortOrder: true,
      },
      orderBy: { sortOrder: "asc" },
    });
    return NextResponse.json(pages);
  }

  const pages = await prisma.page.findMany({
    where: {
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
    },
    select: {
      id: true,
      title: true,
      typeTag: true,
      parentId: true,
      sortOrder: true,
    },
    orderBy: { sortOrder: "asc" },
  });

  return NextResponse.json(pages);
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = session.user as { role: string };
  if (user.role !== "GM") {
    return NextResponse.json({ error: "Only the GM can create pages" }, { status: 403 });
  }

  const { title, parentId, typeTag } = await req.json();

  const maxSort = await prisma.page.aggregate({
    where: { parentId: parentId || null },
    _max: { sortOrder: true },
  });

  const page = await prisma.page.create({
    data: {
      title: title || "",
      parentId: parentId || null,
      typeTag: typeTag || null,
      sortOrder: (maxSort._max.sortOrder ?? -1) + 1,
    },
    include: { sections: true },
  });

  return NextResponse.json(page);
}
