import { LayersIcon, ListOrderedIcon, PencilIcon, Trash2Icon, TrophyIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import type { Tournament } from '../types/tournaments';

// Props for the TournamentsTable component.
// Defines what data and functions the table needs.
type TournamentsTableProps = {
  tournaments: Tournament[];
  loading?: boolean;
  onEdit: (tournament: Tournament) => void;
  onDelete: (tournament: Tournament) => void;
};

// Pill colors per tournament status; unknown statuses fall back to neutral.
const statusStyles: Record<string, string> = {
  active: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  inactive: 'bg-slate-100 text-slate-600 ring-slate-200',
  completed: 'bg-sky-50 text-sky-700 ring-sky-200',
};

const statusDotStyles: Record<string, string> = {
  active: 'bg-emerald-500',
  inactive: 'bg-slate-400',
  completed: 'bg-sky-500',
};

const headClassName = 'text-xs font-semibold uppercase tracking-wider text-slate-500';

// Component to display a table of tournaments.
// Shows tournament details and provides edit/delete actions.
export function TournamentsTable({ tournaments, loading, onEdit, onDelete }: TournamentsTableProps) {
  // If loading, show a loading message.
  if (loading) {
    return <p className="py-6 text-sm text-slate-500">Loading tournaments…</p>;
  }

  // If no tournaments, show an empty state message.
  if (tournaments.length === 0) {
    return <p className="py-6 text-sm text-slate-500">No tournaments found. Add a tournament to get started.</p>;
  }

  // Render the table with tournament data.
  return (
    <Table className="border border-slate-200 bg-white shadow-sm">
      <TableHeader>
        <TableRow className="bg-slate-50">
          <TableHead className={headClassName}>Name</TableHead>
          <TableHead className={headClassName}>Groups</TableHead>
          <TableHead className={headClassName}>Phases</TableHead>
          <TableHead className={headClassName}>Status</TableHead>
          <TableHead className={cn(headClassName, 'text-right')}>Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {tournaments.map((tournament) => (
          <TableRow key={tournament.id} className="transition-colors hover:bg-slate-50">
            <TableCell className="py-3">
              <div className="flex items-center gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                  <TrophyIcon className="size-4" />
                </span>
                <span className="text-sm font-semibold text-slate-900">{tournament.name}</span>
              </div>
            </TableCell>
            <TableCell className="py-3">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                <LayersIcon className="size-4 text-slate-400" />
                {tournament.groups_quantity}
              </span>
            </TableCell>
            <TableCell className="py-3">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                <ListOrderedIcon className="size-4 text-slate-400" />
                {tournament.phases_quantity}
              </span>
            </TableCell>
            <TableCell className="py-3">
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ring-1 ring-inset',
                  statusStyles[tournament.status] ?? statusStyles.inactive,
                )}
              >
                <span
                  className={cn('size-1.5 rounded-full', statusDotStyles[tournament.status] ?? statusDotStyles.inactive)}
                />
                {tournament.status}
              </span>
            </TableCell>
            <TableCell className="py-3">
              <div className="flex justify-end gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="border-slate-200 text-slate-700 hover:bg-slate-100"
                  onClick={() => onEdit(tournament)}
                >
                  <PencilIcon />
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  aria-label={`Delete tournament ${tournament.name}`}
                  title={`Delete ${tournament.name}`}
                  className="bg-red-600 text-white shadow-sm hover:bg-red-700 focus-visible:ring-red-300 active:bg-red-800"
                  onClick={() => onDelete(tournament)}
                >
                  <Trash2Icon />
                  Delete
                </Button>
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
