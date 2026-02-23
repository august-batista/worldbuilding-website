import { Node } from "@tiptap/core";

// Custom doc allows both regular blocks AND section blocks at top level.
// Sections are opt-in visibility containers; content outside sections is GM_ONLY.
export const SectionDocument = Node.create({
  name: "doc",
  topNode: true,
  content: "(block | section)+",
});
