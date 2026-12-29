import type { JsonValue } from "@anbase/errors";
import type {
  AiVerdict,
  AppRecordScope,
  ContentLinkKind,
  HostPermission,
  LinkDirection,
  LinkKind,
  LinkOrigin,
  MiniAppAccent,
  NOTIFY_RECIPIENT_KIND,
  NotificationCategory,
  ResourceRef,
  ReviewGrade,
  ScheduleStatus,
  SearchLanguage,
  TargetState,
  ViewerState,
  WorkspaceRole,
} from "@khizana/shared/host";
import type { ReferenceCard } from "./references";

export interface OwnRef {
  readonly kind: string;
  readonly id: string;
  readonly version?: string;
}

export interface SearchDocumentInput extends OwnRef {
  readonly title: string;
  readonly body: string;
  readonly tags: readonly string[];
  readonly language: SearchLanguage;
  readonly updatedAt: Date;
}

export interface AppSearchHit extends OwnRef {
  readonly title: string;
  readonly snippet: string;
  readonly rank: number;
}

export interface MiniAppSearchWriter {
  upsert(doc: SearchDocumentInput): Promise<void>;
  remove(ref: OwnRef): Promise<void>;
  /** This app's own documents that the caller may open, best match first. */
  query(text: string, limit: number): Promise<readonly AppSearchHit[]>;
}

export interface ResolvedRef {
  readonly ref: ResourceRef;
  readonly uri: string;
  readonly state: ViewerState;
  readonly card: ReferenceCard | null;
}

export interface LinkView {
  readonly id: string;
  readonly kind: LinkKind;
  readonly origin: LinkOrigin;
  readonly from: ResourceRef;
  readonly to: ResourceRef;
  readonly targetState: TargetState;
  readonly createdAt: string;
}

export interface LinkEntry {
  readonly link: LinkView;
  /** The end away from the anchor, as the caller may see it. */
  readonly far: ResolvedRef;
}

export interface LinkPage {
  readonly items: readonly LinkEntry[];
  readonly hasMore: boolean;
  readonly nextCursor: string | null;
}

export interface ListLinksInput {
  readonly anchor: OwnRef;
  readonly direction: LinkDirection;
  readonly kinds?: readonly LinkKind[];
  readonly cursor?: string;
}

export interface MiniAppReferenceReader {
  resolve(refs: readonly ResourceRef[]): Promise<readonly ResolvedRef[]>;
  match(input: string): Promise<ResourceRef | null>;
  listLinks(input: ListLinksInput): Promise<LinkPage>;
}

export interface MentionEntry {
  readonly to: ResourceRef;
  readonly kind: ContentLinkKind;
}

export interface MentionDiff {
  readonly added: readonly ResourceRef[];
  readonly removed: readonly ResourceRef[];
}

export interface LinkInput {
  readonly from: OwnRef;
  readonly to: ResourceRef;
  readonly kind: LinkKind;
}

export interface MiniAppReferenceWriter {
  syncMentions(from: OwnRef, entries: readonly MentionEntry[]): Promise<MentionDiff>;
  link(input: LinkInput): Promise<LinkView>;
  unlink(linkId: string): Promise<void>;
  tombstone(target: OwnRef, state: TargetState): Promise<number>;
}

export interface FileView {
  readonly id: string;
  readonly record: OwnRef | null;
  readonly name: string;
  readonly mimeType: string;
  readonly byteSize: number;
  readonly sha256: string;
  readonly createdAt: string;
  /** The published web address, never under /api. */
  readonly href: string;
}

export interface FileContent {
  readonly file: FileView;
  readonly stream: ReadableStream<Uint8Array>;
}

export interface SaveFileInput {
  readonly record: OwnRef;
  readonly name: string;
  readonly mimeType: string;
  readonly bytes: Uint8Array;
}

export interface MiniAppFileWriter {
  save(input: SaveFileInput): Promise<FileView>;
  /** Claims a file a member uploaded for this app. */
  attach(fileId: string, record: OwnRef): Promise<FileView>;
  remove(fileId: string): Promise<void>;
  removeAllFor(record: OwnRef): Promise<number>;
}

/** Reaches this app's own files only. */
export interface MiniAppFileReader {
  get(fileId: string): Promise<FileView | null>;
  listFor(record: OwnRef): Promise<readonly FileView[]>;
  read(fileId: string): Promise<FileContent | null>;
}

export type NotifyRecipients =
  | {
      readonly kind: typeof NOTIFY_RECIPIENT_KIND.users;
      readonly userIds: readonly string[];
    }
  | {
      readonly kind: typeof NOTIFY_RECIPIENT_KIND.members;
      readonly minRole: WorkspaceRole;
    };

export interface NotifyInput {
  readonly to: NotifyRecipients;
  readonly title: string;
  readonly body: string;
  /** The host builds every link from it; an app never supplies a URL. */
  readonly subject?: OwnRef;
  /** A recipient who already has a notification with this key gets nothing new. */
  readonly key?: string;
  /** Defaults to general; a member can switch each category off per app. */
  readonly category?: NotificationCategory;
}

export interface MiniAppNotifier {
  send(input: NotifyInput): Promise<{ readonly notified: number }>;
}

export interface ScheduleJobInput {
  readonly job: string;
  readonly runAt: Date;
  readonly input: JsonValue;
  readonly key: string;
}

export interface ScheduleView {
  readonly id: string;
  readonly job: string;
  readonly key: string;
  readonly runAt: string;
  readonly status: ScheduleStatus;
}

export interface MiniAppScheduler {
  /** Replaces the active schedule with the same key. */
  schedule(input: ScheduleJobInput): Promise<ScheduleView>;
  cancel(key: string): Promise<boolean>;
}

export interface PublishEventInput {
  readonly name: string;
  readonly subject?: OwnRef;
  readonly data: { readonly [key: string]: JsonValue };
}

export interface MiniAppEventPublisher {
  publish(input: PublishEventInput): Promise<{ readonly eventId: string }>;
}

export interface ReviewItemRef {
  readonly itemKind: string;
  readonly itemId: string;
}

export interface ReviewItemState extends ReviewItemRef {
  readonly dueAt: Date;
  readonly reps: number;
  readonly lapses: number;
  readonly lastGrade: ReviewGrade;
}

/** The signed-in member's own spaced-review state for this app's items; the host never learns what an item is. */
export interface MiniAppReviewScheduler {
  record(item: ReviewItemRef, grade: ReviewGrade): Promise<ReviewItemState>;
  due(limit?: number): Promise<readonly ReviewItemState[]>;
  forget(item: ReviewItemRef): Promise<void>;
  /** Clears the member's whole schedule for this app; the app confirms with the member first. */
  reset(): Promise<number>;
}

/** Marks a reminder this app declared as done for the member's current day. */
export interface MiniAppReminders {
  satisfy(key: string): Promise<void>;
}

export interface AppRecord {
  readonly collection: string;
  readonly id: string;
  readonly scope: AppRecordScope;
  readonly data: JsonValue;
  readonly version: number;
  readonly updatedAt: Date;
}

export interface AppRecordPage {
  readonly records: readonly AppRecord[];
  /** Pass as `after` for the next page; null on the last page. */
  readonly next: string | null;
}

export interface AppRecordWrite {
  readonly scope: AppRecordScope;
  readonly collection: string;
  readonly id: string;
  readonly data: JsonValue;
  /** Omitted: replace whatever is there. 0: the record must not exist. N: it must be at version N. */
  readonly expectedVersion?: number;
}

/**
 * The app's own documents, bound to the caller's workspace. `member` records belong to the signed-in
 * member; `workspace` records are shared by every member. A record in another workspace, or another
 * member's, is never visible.
 */
export interface MiniAppRecordReader {
  get(scope: AppRecordScope, collection: string, id: string): Promise<AppRecord | null>;
  list(
    scope: AppRecordScope,
    collection: string,
    page?: { readonly limit?: number; readonly after?: string },
  ): Promise<AppRecordPage>;
}

export interface AppRecordDeleteOptions {
  /** N: delete only at version N, else the same conflict `put` throws. A missing record returns false. */
  readonly expectedVersion?: number;
}

export interface MiniAppRecords extends MiniAppRecordReader {
  put(input: AppRecordWrite): Promise<AppRecord>;
  delete(
    scope: AppRecordScope,
    collection: string,
    id: string,
    options?: AppRecordDeleteOptions,
  ): Promise<boolean>;
}

export interface AiJudgement {
  readonly verdicts: readonly {
    readonly criterion: string;
    readonly verdict: AiVerdict;
    readonly note: string;
  }[];
  readonly coaching: string;
}

/** Advice from a model on text the member typed; it never changes anything by itself. */
export interface MiniAppAiJudge {
  judge(input: { readonly rubric: string; readonly text: string }): Promise<AiJudgement>;
}

export interface SpaceInput {
  readonly name: string;
  readonly icon?: string | null;
  readonly accent?: MiniAppAccent;
}

export interface SpaceRef {
  readonly id: string;
  readonly name: string;
  readonly rootPageId: string;
}

/** The page spaces this app created. A space of another app, or one a member made, is never reachable. */
export interface MiniAppSpaces {
  create(input: SpaceInput): Promise<SpaceRef>;
  get(spaceId: string): Promise<SpaceRef | null>;
  update(spaceId: string, input: Partial<SpaceInput>): Promise<SpaceRef>;
  /** Moves the space's whole page tree to the trash. */
  remove(spaceId: string): Promise<void>;
}

export interface MailDomainStatus {
  readonly name: string;
  readonly inboundReady: boolean;
  readonly sendingReady: boolean;
  readonly checkedAt: Date | null;
}

/** The mail domains this app claimed in its workspace; a name claimed elsewhere is never reachable. */
export interface MiniAppMailDomains {
  claim(name: string): Promise<MailDomainStatus>;
  release(name: string): Promise<boolean>;
  list(): Promise<readonly MailDomainStatus[]>;
  check(name: string): Promise<MailDomainStatus>;
  /** Owner only: sets the name up for mail in the host's own DNS zone, so it can then be claimed. */
  provision(name: string): Promise<MailDomainStatus>;
  /** Delivers one address to the app; a no-op unless the host provisioned the address's domain. */
  routeAddress(address: string): Promise<void>;
  /** A no-op when the address is not routed or its domain was not provisioned by the host. */
  unrouteAddress(address: string): Promise<void>;
}

export interface MailSender {
  readonly address: string;
  readonly name?: string;
}

interface MailEnvelope {
  readonly from: MailSender;
  readonly to: readonly string[];
  readonly cc?: readonly string[];
  readonly bcc?: readonly string[];
  readonly subject: string;
  readonly replyTo?: string;
  readonly headers?: Readonly<Record<string, string>>;
}

/** A message carries a text body, an HTML body, or both. */
export type SendMailInput = MailEnvelope &
  (
    | { readonly text: string; readonly html?: string }
    | { readonly text?: string; readonly html: string }
  );

export interface SendMailResult {
  readonly messageId: string | null;
  readonly accepted: readonly string[];
  readonly rejected: readonly string[];
}

export interface SendMailOptions {
  readonly perHourLimit: number;
}

/** Sends from a domain this app claimed and the host marked ready for sending. */
export interface MiniAppMailSender {
  send(message: SendMailInput, options: SendMailOptions): Promise<SendMailResult>;
}

export interface HostPortsByPermission {
  "search.write": MiniAppSearchWriter;
  "references.read": MiniAppReferenceReader;
  "references.write": MiniAppReferenceWriter;
  "files.read": MiniAppFileReader;
  "files.write": MiniAppFileWriter;
  "notify.send": MiniAppNotifier;
  "scheduler.write": MiniAppScheduler;
  "events.publish": MiniAppEventPublisher;
  "reminders.write": MiniAppReminders;
  "review.write": MiniAppReviewScheduler;
  "ai.judge": MiniAppAiJudge;
  "records.write": MiniAppRecords;
  "spaces.write": MiniAppSpaces;
  "email.receive": MiniAppMailDomains;
  "email.send": MiniAppMailSender;
}

export type MiniAppPorts<R extends HostPermission, P extends HostPermission> = Pick<
  HostPortsByPermission,
  R
> &
  Partial<Pick<HostPortsByPermission, P>>;
