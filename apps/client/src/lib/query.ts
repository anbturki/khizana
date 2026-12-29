import { createApiHooks, createResponseUnwrapPort } from "@anbase/query";

export const unwrapPort = createResponseUnwrapPort("eden-treaty");

export const { useApiQuery, useApiMutation } = createApiHooks(unwrapPort);
