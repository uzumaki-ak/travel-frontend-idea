import { submitCabEnquiry } from "@/features/cabs/server/cabs.service";
import { getClientIp, readJsonBody } from "@/server/utils/request";
import { apiSuccess } from "@/server/utils/api-response";
import { withErrorHandler } from "@/server/utils/with-error-handler";

/** Cab booking form. */
export const POST = withErrorHandler(async (request: Request) => {
  const body = await readJsonBody(request);
  const message = await submitCabEnquiry(body, getClientIp(request));

  return apiSuccess(undefined, message);
});
