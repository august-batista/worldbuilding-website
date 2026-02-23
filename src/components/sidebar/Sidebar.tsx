"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useSession } from "next-auth/react";
import { useRouter, usePathname } from "next/navigation";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Plus,
  Search,
  ChevronRight,
  ChevronDown,
  FileText,
  MapPin,
  Users,
  BookOpen,
  ScrollText,
  Languages,
  Swords,
  Gem,
  HelpCircle,
  GripVertical,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { PageTreeNode } from "@/types";

const TYPE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  location: MapPin,
  npc: Users,
  faction: Swords,
  lore: BookOpen,
  session: ScrollText,
  language: Languages,
  item: Gem,
  quest: HelpCircle,
};

interface FlatItem {
  id: string;
  title: string;
  typeTag: string | null;
  parentId: string | null;
  sortOrder: number;
  depth: number;
  hasChildren: boolean;
  expanded: boolean;
}

function buildTree(pages: Omit<PageTreeNode, "children">[]): PageTreeNode[] {
  const map = new Map<string, PageTreeNode>();
  const roots: PageTreeNode[] = [];

  for (const page of pages) {
    map.set(page.id, { ...page, children: [] });
  }

  for (const page of pages) {
    const node = map.get(page.id)!;
    if (page.parentId && map.has(page.parentId)) {
      map.get(page.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }

  const sortChildren = (nodes: PageTreeNode[]) => {
    nodes.sort((a, b) => a.sortOrder - b.sortOrder);
    nodes.forEach((n) => sortChildren(n.children));
  };
  sortChildren(roots);

  return roots;
}

function flattenTree(
  nodes: PageTreeNode[],
  expandedSet: Set<string>,
  depth = 0
): FlatItem[] {
  const items: FlatItem[] = [];
  for (const node of nodes) {
    const expanded = expandedSet.has(node.id);
    items.push({
      id: node.id,
      title: node.title,
      typeTag: node.typeTag,
      parentId: node.parentId,
      sortOrder: node.sortOrder,
      depth,
      hasChildren: node.children.length > 0,
      expanded,
    });
    if (expanded && node.children.length > 0) {
      items.push(...flattenTree(node.children, expandedSet, depth + 1));
    }
  }
  return items;
}

function TreeItem({
  item,
  isActive,
  isGM,
  onNavigate,
  onToggle,
  onDragStart,
  onDragOver,
  onDrop,
  dropIndicator,
}: {
  item: FlatItem;
  isActive: boolean;
  isGM: boolean;
  onNavigate: (id: string) => void;
  onToggle: (id: string) => void;
  onDragStart: (e: React.DragEvent, id: string) => void;
  onDragOver: (e: React.DragEvent, id: string) => void;
  onDrop: (e: React.DragEvent, id: string) => void;
  dropIndicator: "above" | "inside" | "below" | null;
}) {
  const Icon = (item.typeTag && TYPE_ICONS[item.typeTag]) || FileText;

  return (
    <div className="relative">
      {dropIndicator === "above" && (
        <div className="absolute top-0 left-2 right-2 h-0.5 bg-primary rounded-full z-10" />
      )}
      {dropIndicator === "below" && (
        <div className="absolute bottom-0 left-2 right-2 h-0.5 bg-primary rounded-full z-10" />
      )}
      <button
        onClick={() => onNavigate(item.id)}
        draggable={isGM}
        onDragStart={(e) => onDragStart(e, item.id)}
        onDragOver={(e) => onDragOver(e, item.id)}
        onDrop={(e) => onDrop(e, item.id)}
        className={cn(
          "flex items-center gap-1 w-full px-2 py-1 text-sm rounded-md hover:bg-accent text-left group",
          isActive && "bg-accent font-medium",
          dropIndicator === "inside" && "ring-1 ring-primary bg-primary/5"
        )}
        style={{ paddingLeft: `${item.depth * 16 + 8}px` }}
      >
        {isGM && (
          <GripVertical className="h-3 w-3 text-muted-foreground/40 opacity-0 group-hover:opacity-100 shrink-0 cursor-grab" />
        )}
        {item.hasChildren ? (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggle(item.id);
            }}
            className="p-0.5 hover:bg-accent-foreground/10 rounded shrink-0"
          >
            {item.expanded ? (
              <ChevronDown className="h-3 w-3" />
            ) : (
              <ChevronRight className="h-3 w-3" />
            )}
          </button>
        ) : (
          <span className="w-4 shrink-0" />
        )}
        <Icon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
        <span
          className={cn(
            "truncate",
            !item.title && "text-muted-foreground italic"
          )}
        >
          {item.title || "Untitled"}
        </span>
      </button>
    </div>
  );
}

export function Sidebar() {
  const { data: session } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [tree, setTree] = useState<PageTreeNode[]>([]);
  const [expandedSet, setExpandedSet] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState<
    { id: string; title: string; snippet?: string }[] | null
  >(null);

  // Drag state
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    id: string;
    position: "above" | "inside" | "below";
  } | null>(null);

  const activePage = pathname.match(/\/pages\/(.+)/)?.[1] ?? null;
  const isGM = (session?.user as { role?: string } | undefined)?.role === "GM";

  const flatItems = flattenTree(tree, expandedSet);

  // Initially expand all nodes
  const initializedRef = useRef(false);

  const fetchPages = useCallback(async () => {
    const res = await fetch("/api/pages");
    if (res.ok) {
      const data = await res.json();
      const builtTree = buildTree(data);
      setTree(builtTree);

      // Expand all on first load
      if (!initializedRef.current) {
        const allIds = new Set<string>();
        const collectIds = (nodes: PageTreeNode[]) => {
          for (const n of nodes) {
            allIds.add(n.id);
            collectIds(n.children);
          }
        };
        collectIds(builtTree);
        setExpandedSet(allIds);
        initializedRef.current = true;
      }
    }
  }, []);

  useEffect(() => {
    fetchPages();
  }, [fetchPages]);

  useEffect(() => {
    const handler = () => fetchPages();
    window.addEventListener("thalmund:page-updated", handler);
    return () => window.removeEventListener("thalmund:page-updated", handler);
  }, [fetchPages]);

  useEffect(() => {
    if (!search.trim()) {
      setSearchResults(null);
      return;
    }
    const timeout = setTimeout(async () => {
      const res = await fetch(
        `/api/search?q=${encodeURIComponent(search.trim())}`
      );
      if (res.ok) {
        setSearchResults(await res.json());
      }
    }, 300);
    return () => clearTimeout(timeout);
  }, [search]);

  const toggleExpand = (id: string) => {
    setExpandedSet((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Drag handlers
  const handleDragStart = (e: React.DragEvent, id: string) => {
    setDragId(id);
    e.dataTransfer.effectAllowed = "move";
    // Make the drag image semi-transparent
    if (e.currentTarget instanceof HTMLElement) {
      e.dataTransfer.setDragImage(e.currentTarget, 0, 0);
    }
  };

  const handleDragOver = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    if (!dragId || dragId === targetId) {
      setDropTarget(null);
      return;
    }

    // Determine position based on cursor Y within the element
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const y = e.clientY - rect.top;
    const height = rect.height;

    let position: "above" | "inside" | "below";
    if (y < height * 0.25) {
      position = "above";
    } else if (y > height * 0.75) {
      position = "below";
    } else {
      position = "inside"; // nest as child
    }

    setDropTarget({ id: targetId, position });
  };

  const handleDrop = async (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    if (!dragId || !dropTarget || dragId === targetId) {
      setDragId(null);
      setDropTarget(null);
      return;
    }

    const targetItem = flatItems.find((i) => i.id === targetId);
    if (!targetItem) return;

    let newParentId: string | null;
    let newSortOrder: number;

    if (dropTarget.position === "inside") {
      // Nest as child of target
      newParentId = targetId;
      newSortOrder = 0;
      // Expand the target so the user sees the nested page
      setExpandedSet((prev) => new Set(prev).add(targetId));
    } else if (dropTarget.position === "above") {
      // Same parent as target, before it
      newParentId = targetItem.parentId;
      newSortOrder = Math.max(0, targetItem.sortOrder);
    } else {
      // Same parent as target, after it
      newParentId = targetItem.parentId;
      newSortOrder = targetItem.sortOrder + 1;
    }

    try {
      await fetch("/api/pages/reorder", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pageId: dragId,
          newParentId,
          newSortOrder,
        }),
      });
      await fetchPages();
    } catch {
      // Silently fail — tree will refresh
    }

    setDragId(null);
    setDropTarget(null);
  };

  const handleDragEnd = () => {
    setDragId(null);
    setDropTarget(null);
  };

  async function createPage() {
    const res = await fetch("/api/pages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "" }),
    });
    if (res.ok) {
      const page = await res.json();
      await fetchPages();
      router.push(`/pages/${page.id}`);
    }
  }

  return (
    <div
      className="w-64 border-r bg-card flex flex-col h-full"
      onDragEnd={handleDragEnd}
    >
      <div className="p-3 border-b space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-sm">Pages</h2>
          {isGM && (
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              onClick={createPage}
            >
              <Plus className="h-4 w-4" />
            </Button>
          )}
        </div>
        <div className="relative">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search..."
            className="h-7 pl-7 text-sm"
          />
        </div>
      </div>
      <ScrollArea className="flex-1">
        <div className="p-1">
          {searchResults ? (
            searchResults.length > 0 ? (
              searchResults.map((r) => (
                <button
                  key={r.id}
                  onClick={() => {
                    router.push(`/pages/${r.id}`);
                    setSearch("");
                  }}
                  className="flex flex-col gap-0.5 w-full px-3 py-2 text-sm rounded-md hover:bg-accent text-left"
                >
                  <span className="font-medium">{r.title || "Untitled"}</span>
                  {r.snippet && (
                    <span className="text-xs text-muted-foreground line-clamp-1">
                      {r.snippet}
                    </span>
                  )}
                </button>
              ))
            ) : (
              <p className="text-xs text-muted-foreground px-3 py-2">
                No results
              </p>
            )
          ) : flatItems.length > 0 ? (
            flatItems.map((item) => (
              <TreeItem
                key={item.id}
                item={item}
                isActive={activePage === item.id}
                isGM={isGM}
                onNavigate={(id) => router.push(`/pages/${id}`)}
                onToggle={toggleExpand}
                onDragStart={handleDragStart}
                onDragOver={handleDragOver}
                onDrop={handleDrop}
                dropIndicator={
                  dropTarget?.id === item.id ? dropTarget.position : null
                }
              />
            ))
          ) : (
            <p className="text-xs text-muted-foreground px-3 py-4 text-center">
              {isGM ? "Create your first page" : "No pages available yet"}
            </p>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
