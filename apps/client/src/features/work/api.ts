import { createOperationClient } from "@khizana/host-sdk";
import {
  addProjectSpaceSpec,
  captureTaskSpec,
  createAreaSpec,
  createLabelSpec,
  createMilestoneSpec,
  createProjectSpec,
  createStatusSpec,
  createTasksSpec,
  createViewSpec,
  deleteAreaSpec,
  deleteLabelSpec,
  deleteMilestoneSpec,
  deleteProjectSpec,
  deleteStatusSpec,
  deleteTasksSpec,
  deleteViewSpec,
  exportWorkSpec,
  getTaskSpec,
  importWorkSpec,
  linkTasksSpec,
  listAreasSpec,
  listMilestonesSpec,
  listProjectsSpec,
  listTasksSpec,
  listViewsSpec,
  removeProjectSpaceSpec,
  runViewSpec,
  searchSpec,
  summarizeSpec,
  unlinkTasksSpec,
  updateAreaSpec,
  updateLabelSpec,
  updateMilestoneSpec,
  updateProjectSpec,
  updateStatusSpec,
  updateTasksSpec,
  updateViewSpec,
  WORK_APP_ID,
} from "@khizana/mini-app-work";
import { TASK_INCLUDES } from "@khizana/shared/work";
import type { z } from "zod";
import { fetchOperation, wrapOperation as wrap } from "@/lib/operation-fetch";

export type AreaList = z.output<typeof listAreasSpec.output>;
export type Area = AreaList["areas"][number];
export type ProjectList = z.output<typeof listProjectsSpec.output>;
export type ProjectView = ProjectList["projects"][number];
export type ProjectStatus = ProjectView["statuses"][number];
export type ProjectLabel = ProjectView["labels"][number];
export type MilestoneList = z.output<typeof listMilestonesSpec.output>;
export type MilestoneView = MilestoneList["milestones"][number];
export type ViewList = z.output<typeof listViewsSpec.output>;
export type SavedView = ViewList["views"][number];
export type TaskRows = z.output<typeof listTasksSpec.output>;
export type ViewRows = z.output<typeof runViewSpec.output>;
export type TaskRead = z.output<typeof getTaskSpec.output>;
export type TaskDetail = TaskRead["task"];
export type SearchHits = z.output<typeof searchSpec.output>;
export type TaskSummary = z.output<typeof summarizeSpec.output>;
export type WorkExport = z.output<typeof exportWorkSpec.output>;
export type WorkImportResult = z.output<typeof importWorkSpec.output>;

export type CreateProjectInput = z.input<typeof createProjectSpec.input>;
export type UpdateProjectInput = z.input<typeof updateProjectSpec.input>;
export type UpdateAreaInput = z.input<typeof updateAreaSpec.input>;
export type CreateStatusInput = z.input<typeof createStatusSpec.input>;
export type UpdateStatusInput = z.input<typeof updateStatusSpec.input>;
export type DeleteStatusInput = Omit<z.input<typeof deleteStatusSpec.input>, "confirm">;
export type AddProjectSpaceInput = z.input<typeof addProjectSpaceSpec.input>;
export type RemoveProjectSpaceInput = Omit<z.input<typeof removeProjectSpaceSpec.input>, "confirm">;
export type CreateLabelInput = z.input<typeof createLabelSpec.input>;
export type UpdateLabelInput = z.input<typeof updateLabelSpec.input>;
export type DeleteLabelInput = Omit<z.input<typeof deleteLabelSpec.input>, "confirm">;
export type CreateMilestoneInput = z.input<typeof createMilestoneSpec.input>;
export type UpdateMilestoneInput = z.input<typeof updateMilestoneSpec.input>;
export type DeleteMilestoneInput = Omit<z.input<typeof deleteMilestoneSpec.input>, "confirm">;
export type CreateViewInput = z.input<typeof createViewSpec.input>;
export type UpdateViewInput = z.input<typeof updateViewSpec.input>;
export type ListTasksInput = z.input<typeof listTasksSpec.input>;
export type RunViewInput = z.input<typeof runViewSpec.input>;
export type NewTaskInput = z.input<typeof createTasksSpec.input>["tasks"][number];
export type UpdateTasksInput = z.input<typeof updateTasksSpec.input>;
export type TaskPatch = UpdateTasksInput["patch"];
export type CaptureTaskInput = z.input<typeof captureTaskSpec.input>;
export type TaskLinkInput = z.input<typeof linkTasksSpec.input>;
export type SummarizeInput = z.input<typeof summarizeSpec.input>;
export type WorkImportInput = z.input<typeof importWorkSpec.input>;

export function workApi(workspaceId: string) {
  const call = createOperationClient(fetchOperation, workspaceId, WORK_APP_ID);
  return {
    areas: () => wrap(call(listAreasSpec, {})),
    createArea: (name: string) => wrap(call(createAreaSpec, { name })),
    updateArea: (input: UpdateAreaInput) => wrap(call(updateAreaSpec, input)),
    deleteArea: (area: string) => wrap(call(deleteAreaSpec, { area, confirm: true })),
    projects: () => wrap(call(listProjectsSpec, {})),
    createProject: (input: CreateProjectInput) => wrap(call(createProjectSpec, input)),
    updateProject: (input: UpdateProjectInput) => wrap(call(updateProjectSpec, input)),
    deleteProject: (project: string) => wrap(call(deleteProjectSpec, { project, confirm: true })),
    createStatus: (input: CreateStatusInput) => wrap(call(createStatusSpec, input)),
    updateStatus: (input: UpdateStatusInput) => wrap(call(updateStatusSpec, input)),
    deleteStatus: (input: DeleteStatusInput) =>
      wrap(call(deleteStatusSpec, { ...input, confirm: true })),
    addProjectSpace: (input: AddProjectSpaceInput) => wrap(call(addProjectSpaceSpec, input)),
    removeProjectSpace: (input: RemoveProjectSpaceInput) =>
      wrap(call(removeProjectSpaceSpec, { ...input, confirm: true })),
    createLabel: (input: CreateLabelInput) => wrap(call(createLabelSpec, input)),
    updateLabel: (input: UpdateLabelInput) => wrap(call(updateLabelSpec, input)),
    deleteLabel: (input: DeleteLabelInput) =>
      wrap(call(deleteLabelSpec, { ...input, confirm: true })),
    milestones: (project?: string) => wrap(call(listMilestonesSpec, { project })),
    createMilestone: (input: CreateMilestoneInput) => wrap(call(createMilestoneSpec, input)),
    updateMilestone: (input: UpdateMilestoneInput) => wrap(call(updateMilestoneSpec, input)),
    deleteMilestone: (input: DeleteMilestoneInput) =>
      wrap(call(deleteMilestoneSpec, { ...input, confirm: true })),
    views: () => wrap(call(listViewsSpec, {})),
    createView: (input: CreateViewInput) => wrap(call(createViewSpec, input)),
    updateView: (input: UpdateViewInput) => wrap(call(updateViewSpec, input)),
    deleteView: (view: string) => wrap(call(deleteViewSpec, { view, confirm: true })),
    runView: (input: RunViewInput) => wrap(call(runViewSpec, input)),
    tasks: (input: ListTasksInput) => wrap(call(listTasksSpec, input)),
    task: (key: string) => wrap(call(getTaskSpec, { key, include: [...TASK_INCLUDES] })),
    createTasks: (tasks: readonly NewTaskInput[]) =>
      wrap(call(createTasksSpec, { tasks: [...tasks] })),
    updateTasks: (input: UpdateTasksInput) => wrap(call(updateTasksSpec, input)),
    deleteTasks: (keys: readonly string[]) =>
      wrap(call(deleteTasksSpec, { keys: [...keys], confirm: true })),
    captureTask: (input: CaptureTaskInput) => wrap(call(captureTaskSpec, input)),
    linkTasks: (input: TaskLinkInput) => wrap(call(linkTasksSpec, input)),
    unlinkTasks: (input: TaskLinkInput) => wrap(call(unlinkTasksSpec, input)),
    summarize: (input: SummarizeInput) => wrap(call(summarizeSpec, input)),
    search: (text: string) => wrap(call(searchSpec, { text })),
    exportAll: () => wrap(call(exportWorkSpec, {})),
    importAll: (input: WorkImportInput) => wrap(call(importWorkSpec, input)),
  };
}

export type WorkApi = ReturnType<typeof workApi>;
