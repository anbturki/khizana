import type { FileContent, FileView, OwnRef, SaveFileInput } from "@khizana/host-sdk";
import type { PlatformJobHandler } from "../../jobs/core/use-case-types";
import type { AppDataScope } from "../../shared/app-data-purger";
import type { CallContext } from "../../shared/call-context";

/** Read only after the upload passed every check, so a refused caller never costs the buffer. */
export interface UploadContent {
  readonly byteSize: number;
  read(): Promise<Uint8Array>;
}

export interface UploadFileInput {
  readonly app: string;
  readonly name: string;
  readonly mimeType: string;
  readonly content: UploadContent;
}

export interface FileUsage {
  readonly usedBytes: number;
  readonly quotaBytes: number;
}

/** A file the caller may not see is not found. */
export interface FileUseCases {
  /** Stages the file for the app to attach. */
  uploadFile(ctx: CallContext, input: UploadFileInput): Promise<FileView>;
  getFile(ctx: CallContext, fileId: string): Promise<FileView>;
  readFile(ctx: CallContext, fileId: string): Promise<FileContent>;
  /** A staged file, by its uploader only. */
  deleteFile(ctx: CallContext, fileId: string): Promise<void>;
  fileUsage(ctx: CallContext): Promise<FileUsage>;
}

/** Behind the files ports: each call reaches the named app's own files only. */
export interface AppFileUseCases {
  saveFile(ctx: CallContext, app: string, input: SaveFileInput): Promise<FileView>;
  attachFile(ctx: CallContext, app: string, fileId: string, record: OwnRef): Promise<FileView>;
  removeFile(ctx: CallContext, app: string, fileId: string): Promise<void>;
  removeAllFor(ctx: CallContext, app: string, record: OwnRef): Promise<number>;
  findAppFile(ctx: CallContext, app: string, fileId: string): Promise<FileView | null>;
  listAppFiles(ctx: CallContext, app: string, record: OwnRef): Promise<readonly FileView[]>;
  readAppFile(ctx: CallContext, app: string, fileId: string): Promise<FileContent | null>;
}

export interface FileMaintenance {
  /** Soft-deletes expired pending and staged files and queues their purge; returns the count. */
  sweepExpired(now: Date): Promise<number>;
  /** Deletes a batch of the app's files, frees their quota and queues their purge; 0 once none is left. */
  retireForApp(scope: AppDataScope, limit: number, now: Date): Promise<number>;
  purgeFile: PlatformJobHandler;
}
