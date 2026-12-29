import { TaskItem, TaskList } from "@tiptap/extension-list";
import { ListChecks } from "lucide-react";
import { type BlockDefinition, SLASH_ACTIONS } from "../block-definition";

export const taskListBlock: BlockDefinition = {
  type: "taskList",
  extensions: () => [TaskList, TaskItem.configure({ nested: true })],
  slash: [
    {
      id: "taskList",
      action: SLASH_ACTIONS.insert,
      icon: ListChecks,
      keywords: ["todo", "checklist", "task", "checkbox"],
      insert: (chain) => chain.toggleTaskList(),
    },
  ],
};
