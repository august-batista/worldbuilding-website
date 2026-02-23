import type { Role } from "@prisma/client";
import type { SectionData } from "@/types";

export function getVisibleSections(
  sections: SectionData[],
  user: { id: string; role: Role }
): SectionData[] {
  if (user.role === "GM") {
    return sections;
  }

  return sections.filter((section) => {
    if (section.visibility === "PARTY") return true;
    if (section.visibility === "SPECIFIC_PLAYERS") {
      return section.playerAccess.some(
        (access) => access.userId === user.id
      );
    }
    return false;
  });
}

export function canUserSeePage(
  sections: SectionData[],
  user: { id: string; role: Role }
): boolean {
  if (user.role === "GM") return true;
  return getVisibleSections(sections, user).length > 0;
}
