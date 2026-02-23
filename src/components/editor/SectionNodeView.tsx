"use client";

import { NodeViewWrapper, NodeViewContent } from "@tiptap/react";
import type { NodeViewProps } from "@tiptap/react";
import { Badge } from "@/components/ui/badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { Eye, EyeOff, Users, User, Trash2 } from "lucide-react";
import { useState, useEffect } from "react";

const VISIBILITY_CONFIG = {
  GM_ONLY: {
    label: "GM Only",
    color: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
    border: "border-l-red-400",
    icon: EyeOff,
  },
  PARTY: {
    label: "Party",
    color: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
    border: "border-l-blue-400",
    icon: Users,
  },
  SPECIFIC_PLAYERS: {
    label: "Specific",
    color: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
    border: "border-l-green-400",
    icon: User,
  },
} as const;

type Visibility = keyof typeof VISIBILITY_CONFIG;

export function SectionNodeView({ node, updateAttributes, editor }: NodeViewProps) {
  const visibility = (node.attrs.visibility || "GM_ONLY") as Visibility;
  const playerIds = (node.attrs.playerIds || []) as string[];
  const config = VISIBILITY_CONFIG[visibility];
  const isEditable = editor.isEditable;
  const [players, setPlayers] = useState<{ id: string; name: string }[]>([]);

  // Check if this is the only section (can't delete the last one)
  const parentNode = editor.state.doc;
  const sectionCount = parentNode.childCount;
  const canDelete = sectionCount > 1;

  useEffect(() => {
    if (isEditable) {
      fetch("/api/users")
        .then((r) => (r.ok ? r.json() : []))
        .then(setPlayers)
        .catch(() => {});
    }
  }, [isEditable]);

  const handleDelete = () => {
    // Find this section's position and delete it
    const { state, view } = editor;
    const { doc } = state;
    let found = false;

    doc.forEach((child, offset) => {
      if (found) return;
      if (child === node) {
        const tr = state.tr.delete(offset, offset + child.nodeSize);
        view.dispatch(tr);
        found = true;
      }
    });
  };

  return (
    <NodeViewWrapper
      className={cn(
        "section-block group relative border-l-4 rounded-r-md my-3 pl-3",
        config.border
      )}
    >
      {isEditable && (
        <div contentEditable={false} className="flex items-center gap-1 mb-1 select-none">
          <Popover>
            <PopoverTrigger asChild>
              <button className="inline-flex items-center gap-1 cursor-pointer">
                <Badge
                  variant="secondary"
                  className={cn("text-xs px-1.5 py-0 h-5", config.color)}
                >
                  <config.icon className="h-3 w-3 mr-1" />
                  {config.label}
                </Badge>
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-64" align="start">
              <div className="space-y-3">
                <Label className="text-sm font-medium">Section Visibility</Label>
                <div className="space-y-1">
                  {(Object.entries(VISIBILITY_CONFIG) as [Visibility, typeof config][]).map(
                    ([key, cfg]) => (
                      <Button
                        key={key}
                        variant={visibility === key ? "secondary" : "ghost"}
                        size="sm"
                        className="w-full justify-start gap-2"
                        onClick={() => {
                          updateAttributes({ visibility: key });
                          if (key !== "SPECIFIC_PLAYERS") {
                            updateAttributes({ playerIds: [] });
                          }
                        }}
                      >
                        <cfg.icon className="h-3.5 w-3.5" />
                        {cfg.label}
                      </Button>
                    )
                  )}
                </div>
                {visibility === "SPECIFIC_PLAYERS" && (
                  <div className="space-y-1">
                    <Label className="text-xs">Select players:</Label>
                    {players.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        No players registered yet
                      </p>
                    ) : (
                      players.map((p) => (
                        <label
                          key={p.id}
                          className="flex items-center gap-2 text-sm cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={playerIds.includes(p.id)}
                            onChange={(e) => {
                              const newIds = e.target.checked
                                ? [...playerIds, p.id]
                                : playerIds.filter((id: string) => id !== p.id);
                              updateAttributes({ playerIds: newIds });
                            }}
                            className="rounded"
                          />
                          {p.name}
                        </label>
                      ))
                    )}
                  </div>
                )}
              </div>
            </PopoverContent>
          </Popover>

          {canDelete && (
            <button
              onClick={handleDelete}
              className="ml-auto opacity-0 group-hover:opacity-100 hover:opacity-100 p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-opacity"
              title="Delete section"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
        </div>
      )}
      <NodeViewContent className="section-content" />
    </NodeViewWrapper>
  );
}
