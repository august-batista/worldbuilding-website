import { auth } from "@/lib/auth";

export default async function DashboardPage() {
  const session = await auth();
  const isGM = (session?.user as { role?: string } | undefined)?.role === "GM";

  return (
    <div className="p-8 max-w-2xl">
      <h1 className="text-2xl font-bold mb-2">
        Welcome{session?.user?.name ? `, ${session.user.name}` : ""}
      </h1>
      <p className="text-muted-foreground mb-6">
        {isGM
          ? "Select a page from the sidebar to edit, or create a new one."
          : "Select a page from the sidebar to read."}
      </p>
      {isGM && (
        <div className="rounded-lg border p-4 text-sm text-muted-foreground">
          <p className="font-medium text-foreground mb-1">Getting started</p>
          <ul className="list-disc pl-4 space-y-1">
            <li>Create pages using the + button in the sidebar</li>
            <li>Set page types (NPC, Location, Lore, etc.)</li>
            <li>Add sections with different visibility levels</li>
            <li>Generate invite codes in Settings to add players</li>
          </ul>
        </div>
      )}
    </div>
  );
}
