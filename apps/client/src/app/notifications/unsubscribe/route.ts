import { forwardSentLink } from "@/lib/sent-link-proxy";
import { toUnsubscribeConfirm } from "@/lib/unsubscribe-link";

export const GET = toUnsubscribeConfirm;
export const POST = forwardSentLink;
