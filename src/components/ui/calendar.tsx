"use client"

import * as React from "react"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import { cn } from "cn"
import { Button } from "@/components/ui/button"

const WEEKDAYS_ID = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]
const MONTHS_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
]

export interface CalendarProps {
  selected?: Date
  onSelect?: (date: Date | undefined) => void
  month?: Date
  onMonthChange?: (month: Date) => void
  disabled?: (date: Date) => boolean
  className?: string
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

function Calendar({
  selected,
  onSelect,
  month: controlledMonth,
  onMonthChange,
  disabled,
  className,
}: CalendarProps) {
  const [internalMonth, setInternalMonth] = React.useState<Date>(() => {
    const base = selected ?? new Date()
    return new Date(base.getFullYear(), base.getMonth(), 1)
  })

  const viewMonth = controlledMonth
    ? new Date(controlledMonth.getFullYear(), controlledMonth.getMonth(), 1)
    : internalMonth

  const setViewMonth = (next: Date) => {
    if (!controlledMonth) {
      setInternalMonth(next)
    }
    onMonthChange?.(next)
  }

  const year = viewMonth.getFullYear()
  const monthIdx = viewMonth.getMonth()
  const firstDayOffset = (new Date(year, monthIdx, 1).getDay() + 6) % 7
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate()
  const today = new Date()

  const cells: Array<Date | null> = []
  for (let i = 0; i < firstDayOffset; i++) {
    cells.push(null)
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(new Date(year, monthIdx, d))
  }
  while (cells.length % 7 !== 0) {
    cells.push(null)
  }

  return (
    <div
      data-slot="calendar"
      className={cn("w-fit bg-background p-3 select-none", className)}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Bulan sebelumnya"
          onClick={() => setViewMonth(new Date(year, monthIdx - 1, 1))}
        >
          <ChevronLeftIcon className="size-4" />
        </Button>
        <div className="text-sm font-medium text-foreground">
          {MONTHS_ID[monthIdx]} {year}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Bulan berikutnya"
          onClick={() => setViewMonth(new Date(year, monthIdx + 1, 1))}
        >
          <ChevronRightIcon className="size-4" />
        </Button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS_ID.map((day) => (
          <div
            key={day}
            className="flex size-8 items-center justify-center text-[0.75rem] font-normal text-muted-foreground"
          >
            {day}
          </div>
        ))}
        {cells.map((cellDate, idx) => {
          if (!cellDate) {
            return <div key={`empty-${idx}`} className="size-8" />
          }
          const isSelected = selected ? isSameDay(cellDate, selected) : false
          const isToday = isSameDay(cellDate, today)
          const isDisabled = disabled ? disabled(cellDate) : false

          return (
            <button
              key={cellDate.toISOString()}
              type="button"
              disabled={isDisabled}
              aria-pressed={isSelected}
              onClick={() => onSelect?.(cellDate)}
              className={cn(
                "inline-flex size-8 items-center justify-center rounded-md text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isSelected
                  ? "bg-primary font-medium text-primary-foreground"
                  : isToday
                    ? "bg-accent font-medium text-accent-foreground hover:bg-accent/80"
                    : "hover:bg-muted text-foreground",
                isDisabled && "pointer-events-none opacity-40"
              )}
            >
              {cellDate.getDate()}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export { Calendar }
