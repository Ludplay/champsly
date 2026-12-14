import { PencilIcon, Trash2Icon, UserIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { Player } from '../types/players'

type PlayersTableProps = {
  players: Player[]
  loading?: boolean
  onEdit: (player: Player) => void
  onDelete: (player: Player) => void
}

export function PlayersTable({ players, loading, onEdit, onDelete }: PlayersTableProps) {
  if (loading) {
    return <p className="py-6 text-sm text-slate-500">Loading players…</p>
  }

  if (players.length === 0) {
    return <p className="py-6 text-sm text-slate-500">No players found. Add a player to get started.</p>
  }

  return (
    <Table className="border border-slate-200 bg-white shadow-sm">
      <TableHeader>
        <TableRow className="bg-slate-50">
          <TableHead className="text-xs font-semibold uppercase tracking-wider text-slate-500">Name</TableHead>
          <TableHead className="text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
            Actions
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {players.map((player) => (
          <TableRow key={player.id} className="transition-colors hover:bg-slate-50">
            <TableCell className="py-3">
              <div className="flex items-center gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                  <UserIcon className="size-4" />
                </span>
                <span className="text-sm font-semibold text-slate-900">{player.name}</span>
              </div>
            </TableCell>
            <TableCell className="py-3">
              <div className="flex justify-end gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="border-slate-200 text-slate-700 hover:bg-slate-100"
                  onClick={() => onEdit(player)}
                >
                  <PencilIcon />
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  className="bg-red-600 text-white hover:bg-red-700"
                  onClick={() => onDelete(player)}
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
  )
}
