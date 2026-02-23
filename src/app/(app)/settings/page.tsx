"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Copy, Plus, Trash2, Users, Mail } from "lucide-react";

interface InviteCode {
  id: string;
  code: string;
  createdAt: string;
  expiresAt: string | null;
  usedById: string | null;
  usedBy: { name: string; email: string } | null;
}

interface Player {
  id: string;
  name: string;
  email: string;
}

export default function SettingsPage() {
  const { data: session } = useSession();
  const [invites, setInvites] = useState<InviteCode[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [generating, setGenerating] = useState(false);

  const isGM = (session?.user as { role?: string } | undefined)?.role === "GM";

  useEffect(() => {
    if (isGM) {
      fetch("/api/invite")
        .then((r) => r.json())
        .then(setInvites)
        .catch(() => {});

      fetch("/api/users")
        .then((r) => r.json())
        .then(setPlayers)
        .catch(() => {});
    }
  }, [isGM]);

  async function generateInvite() {
    setGenerating(true);
    try {
      const res = await fetch("/api/invite", { method: "POST" });
      if (!res.ok) throw new Error();
      const invite = await res.json();
      setInvites((prev) => [
        {
          ...invite,
          createdAt: new Date().toISOString(),
          usedById: null,
          usedBy: null,
        },
        ...prev,
      ]);
      toast.success(`Invite code: ${invite.code}`);
    } catch {
      toast.error("Failed to generate invite code");
    } finally {
      setGenerating(false);
    }
  }

  function copyCode(code: string) {
    navigator.clipboard.writeText(code);
    toast.success("Copied to clipboard");
  }

  async function removePlayer(playerId: string, playerName: string) {
    if (
      !confirm(
        `Remove ${playerName} from the campaign? This will revoke their access and cannot be undone.`
      )
    )
      return;

    try {
      const res = await fetch(`/api/users/${playerId}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setPlayers((prev) => prev.filter((p) => p.id !== playerId));
      toast.success(`${playerName} has been removed`);
    } catch {
      toast.error("Failed to remove player");
    }
  }

  if (!isGM) {
    return (
      <div className="p-8">
        <h1 className="text-xl font-semibold">Access Denied</h1>
        <p className="text-muted-foreground mt-2">
          Only the Game Master can access settings.
        </p>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Settings</h1>

      {/* Player Management */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Users className="h-5 w-5" />
            Players
          </CardTitle>
          <CardDescription>
            Manage players in your campaign
          </CardDescription>
        </CardHeader>
        <CardContent>
          {players.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              No players have joined yet. Generate an invite code below to get
              started.
            </p>
          ) : (
            <div className="space-y-2">
              {players.map((player) => (
                <div
                  key={player.id}
                  className="flex items-center justify-between p-3 border rounded-md"
                >
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-medium">{player.name}</span>
                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                      <Mail className="h-3 w-3" />
                      {player.email}
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs text-destructive hover:text-destructive gap-1"
                    onClick={() => removePlayer(player.id, player.name)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Invite Codes */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Invite Codes</CardTitle>
          <CardDescription>
            Generate codes to invite players to your campaign
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button
            onClick={generateInvite}
            disabled={generating}
            className="gap-1"
          >
            <Plus className="h-4 w-4" />
            {generating ? "Generating..." : "Generate Invite Code"}
          </Button>

          {invites.length > 0 && (
            <div className="space-y-2">
              {invites.map((invite) => (
                <div
                  key={invite.id}
                  className="flex items-center justify-between p-3 border rounded-md text-sm"
                >
                  <div className="flex items-center gap-2">
                    <code className="font-mono font-bold">{invite.code}</code>
                    {invite.usedBy ? (
                      <Badge variant="secondary">
                        Used by {invite.usedBy.name}
                      </Badge>
                    ) : invite.expiresAt &&
                      new Date(invite.expiresAt) < new Date() ? (
                      <Badge variant="destructive">Expired</Badge>
                    ) : (
                      <Badge variant="outline">Available</Badge>
                    )}
                  </div>
                  {!invite.usedById && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      onClick={() => copyCode(invite.code)}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
