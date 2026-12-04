import { createCabEnquiry } from "@/features/cabs/server/cabs.service";
import { getClientIp, readJsonBody } from "@/server/utils/request";
import { apiSuccess } from "@/server/utils/api-response";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** Cab enquiry form on cab pages. Only the message is sent back; the id stays on the server. */
export const POST = withErrorHandler(async (request: Request) => {
  const body = await readJsonBody(request);
  const result = await createCabEnquiry(body, getClientIp(request));

  return apiSuccess(undefined, result.message);
});
