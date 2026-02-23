"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useSession } from "next-auth/react";
import { useParams, useRouter } from "next/navigation";
import { PageEditor } from "@/components/editor/Editor";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Trash2, Save } from "lucide-react";
import { toast } from "sonner";
import type { PageWithSections, SectionData } from "@/types";

const PAGE_TYPES = [
  { value: "location", label: "Location" },
  { value: "npc", label: "NPC" },
  { value: "faction", label: "Faction" },
  { value: "lore", label: "Lore" },
  { value: "session", label: "Session" },
  { value: "language", label: "Language" },
  { value: "item", label: "Item" },
  { value: "quest", label: "Quest" },
];

export default function PageView() {
  const params = useParams();
  const router = useRouter();
  const { data: session } = useSession();
  const [page, setPage] = useState<PageWithSections | null>(null);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [typeTag, setTypeTag] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [previewMode, setPreviewMode] = useState<string>("edit");
  const [players, setPlayers] = useState<{ id: string; name: string }[]>([]);
  const [liveSections, setLiveSections] = useState<SectionData[] | null>(null);

  // Refs to track latest values for the save callback
  const titleRef = useRef(title);
  const typeTagRef = useRef(typeTag);
  titleRef.current = title;
  typeTagRef.current = typeTag;

  const pageId = params.pageId as string;
  const isGM = (session?.user as { role?: string } | undefined)?.role === "GM";

  useEffect(() => {
    setLoading(true);
    setPreviewMode("edit");
    fetch(`/api/pages/${pageId}`)
      .then((r) => {
        if (!r.ok) throw new Error("Not found");
        return r.json();
      })
      .then((data: PageWithSections) => {
        setPage(data);
        setTitle(data.title);
        setTypeTag(data.typeTag);
      })
      .catch(() => {
        setPage(null);
      })
      .finally(() => setLoading(false));
  }, [pageId]);

  // Fetch players for preview dropdown
  useEffect(() => {
    if (isGM) {
      fetch("/api/users")
        .then((r) => (r.ok ? r.json() : []))
        .then(setPlayers)
        .catch(() => {});
    }
  }, [isGM]);

  const handleSave = useCallback(
    async (sections?: SectionData[]) => {
      // Track live sections for preview
      if (sections) {
        setLiveSections(sections);
      }

      setSaving(true);
      try {
        const body: Record<string, unknown> = {
          title: titleRef.current,
          typeTag: typeTagRef.current,
        };
        if (sections) {
          body.sections = sections.map((s) => ({
            id: s.id,
            heading: s.heading,
            content: s.content,
            visibility: s.visibility,
            playerIds: s.playerAccess.map((a) => a.userId),
            sortOrder: s.sortOrder,
          }));
        }

        const res = await fetch(`/api/pages/${pageId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });

        if (!res.ok) throw new Error("Save failed");

        // Re-fetch page to get updated sections with IDs
        const updated = await fetch(`/api/pages/${pageId}`);
        if (updated.ok) {
          const data: PageWithSections = await updated.json();
          setPage(data);
          setLiveSections(data.sections);
        }

        // Dispatch a custom event so sidebar knows to refresh
        window.dispatchEvent(new CustomEvent("thalmund:page-updated"));
        toast.success("Saved");
      } catch {
        toast.error("Failed to save");
      } finally {
        setSaving(false);
      }
    },
    [pageId]
  );

  const handleDelete = async () => {
    if (!confirm("Delete this page? Children will be moved to the parent."))
      return;

    const res = await fetch(`/api/pages/${pageId}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Page deleted");
      window.dispatchEvent(new CustomEvent("thalmund:page-updated"));
      router.push("/dashboard");
    } else {
      toast.error("Failed to delete");
    }
  };

  // Save title on blur
  const handleTitleBlur = () => {
    if (isGM && title !== page?.title) {
      handleSave();
    }
  };

  if (loading) {
    return (
      <div className="p-8">
        <div className="h-8 w-48 bg-muted animate-pulse rounded mb-4" />
        <div className="h-64 bg-muted animate-pulse rounded" />
      </div>
    );
  }

  if (!page) {
    return (
      <div className="p-8">
        <h1 className="text-xl font-semibold">Page not found</h1>
        <p className="text-muted-foreground mt-2">
          This page doesn&apos;t exist or you don&apos;t have access to it.
        </p>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-4xl">
      {/* Page header */}
      <div className="flex items-start gap-3 mb-4">
        <div className="flex-1 space-y-2">
          {isGM ? (
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={handleTitleBlur}
              className="text-2xl font-bold h-auto border-none px-0 focus-visible:ring-0 shadow-none"
              placeholder="Untitled"
            />
          ) : (
            <h1 className="text-2xl font-bold">{title || "Untitled"}</h1>
          )}
          <div className="flex items-center gap-2 flex-wrap">
            {isGM ? (
              <Select
                value={typeTag || "none"}
                onValueChange={(v) => {
                  const newTag = v === "none" ? null : v;
                  setTypeTag(newTag);
                  // Use a microtask to ensure state is updated via ref
                  setTimeout(() => handleSave(), 0);
                }}
              >
                <SelectTrigger className="w-32 h-7 text-xs">
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No type</SelectItem>
                  {PAGE_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              typeTag && (
                <span className="text-xs text-muted-foreground capitalize">
                  {typeTag}
                </span>
              )
            )}

            {/* Preview mode selector (GM only) */}
            {isGM && (
              <Select
                value={previewMode}
                onValueChange={async (mode) => {
                  if (mode !== "edit" && previewMode === "edit") {
                    await handleSave();
                  }
                  setPreviewMode(mode);
                }}
              >
                <SelectTrigger className="w-44 h-7 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="edit">Edit mode</SelectItem>
                  <SelectItem value="party">View as Party</SelectItem>
                  {players.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      View as {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            {isGM && (
              <div className="flex items-center gap-1 ml-auto">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs gap-1"
                  onClick={() => handleSave()}
                  disabled={saving}
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? "Saving..." : "Save"}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs text-destructive hover:text-destructive"
                  onClick={handleDelete}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Editor */}
      <PageEditor
        key={`${page.id}-${previewMode}`}
        sections={liveSections ?? page.sections}
        onSave={handleSave}
        onSectionsChange={setLiveSections}
        editable={isGM}
        previewMode={previewMode}
      />
    </div>
  );
}
