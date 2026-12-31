import { DataTable, td, tr } from "@/components/rcm/claims-ui";
import { Bone, Line } from "./skeleton-container";

export function WorkQueueSkeleton() {
  return (
    <DataTable head={[<Bone key="a" className="size-4" />, "Task", "Claim", "Hospital", "At stake", "Due", "Priority", "Status", "Owner"]}>
      {Array.from({ length: 8 }, (_, r) => (
        <tr key={r} className={tr}>
          <td className={td}><Bone className="size-4" /></td>
          <td className={td}><Line text="text-[13px]" w="w-48" /><Line text="text-[12px]" w="w-64" /></td>
          {["w-28", "w-32", "w-16", "w-20", "w-14", "w-14", "w-24"].map((w, i) => <td key={i} className={td}><Line text="text-[13px]" w={w} /></td>)}
        </tr>
      ))}
    </DataTable>
  );
}
