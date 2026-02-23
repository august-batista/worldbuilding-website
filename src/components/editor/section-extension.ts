import { Node, mergeAttributes } from "@tiptap/core";
import { Selection, TextSelection } from "@tiptap/pm/state";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { SectionNodeView } from "./SectionNodeView";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    section: {
      addSection: () => ReturnType;
      deleteSection: () => ReturnType;
    };
  }
}

export const SectionExtension = Node.create({
  name: "section",
  // Not in "block" group — it's a separate top-level node alongside blocks
  group: "section",
  // Allow blocks AND nested sections inside
  content: "(block | section)+",
  defining: true,
  isolating: false,

  addAttributes() {
    return {
      sectionId: { default: null },
      visibility: { default: "GM_ONLY" },
      playerIds: { default: [] },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="section"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-type": "section" }),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(SectionNodeView);
  },

  addCommands() {
    return {
      addSection:
        () =>
        ({ state, dispatch }) => {
          if (!dispatch) return true;
          const { $from } = state.selection;

          // Find the nearest section or top-level position
          // If inside a section, insert a nested section after the current block within it
          // If at top-level, insert after the current top-level node
          let insertPos: number;

          // Find the closest ancestor that can hold a section (doc or section)
          let containerDepth = 0; // default to doc level
          for (let d = $from.depth; d > 0; d--) {
            if ($from.node(d).type.name === "section") {
              containerDepth = d;
              break;
            }
          }

          // Find the block we're in that's a direct child of our container
          const childDepth = containerDepth + 1;
          if ($from.depth >= childDepth) {
            insertPos = $from.after(childDepth);
          } else {
            insertPos = $from.after(containerDepth) || state.doc.content.size;
          }

          const sectionNode = state.schema.nodes.section.create(
            { visibility: "GM_ONLY", playerIds: [] },
            [state.schema.nodes.paragraph.create()]
          );

          const tr = state.tr.insert(insertPos, sectionNode);
          const resolvedPos = tr.doc.resolve(insertPos + 2);
          tr.setSelection(Selection.near(resolvedPos));
          dispatch(tr);
          return true;
        },
      deleteSection:
        () =>
        ({ state, dispatch }) => {
          const { $from } = state.selection;
          for (let depth = $from.depth; depth > 0; depth--) {
            const node = $from.node(depth);
            if (node.type.name === "section") {
              if (dispatch) {
                const start = $from.before(depth);
                const end = $from.after(depth);
                dispatch(state.tr.delete(start, end));
              }
              return true;
            }
          }
          return false;
        },
    };
  },

  addKeyboardShortcuts() {
    return {
      // Enter on empty paragraph at end of section: exit section, create paragraph after it
      Enter: ({ editor }) => {
        const { state } = editor;
        const { $from, empty } = state.selection;

        if (!empty) return false;

        const currentNode = $from.parent;
        if (currentNode.type.name !== "paragraph" || currentNode.textContent !== "") {
          return false;
        }

        // Find the section depth
        let sectionDepth = -1;
        for (let d = $from.depth; d > 0; d--) {
          if ($from.node(d).type.name === "section") {
            sectionDepth = d;
            break;
          }
        }
        if (sectionDepth < 0) return false;

        const section = $from.node(sectionDepth);
        const indexInSection = $from.index(sectionDepth);
        // Only trigger if at the last child and there's more than 1 child
        if (indexInSection !== section.childCount - 1 || section.childCount < 2) {
          return false;
        }

        // Delete the empty paragraph and insert a regular paragraph AFTER the section
        const paragraphStart = $from.before($from.depth);
        const paragraphEnd = $from.after($from.depth);
        const sectionEnd = $from.after(sectionDepth);

        const tr = state.tr;
        tr.delete(paragraphStart, paragraphEnd);
        const newPos = sectionEnd - (paragraphEnd - paragraphStart);
        tr.insert(newPos, state.schema.nodes.paragraph.create());
        const resolvedPos = tr.doc.resolve(newPos + 1);
        tr.setSelection(Selection.near(resolvedPos));
        editor.view.dispatch(tr);
        return true;
      },

      // Arrow up at the very start of the doc: if first node is a section, insert paragraph before it
      ArrowUp: ({ editor }) => {
        const { state } = editor;
        const { $from, empty } = state.selection;

        if (!empty) return false;

        // Check if cursor is at the very beginning of the document
        const docStart = 0;
        const firstChild = state.doc.firstChild;

        if (!firstChild || firstChild.type.name !== "section") return false;

        // Check if cursor is at the start of the first section
        // The first section starts at pos 0, its first content starts at pos 1
        // The cursor could be at pos 2 (inside the section's first paragraph)
        const firstSectionStart = 0;
        const firstSectionContentStart = firstSectionStart + 1; // inside section wrapper

        // Are we in the first section, at the start?
        let inFirstSection = false;
        for (let d = $from.depth; d > 0; d--) {
          if ($from.node(d).type.name === "section" && $from.before(d) === firstSectionStart) {
            inFirstSection = true;
            break;
          }
        }

        if (!inFirstSection) return false;

        // Check cursor is at start of the first block in the section
        // $from.parentOffset tells us offset within the paragraph
        if ($from.parentOffset !== 0) return false;

        // Check we're in the first block of the section
        const sectionDepth = (() => {
          for (let d = $from.depth; d > 0; d--) {
            if ($from.node(d).type.name === "section") return d;
          }
          return -1;
        })();
        if (sectionDepth < 0) return false;
        if ($from.index(sectionDepth) !== 0) return false;

        // Insert a paragraph before the first section
        const tr = state.tr.insert(0, state.schema.nodes.paragraph.create());
        tr.setSelection(TextSelection.create(tr.doc, 1));
        editor.view.dispatch(tr);
        return true;
      },

      // Also handle ArrowLeft at the very start (same behavior)
      ArrowLeft: ({ editor }) => {
        const { state } = editor;
        const { $from, empty } = state.selection;

        if (!empty) return false;

        const firstChild = state.doc.firstChild;
        if (!firstChild || firstChild.type.name !== "section") return false;

        const firstSectionStart = 0;

        let inFirstSection = false;
        for (let d = $from.depth; d > 0; d--) {
          if ($from.node(d).type.name === "section" && $from.before(d) === firstSectionStart) {
            inFirstSection = true;
            break;
          }
        }

        if (!inFirstSection) return false;
        if ($from.parentOffset !== 0) return false;

        const sectionDepth = (() => {
          for (let d = $from.depth; d > 0; d--) {
            if ($from.node(d).type.name === "section") return d;
          }
          return -1;
        })();
        if (sectionDepth < 0) return false;
        if ($from.index(sectionDepth) !== 0) return false;

        const tr = state.tr.insert(0, state.schema.nodes.paragraph.create());
        tr.setSelection(TextSelection.create(tr.doc, 1));
        editor.view.dispatch(tr);
        return true;
      },
    };
  },
});
