import { queryOptions } from "@tanstack/react-query";
import {
  getBroadcastGroups,
  getBroadcastHistory,
  getPlatformFleet,
  getPlatformPulse,
} from "./platform-admin.functions";
import type { z } from "zod";
import type { fleetFilters } from "./platform-admin";

export const platformPulseQuery = queryOptions({
  queryKey: ["platform-pulse"],
  queryFn: () => getPlatformPulse(),
  staleTime: 30_000,
});
export const platformFleetQuery = (filters: z.infer<typeof fleetFilters>) =>
  queryOptions({
    queryKey: ["platform-fleet", filters],
    queryFn: () => getPlatformFleet({ data: filters }),
  });
export const broadcastHistoryQuery = (page: number) =>
  queryOptions({
    queryKey: ["platform-broadcasts", page],
    queryFn: () => getBroadcastHistory({ data: { page } }),
  });
export const broadcastGroupsQuery = (search: string) =>
  queryOptions({
    queryKey: ["broadcast-groups", search],
    queryFn: () => getBroadcastGroups({ data: { search } }),
  });
