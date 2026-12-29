"use client";

import type { ApiError } from "@anbase/query";
import { type InfiniteData, type QueryKey, useInfiniteQuery } from "@tanstack/react-query";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import type { ContractResponse } from "@/lib/contract-fetch";
import { unwrapPort, useApiMutation, useApiQuery } from "@/lib/query";
import {
  type AddProjectSpaceInput,
  type CaptureTaskInput,
  type CreateLabelInput,
  type CreateMilestoneInput,
  type CreateProjectInput,
  type CreateStatusInput,
  type CreateViewInput,
  type DeleteLabelInput,
  type DeleteMilestoneInput,
  type DeleteStatusInput,
  type ListTasksInput,
  type NewTaskInput,
  type RemoveProjectSpaceInput,
  type RunViewInput,
  type SummarizeInput,
  type TaskLinkInput,
  type TaskRows,
  type UpdateAreaInput,
  type UpdateLabelInput,
  type UpdateMilestoneInput,
  type UpdateProjectInput,
  type UpdateStatusInput,
  type UpdateTasksInput,
  type UpdateViewInput,
  type WorkApi,
  type WorkImportInput,
  workApi,
} from "./api";
import { WORK_READS, type WorkRead, workKeys, workReadKey } from "./keys";

type Read<T> = (api: WorkApi) => Promise<ContractResponse<T>>;

function useWorkRead<T>(read: WorkRead, args: unknown, fetch: Read<T>, enabled = true) {
  const { workspace } = useWorkspace();
  return useApiQuery<T>({
    queryKey: workReadKey(workspace.id, read, args),
    queryFn: () => fetch(workApi(workspace.id)),
    enabled,
  });
}

export const useAreas = () => useWorkRead(WORK_READS.areas, null, (api) => api.areas());
export const useProjects = () => useWorkRead(WORK_READS.projects, null, (api) => api.projects());
export const useMilestones = (project?: string) =>
  useWorkRead(WORK_READS.milestones, project ?? null, (api) => api.milestones(project));
export const useViews = () => useWorkRead(WORK_READS.views, null, (api) => api.views());
export const useTask = (key: string) => useWorkRead(WORK_READS.task, key, (api) => api.task(key));
export const useTaskSearch = (text: string) =>
  useWorkRead(WORK_READS.search, text, (api) => api.search(text), text.trim() !== "");
export const useTaskSummary = (input: SummarizeInput) =>
  useWorkRead(WORK_READS.summary, input, (api) => api.summarize(input));

type Cursor = string | undefined;
type RowsPage = Pick<TaskRows, "columns" | "rows" | "total" | "next">;

function useWorkPages<P extends RowsPage>(
  read: WorkRead,
  args: unknown,
  fetch: (api: WorkApi, cursor: Cursor) => Promise<ContractResponse<P>>,
) {
  const { workspace } = useWorkspace();
  return useInfiniteQuery<P, ApiError, InfiniteData<P>, QueryKey, Cursor>({
    queryKey: workReadKey(workspace.id, read, args),
    initialPageParam: undefined,
    queryFn: async ({ pageParam }) =>
      unwrapPort.unwrap<P>(await fetch(workApi(workspace.id), pageParam)),
    getNextPageParam: (page) => page.next ?? undefined,
  });
}

export const useTaskPages = (input: Omit<ListTasksInput, "cursor">) =>
  useWorkPages(WORK_READS.tasks, input, (api, cursor) => api.tasks({ ...input, cursor }));
export const useViewPages = (input: Omit<RunViewInput, "cursor">) =>
  useWorkPages(WORK_READS.view, input, (api, cursor) => api.runView({ ...input, cursor }));

// A write can change what several reads show (a status rename moves rows, counts and boards),
// so every write refreshes whichever Work reads are on screen.
function useWorkWrite<T, V>(write: (api: WorkApi, variables: V) => Promise<ContractResponse<T>>) {
  const { workspace } = useWorkspace();
  return useApiMutation<T, V>({
    mutationFn: (variables) => write(workApi(workspace.id), variables),
    invalidateKeys: [workKeys.all],
  });
}

export const useCreateArea = () => useWorkWrite((api, name: string) => api.createArea(name));
export const useUpdateArea = () =>
  useWorkWrite((api, input: UpdateAreaInput) => api.updateArea(input));
export const useDeleteArea = () => useWorkWrite((api, area: string) => api.deleteArea(area));
export const useCreateProject = () =>
  useWorkWrite((api, input: CreateProjectInput) => api.createProject(input));
export const useUpdateProject = () =>
  useWorkWrite((api, input: UpdateProjectInput) => api.updateProject(input));
export const useAddProjectSpace = () =>
  useWorkWrite((api, input: AddProjectSpaceInput) => api.addProjectSpace(input));
export const useRemoveProjectSpace = () =>
  useWorkWrite((api, input: RemoveProjectSpaceInput) => api.removeProjectSpace(input));
export const useDeleteProject = () =>
  useWorkWrite((api, project: string) => api.deleteProject(project));
export const useCreateStatus = () =>
  useWorkWrite((api, input: CreateStatusInput) => api.createStatus(input));
export const useUpdateStatus = () =>
  useWorkWrite((api, input: UpdateStatusInput) => api.updateStatus(input));
export const useDeleteStatus = () =>
  useWorkWrite((api, input: DeleteStatusInput) => api.deleteStatus(input));
export const useCreateLabel = () =>
  useWorkWrite((api, input: CreateLabelInput) => api.createLabel(input));
export const useUpdateLabel = () =>
  useWorkWrite((api, input: UpdateLabelInput) => api.updateLabel(input));
export const useDeleteLabel = () =>
  useWorkWrite((api, input: DeleteLabelInput) => api.deleteLabel(input));
export const useCreateMilestone = () =>
  useWorkWrite((api, input: CreateMilestoneInput) => api.createMilestone(input));
export const useUpdateMilestone = () =>
  useWorkWrite((api, input: UpdateMilestoneInput) => api.updateMilestone(input));
export const useDeleteMilestone = () =>
  useWorkWrite((api, input: DeleteMilestoneInput) => api.deleteMilestone(input));
export const useCreateView = () =>
  useWorkWrite((api, input: CreateViewInput) => api.createView(input));
export const useUpdateView = () =>
  useWorkWrite((api, input: UpdateViewInput) => api.updateView(input));
export const useDeleteView = () => useWorkWrite((api, view: string) => api.deleteView(view));
export const useCreateTasks = () =>
  useWorkWrite((api, tasks: readonly NewTaskInput[]) => api.createTasks(tasks));
export const useUpdateTasks = () =>
  useWorkWrite((api, input: UpdateTasksInput) => api.updateTasks(input));
export const useDeleteTasks = () =>
  useWorkWrite((api, keys: readonly string[]) => api.deleteTasks(keys));
export const useCaptureTask = () =>
  useWorkWrite((api, input: CaptureTaskInput) => api.captureTask(input));
export const useLinkTasks = () => useWorkWrite((api, input: TaskLinkInput) => api.linkTasks(input));
export const useUnlinkTasks = () =>
  useWorkWrite((api, input: TaskLinkInput) => api.unlinkTasks(input));
export const useImportWork = () =>
  useWorkWrite((api, input: WorkImportInput) => api.importAll(input));
