"use client";

import { PROJECT_KEY_PATTERN } from "@khizana/shared/work";
import { readProjectKey, readSavedView, readTaskKey, WORK_PARAMS } from "@/features/work/params";
import { isOverlayOpen } from "@/lib/overlay-url";
import { useOverlay } from "@/lib/use-overlay";
import { FilterSheet } from "./filter-sheet";
import { FindSpotlight } from "./find-spotlight";
import { NewTaskDialog } from "./new-task-dialog";
import { ProjectFormDialog } from "./project-form-dialog";
import { TaskSheet } from "./task-sheet";
import { ViewFormDialog } from "./view-form-dialog";

function projectToEdit(params: URLSearchParams): string | null {
  const value = params.get(WORK_PARAMS.editProject);
  if (value === null || !PROJECT_KEY_PATTERN.test(value)) return null;
  return value;
}

/** The Work app's own overlays, each opened by its query parameter. */
export function WorkOverlays() {
  const task = useOverlay(WORK_PARAMS.task);
  const newTask = useOverlay(WORK_PARAMS.newTask);
  const newProject = useOverlay(WORK_PARAMS.newProject);
  const editProject = useOverlay(WORK_PARAMS.editProject);
  const newView = useOverlay(WORK_PARAMS.newView);
  const editView = useOverlay(WORK_PARAMS.editView);
  const filters = useOverlay(WORK_PARAMS.filters);
  const find = useOverlay(WORK_PARAMS.find);
  const params = task.params;
  const taskKey = readTaskKey(params);
  const editingProject = projectToEdit(params);
  const editingView = readSavedView(params, WORK_PARAMS.editView);
  return (
    <>
      {taskKey === null ? null : <TaskSheet key={taskKey} onClose={task.close} taskKey={taskKey} />}
      {isOverlayOpen(params, WORK_PARAMS.newTask) ? (
        <NewTaskDialog
          defaultProject={readProjectKey(params)}
          onClose={newTask.close}
          onCreated={(key) => newTask.swapTo(WORK_PARAMS.task, key)}
        />
      ) : null}
      {isOverlayOpen(params, WORK_PARAMS.newProject) ? (
        <ProjectFormDialog onClose={newProject.close} projectKey={null} />
      ) : null}
      {editingProject === null ? null : (
        <ProjectFormDialog
          key={editingProject}
          onClose={editProject.close}
          projectKey={editingProject}
        />
      )}
      {isOverlayOpen(params, WORK_PARAMS.newView) ? (
        <ViewFormDialog onClose={newView.close} viewId={null} />
      ) : null}
      {editingView === null ? null : (
        <ViewFormDialog key={editingView} onClose={editView.close} viewId={editingView} />
      )}
      {isOverlayOpen(params, WORK_PARAMS.filters) ? <FilterSheet onClose={filters.close} /> : null}
      {isOverlayOpen(params, WORK_PARAMS.find) ? <FindSpotlight overlay={find} /> : null}
    </>
  );
}
