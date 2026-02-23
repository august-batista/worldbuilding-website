import type { Role, VisibilityType } from "@prisma/client";

export type { Role, VisibilityType };

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export interface PageTreeNode {
  id: string;
  title: string;
  typeTag: string | null;
  parentId: string | null;
  sortOrder: number;
  children: PageTreeNode[];
}

export interface SectionPayload {
  id?: string;
  heading: string | null;
  content: Record<string, unknown>;
  visibility: VisibilityType;
  playerIds: string[];
  sortOrder: number;
}

export interface PageWithSections {
  id: string;
  title: string;
  typeTag: string | null;
  parentId: string | null;
  sortOrder: number;
  sections: SectionData[];
}

export interface SectionData {
  id: string;
  heading: string | null;
  content: Record<string, unknown>;
  visibility: VisibilityType;
  sortOrder: number;
  playerAccess: { userId: string }[];
}
