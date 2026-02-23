"use client";

import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import { SectionExtension } from "./section-extension";
import { SectionDocument } from "./doc-extension";
import { Toolbar } from "./Toolbar";
import { Eye } from "lucide-react";
import { useCallback, useEffect, useRef } from "react";
import type { SectionData } from "@/types";
import type { JSONContent } from "@tiptap/core";

interface EditorProps {
  sections: SectionData[];
  onSave: (sections: SectionData[]) => void;
  onSectionsChange?: (sections: SectionData[]) => void;
  editable?: boolean;
  previewMode?: "edit" | "party" | string; // string = specific player ID
}

/**
 * Convert stored sections into a Tiptap doc.
 * Each section becomes a section node. Content outside sections
 * (bare blocks) would be GM_ONLY by default, but in practice
 * we store everything as sections in the DB.
 */
function sectionsToDoc(sections: SectionData[]): JSONContent {
  if (sections.length === 0) {
    return {
      type: "doc",
      content: [{ type: "paragraph" }],
    };
  }

  const docContent: JSONContent[] = [];
  for (const section of sections.sort((a, b) => a.sortOrder - b.sortOrder)) {
    if (section.heading === "__BARE__") {
      // Bare content — restore as inline blocks (not wrapped in a section)
      const blocks = (section.content as JSONContent).content || [];
      docContent.push(...blocks);
    } else {
      docContent.push({
        type: "section",
        attrs: {
          sectionId: section.id,
          visibility: section.visibility,
          playerIds: section.playerAccess.map((a) => a.userId),
        },
        content: (section.content as JSONContent).content || [
          { type: "paragraph" },
        ],
      });
    }
  }

  return {
    type: "doc",
    content: docContent.length > 0 ? docContent : [{ type: "paragraph" }],
  };
}

/**
 * Extract sections from a Tiptap doc.
 * Section nodes map to SectionData. Bare blocks (paragraphs, headings, etc.
 * outside any section) are collected into implicit GM_ONLY sections.
 * Nested sections are stored with their full content (including sub-sections)
 * as JSON, so the structure is preserved on reload.
 */
export function docToSections(doc: JSONContent): SectionData[] {
  if (!doc.content) return [];

  const sections: SectionData[] = [];
  let bareBlocks: JSONContent[] = [];
  let sortOrder = 0;

  const flushBareBlocks = () => {
    if (bareBlocks.length === 0) return;
    const hasContent = bareBlocks.some(
      (b) => b.type !== "paragraph" || (b.content && b.content.length > 0)
    );
    if (hasContent) {
      sections.push({
        id: undefined as unknown as string,
        heading: "__BARE__",
        content: { type: "doc", content: bareBlocks },
        visibility: "PARTY",
        sortOrder: sortOrder++,
        playerAccess: [],
      });
    }
    bareBlocks = [];
  };

  for (const node of doc.content) {
    if (node.type === "section") {
      flushBareBlocks();
      // Store the section's full content including any nested sections
      sections.push({
        id: node.attrs?.sectionId || (undefined as unknown as string),
        heading: null,
        content: { type: "doc", content: node.content || [] },
        visibility: node.attrs?.visibility || "GM_ONLY",
        sortOrder: sortOrder++,
        playerAccess: (node.attrs?.playerIds || []).map((id: string) => ({
          userId: id,
        })),
      });
    } else {
      bareBlocks.push(node);
    }
  }
  flushBareBlocks();

  return sections;
}

function filterSectionsForPreview(
  sections: SectionData[],
  previewMode: string
): SectionData[] {
  if (previewMode === "party") {
    return sections.filter((s) => s.visibility === "PARTY");
  }
  // previewMode is a player ID
  return sections.filter((s) => {
    if (s.visibility === "PARTY") return true;
    if (s.visibility === "SPECIFIC_PLAYERS") {
      return s.playerAccess.some((a) => a.userId === previewMode);
    }
    return false;
  });
}

function playerSectionsToDoc(sections: SectionData[]): JSONContent {
  const blocks = sections
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .flatMap((section) => (section.content as JSONContent).content || []);

  return {
    type: "doc",
    content: blocks.length > 0 ? blocks : [{ type: "paragraph" }],
  };
}

export function PageEditor({
  sections,
  onSave,
  onSectionsChange,
  editable = true,
  previewMode = "edit",
}: EditorProps) {
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout>>(null);

  const isEditing = editable && previewMode === "edit";
  const displaySections =
    previewMode !== "edit"
      ? filterSectionsForPreview(sections, previewMode)
      : sections;

  const editor = useEditor(
    {
      extensions: [
        ...(isEditing ? [SectionDocument, SectionExtension] : []),
        StarterKit.configure({
          ...(isEditing ? { document: false } : {}),
        }),
        Placeholder.configure({
          placeholder: "Start writing...",
        }),
      ],
      content: isEditing
        ? sectionsToDoc(displaySections)
        : playerSectionsToDoc(displaySections),
      editable: isEditing,
      immediatelyRender: false,
      editorProps: {
        attributes: {
          class: "prose prose-sm max-w-none focus:outline-none min-h-[200px] p-4",
        },
      },
    },
    [previewMode]
  );

  const handleSave = useCallback(() => {
    if (!editor || !isEditing) return;
    const doc = editor.getJSON();
    const updatedSections = docToSections(doc);
    onSave(updatedSections);
  }, [editor, isEditing, onSave]);

  // Track live sections for preview mode
  useEffect(() => {
    if (!editor || !isEditing || !onSectionsChange) return;

    const handler = () => {
      const doc = editor.getJSON();
      onSectionsChange(docToSections(doc));
    };

    editor.on("update", handler);
    // Also fire immediately so parent has the initial state
    handler();
    return () => {
      editor.off("update", handler);
    };
  }, [editor, isEditing, onSectionsChange]);

  // Autosave with debounce
  useEffect(() => {
    if (!editor || !isEditing) return;

    const handler = () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = setTimeout(handleSave, 2000);
    };

    editor.on("update", handler);
    return () => {
      editor.off("update", handler);
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, [editor, isEditing, handleSave]);

  // Cmd+S manual save
  useEffect(() => {
    if (!isEditing) return;
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        handleSave();
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [isEditing, handleSave]);

  if (!editor) return null;

  if (previewMode !== "edit" && displaySections.length === 0) {
    return (
      <div className="border rounded-md p-8 text-center text-muted-foreground">
        <p>Nothing visible in this view.</p>
        <p className="text-xs mt-1">No sections match this visibility level.</p>
      </div>
    );
  }

  return (
    <div className="border rounded-md">
      {isEditing && <Toolbar editor={editor} />}
      {previewMode !== "edit" && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border-b px-3 py-1.5 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
          <Eye className="h-3.5 w-3.5" />
          Preview mode — this is what{" "}
          {previewMode === "party" ? "the party" : "this player"} would see
        </div>
      )}
      <EditorContent editor={editor} />
    </div>
  );
}
