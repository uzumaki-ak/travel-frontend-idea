import { createEnquiry } from "@/features/enquiry/server/enquiry.service";
import { withErrorHandler } from "@/server/utils/with-error-handler";
import { readJsonBody, getClientIp } from "@/server/utils/request";
import { apiSuccess } from "@/server/utils/api-response";

/** General and tour query forms. Only the message is sent back; the id stays on the server. */
export const POST = withErrorHandler(async (request: Request) => {
  const body = await readJsonBody(request);
  const result = await createEnquiry(body, getClientIp(request));

  return apiSuccess(undefined, result.message);
});
