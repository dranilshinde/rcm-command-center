import { queryOptions } from "@tanstack/react-query";
import { listFieldClaims } from "./field-submission.functions";

export const fieldClaimsQuery = (params: {
  search?: string;
  hospitalId?: string;
  claimId?: string;
}) =>
  queryOptions({
    queryKey: ["field-claims", params],
    queryFn: () =>
      listFieldClaims({
        data: Object.fromEntries(
          Object.entries(params).filter(([, value]) => value !== undefined && value !== ""),
        ),
      }),
    placeholderData: (previous) => previous,
  });
