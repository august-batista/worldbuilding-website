import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getVisibleSections } from "@/lib/permissions";
import type { Role, VisibilityType, Prisma } from "@prisma/client";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ pageId: string }> }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { pageId } = await params;
  const user = session.user as { id: string; role: string };

  const page = await prisma.page.findUnique({
    where: { id: pageId },
    include: {
      sections: {
        include: { playerAccess: { select: { userId: true } } },
        orderBy: { sortOrder: "asc" },
      },
    },
  });

  if (!page) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const sections = page.sections.map((s) => ({
    id: s.id,
    heading: s.heading,
    content: s.content as Record<string, unknown>,
    visibility: s.visibility,
    sortOrder: s.sortOrder,
    playerAccess: s.playerAccess,
  }));

  const visibleSections = getVisibleSections(sections, {
    id: user.id,
    role: user.role as Role,
  });

  if (user.role !== "GM" && visibleSections.length === 0) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({
    id: page.id,
    title: page.title,
    typeTag: page.typeTag,
    parentId: page.parentId,
    sortOrder: page.sortOrder,
    sections: visibleSections,
  });
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ pageId: string }> }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = session.user as { role: string };
  if (user.role !== "GM") {
    return NextResponse.json({ error: "Only the GM can edit pages" }, { status: 403 });
  }

  const { pageId } = await params;
  const { title, typeTag, sections } = await req.json();

  const page = await prisma.page.findUnique({ where: { id: pageId } });
  if (!page) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await prisma.$transaction(async (tx) => {
    await tx.page.update({
      where: { id: pageId },
      data: {
        title: title ?? page.title,
        typeTag: typeTag !== undefined ? typeTag : page.typeTag,
      },
    });

    if (sections) {
      const existingSections = await tx.section.findMany({
        where: { pageId },
        select: { id: true },
      });
      const existingIds = new Set(existingSections.map((s) => s.id));
      const incomingIds = new Set<string>();

      for (const section of sections as {
        id?: string;
        heading?: string | null;
        content: Prisma.InputJsonValue;
        visibility: VisibilityType;
        playerIds?: string[];
        sortOrder: number;
      }[]) {
        if (section.id && existingIds.has(section.id)) {
          incomingIds.add(section.id);
          await tx.section.update({
            where: { id: section.id },
            data: {
              heading: section.heading ?? null,
              content: section.content,
              visibility: section.visibility,
              sortOrder: section.sortOrder,
            },
          });

          await tx.sectionPlayerAccess.deleteMany({
            where: { sectionId: section.id },
          });
          if (
            section.visibility === "SPECIFIC_PLAYERS" &&
            section.playerIds?.length
          ) {
            await tx.sectionPlayerAccess.createMany({
              data: section.playerIds.map((userId: string) => ({
                sectionId: section.id!,
                userId,
              })),
            });
          }
        } else {
          const newSection = await tx.section.create({
            data: {
              pageId,
              heading: section.heading ?? null,
              content: section.content,
              visibility: section.visibility,
              sortOrder: section.sortOrder,
            },
          });
          if (
            section.visibility === "SPECIFIC_PLAYERS" &&
            section.playerIds?.length
          ) {
            await tx.sectionPlayerAccess.createMany({
              data: section.playerIds.map((userId: string) => ({
                sectionId: newSection.id,
                userId,
              })),
            });
          }
        }
      }

      const toDelete = [...existingIds].filter((id) => !incomingIds.has(id));
      if (toDelete.length > 0) {
        await tx.section.deleteMany({
          where: { id: { in: toDelete } },
        });
      }
    }
  });

  return NextResponse.json({ success: true });
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ pageId: string }> }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = session.user as { role: string };
  if (user.role !== "GM") {
    return NextResponse.json({ error: "Only the GM can delete pages" }, { status: 403 });
  }

  const { pageId } = await params;

  const page = await prisma.page.findUnique({
    where: { id: pageId },
    select: { parentId: true },
  });

  if (!page) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await prisma.$transaction([
    prisma.page.updateMany({
      where: { parentId: pageId },
      data: { parentId: page.parentId },
    }),
    prisma.page.delete({ where: { id: pageId } }),
  ]);

  return NextResponse.json({ success: true });
}
