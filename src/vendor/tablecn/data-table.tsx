"use client";

// Adapted from Tablecn's Base UI data-table registry for da Salon's client records.
import { type ReactNode } from "react";
import {
  FlexRender, columnVisibilityFeature, createPaginatedRowModel, functionalUpdate, rowPaginationFeature, rowSelectionFeature,
  tableFeatures, useTable, type ColumnDef, type PaginationState, type RowSelectionState,
} from "@tanstack/react-table";
import { Checkbox } from "@/vendor/dice-ui/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./table";

const features = tableFeatures({
  columnVisibilityFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  paginatedRowModel: createPaginatedRowModel(),
});

type RecordRow = { id: string };

export type RecordColumn<T extends RecordRow> = {
  id: string;
  label: string;
  cell: (item: T) => ReactNode;
};

export function DataTable<T extends RecordRow>({ records, fields, label, selection, onSelectionChange, rowLabel,
  groupBy, onRowClick, pagination, onPageChange, footer }: {
  records: T[];
  fields: RecordColumn<T>[];
  label: string;
  selection?: string[];
  onSelectionChange?: (ids: string[]) => void;
  rowLabel?: (record: T) => string;
  groupBy?: (record: T) => string;
  onRowClick?: (record: T) => void;
  pagination?: PaginationState;
  onPageChange?: (page: number) => void;
  footer?: (controls: { previous: () => void; next: () => void; canPrevious: boolean; canNext: boolean; pageCount: number }) => ReactNode;
}) {
  const columns: ColumnDef<typeof features, T>[] = fields.map(field => ({
    id: field.id,
    header: field.label,
    cell: ({ row }) => field.cell(row.original),
  }));
  if (onSelectionChange) {
    columns.unshift({
      id: "select",
      header: ({ table }) => <Checkbox aria-label={"Select displayed " + label.toLowerCase()}
        checked={table.getIsAllPageRowsSelected()} indeterminate={table.getIsSomePageRowsSelected() && !table.getIsAllPageRowsSelected()}
        onCheckedChange={next => table.toggleAllPageRowsSelected(next)}/>,
      cell: ({ row }) => <Checkbox aria-label={"Select " + (rowLabel?.(row.original) ?? row.id)}
        checked={row.getIsSelected()} onCheckedChange={next => row.toggleSelected(next)}/>,
    });
  }
  const rowSelection: RowSelectionState = Object.fromEntries(selection?.map(id => [id, true]) ?? []);
  const table = useTable({
    features,
    data: records,
    columns,
    getRowId: row => row.id,
    enableRowSelection: !!onSelectionChange,
    manualPagination: !pagination,
    autoResetPageIndex: false,
    state: { rowSelection, ...(pagination ? { pagination } : {}) },
    onRowSelectionChange: updater => {
      const next = functionalUpdate(updater, rowSelection);
      onSelectionChange?.(Object.keys(next).filter(id => next[id]));
    },
    onPaginationChange: updater => {
      if (pagination) onPageChange?.(functionalUpdate(updater, pagination).pageIndex);
    },
  });
  const groups = new Map<string, ReturnType<typeof table.getRowModel>["rows"]>();
  for (const row of table.getRowModel().rows) {
    const title = groupBy?.(row.original) ?? "";
    const list = groups.get(title) ?? [];
    list.push(row);
    groups.set(title, list);
  }
  return <div data-slot="data-table">
    <Table className="ds-data-table" aria-label={label}>
      <TableHeader>{table.getHeaderGroups().map(group => <TableRow key={group.id}>{group.headers.map(header =>
        <TableHead key={header.id} scope="col" colSpan={header.colSpan} className={header.column.id === "select" ? "select-col" : undefined}>
          {header.isPlaceholder ? null : <FlexRender header={header}/>}
        </TableHead>
      )}</TableRow>)}</TableHeader>
      {[...groups].map(([title, rows]) => <TableBody key={title}>
        {title && <TableRow className="table-group"><TableHead colSpan={columns.length} scope="rowgroup">{title}</TableHead></TableRow>}
        {rows.map(row => <TableRow key={row.id} data-state={row.getIsSelected() ? "selected" : undefined}
          onClick={event => {
            if (!(event.target as HTMLElement).closest("button,a,input,[role=combobox],[role=option]")) onRowClick?.(row.original);
          }}>
          {row.getVisibleCells().map(cell => <TableCell key={cell.id}><FlexRender cell={cell}/></TableCell>)}
        </TableRow>)}
      </TableBody>)}
    </Table>
    {footer?.({
      previous: table.previousPage,
      next: table.nextPage,
      canPrevious: table.getCanPreviousPage(),
      canNext: table.getCanNextPage(),
      pageCount: table.getPageCount(),
    })}
  </div>;
}
