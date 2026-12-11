import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader, StatusChip, EmptyState } from "./app-shell";
import { platformFleetQuery } from "@/lib/platform-admin.queries";
import { fleetFilters } from "@/lib/platform-admin";

export function PlatformFleet() {
  const [filters, setFilters] = useState(fleetFilters.parse({}));
  const [search, setSearch] = useState("");
  const [state, setState] = useState("");
  const { data, isFetching, error } = useQuery({
    ...platformFleetQuery(filters),
    placeholderData: (p) => p,
  });
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / 25));
  return (
    <div>
      <PageHeader
        title="Hospital Fleet"
        description="Network facilities, onboarding and recorded adoption."
        actions={
          <Button asChild size="sm">
            <Link to="/onboarding">Add hospital</Link>
          </Button>
        }
      />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setFilters({ ...filters, search, state, page: 1 });
        }}
        className="mb-5 flex flex-wrap gap-2"
      >
        <Input
          aria-label="Search hospital fleet"
          placeholder="Hospital, code, Rohini ID or group"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-sm"
        />
        <Input
          aria-label="Filter state"
          placeholder="State (exact name)"
          value={state}
          onChange={(e) => setState(e.target.value)}
          className="max-w-48"
        />
        <select
          aria-label="Hospital status"
          value={filters.status}
          onChange={(e) =>
            setFilters({
              ...filters,
              status: fleetFilters.shape.status.parse(e.target.value),
              page: 1,
            })
          }
          className="h-9 rounded-md border border-input bg-background px-2 text-[13px]"
        >
          {["all", "active", "onboarding", "suspended", "inactive"].map((s) => (
            <option key={s} value={s}>
              {s === "all" ? "All statuses" : s}
            </option>
          ))}
        </select>
        <select
          aria-label="Hospital activity"
          value={filters.activity}
          onChange={(e) =>
            setFilters({
              ...filters,
              activity: fleetFilters.shape.activity.parse(e.target.value),
              page: 1,
            })
          }
          className="h-9 rounded-md border border-input bg-background px-2 text-[13px]"
        >
          <option value="all">All activity</option>
          <option value="transacting">New claims · 30 days</option>
          <option value="dormant">No new claims · 30 days</option>
        </select>
        <Button type="submit" variant="outline">
          <Search />
          Search
        </Button>
      </form>
      <p className="mb-3 text-[12px] text-muted-foreground" aria-live="polite">
        {isFetching ? "Loading fleet…" : `${data?.total ?? 0} hospitals · 25 per page`}
      </p>
      {error ? (
        <EmptyState title="Fleet could not be loaded" description={error.message} />
      ) : data?.rows.length ? (
        <div className="overflow-x-auto border-y border-border">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-muted/50 text-[11px] uppercase text-muted-foreground">
              <tr>
                {[
                  "Hospital / Rohini ID",
                  "Group",
                  "Location",
                  "Beds",
                  "Status",
                  "30-day adoption",
                  "",
                ].map((h) => (
                  <th key={h} className="px-3 py-3">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.map((h) => (
                <tr key={h.id} className="border-t border-border">
                  <td className="px-3 py-3">
                    <Link
                      to="/hospitals/$hospitalId"
                      params={{ hospitalId: h.id }}
                      className="font-medium hover:underline"
                    >
                      {h.name}
                    </Link>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {h.code} · {h.rohini_id ?? "No Rohini ID"}
                    </p>
                  </td>
                  <td className="px-3">{h.group_name ?? "—"}</td>
                  <td className="px-3">{[h.city, h.state].filter(Boolean).join(", ") || "—"}</td>
                  <td className="px-3 tnum">{h.bed_count ?? "—"}</td>
                  <td className="px-3">
                    <StatusChip status={h.status} />
                  </td>
                  <td className="px-3">
                    <span className={h.transacting ? "text-positive" : "text-muted-foreground"}>
                      {h.transacting ? "Transacting" : "No new claims"}
                    </span>
                  </td>
                  <td className="px-3">
                    <Button variant="outline" size="sm" asChild>
                      <Link to="/hospitals/$hospitalId" params={{ hospitalId: h.id }}>
                        Manage
                      </Link>
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          title="No hospitals match"
          description="Change your search or status filters."
        />
      )}
      <div className="mt-4 flex items-center gap-3">
        <Button
          size="sm"
          variant="outline"
          disabled={filters.page <= 1 || isFetching}
          onClick={() => setFilters({ ...filters, page: filters.page - 1 })}
        >
          Previous
        </Button>
        <span className="text-[12px]">
          Page {filters.page} of {pages}
        </span>
        <Button
          size="sm"
          variant="outline"
          disabled={filters.page >= pages || isFetching}
          onClick={() => setFilters({ ...filters, page: filters.page + 1 })}
        >
          Next
        </Button>
      </div>
      <p className="mt-5 text-[12px] text-muted-foreground">
        Manage a hospital to change its lifecycle status. Historical claims and financial records
        are retained, not deleted.
      </p>
    </div>
  );
}
