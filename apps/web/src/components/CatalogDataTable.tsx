"use client";

import { cn } from "@/lib/utils";
import * as React from "react";

interface CatalogDataTableColumn<TData> {
  header: string;
  accessor: keyof TData;
  enableSorting?: boolean;
  enableFiltering?: boolean;
  variant?: "text" | "number" | "date" | "select" | "boolean";
}

interface CatalogDataTableProps<TData> {
  data: TData[];
  columns: CatalogDataTableColumn<TData>[];
  className?: string;
}

export function CatalogDataTable<TData>({
  data,
  columns,
  className,
}: CatalogDataTableProps<TData>) {
  return (
    <div
      className={cn(
        "w-full space-y-2 rounded-md border bg-card p-4 text-sm",
        className,
      )}
    >
      <table className="w-full caption-bottom text-sm">
        <thead>
          {columns.map((col) => (
            <tr key={col.header}>
              <th
                key={col.header}
                className="p-2 text-start align-middle font-medium text-muted-foreground"
              >
                {col.header}
              </th>
            </tr>
          ))}
        </thead>
        <tbody>
          {data.map((row, rowIndex) => (
            <tr
              key={rowIndex}
              className="border-b transition-colors hover:bg-muted/50"
            >
              {columns.map((col) => {
                const value = row[col.accessor as keyof typeof row];
                return (
                  <td key={col.header} className="p-2 align-middle">
                    {String(value)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}