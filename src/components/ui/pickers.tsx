"use client"

import * as React from "react"
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon, XIcon } from "lucide-react"

import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const MONTHS_SHORT_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
]

const MONTHS_LONG_ID = [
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

function parseIsoDate(iso: string): Date | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return undefined
  const [y, m, d] = iso.split("-").map(Number)
  const dt = new Date(y, m - 1, d)
  if (
    dt.getFullYear() !== y ||
    dt.getMonth() !== m - 1 ||
    dt.getDate() !== d
  ) {
    return undefined
  }
  return dt
}

function formatIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

function formatDisplayDateId(iso: string): string {
  const dt = parseIsoDate(iso)
  if (!dt) return ""
  return `${dt.getDate()} ${MONTHS_SHORT_ID[dt.getMonth()]} ${dt.getFullYear()}`
}

function formatDisplayMonthId(ym: string): string {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) return ""
  const [y, m] = ym.split("-").map(Number)
  return `${MONTHS_LONG_ID[m - 1]} ${y}`
}

export interface DatePickerProps {
  id?: string
  name?: string
  value?: string
  defaultValue?: string
  onChange?: (value: string) => void
  placeholder?: string
  ariaLabel?: string
  required?: boolean
  disabled?: boolean
  clearable?: boolean
  className?: string
}

function getPreferredPopoverSide(
  triggerEl: HTMLElement | null,
  estimatedHeight: number
): "top" | "bottom" {
  if (!triggerEl || typeof window === "undefined") return "bottom"
  const rect = triggerEl.getBoundingClientRect()
  const dialogEl = triggerEl.closest('[role="dialog"]')
  if (dialogEl) {
    const dialogRect = dialogEl.getBoundingClientRect()
    const spaceBelowInDialog = dialogRect.bottom - rect.bottom
    // Flip upward inside dialogs whenever opening downward would cover the dialog footer or edge.
    if (spaceBelowInDialog < estimatedHeight && rect.top > estimatedHeight) {
      return "top"
    }
  }
  const spaceBelowViewport = window.innerHeight - rect.bottom
  if (spaceBelowViewport < estimatedHeight && rect.top > estimatedHeight) {
    return "top"
  }
  return "bottom"
}

export function DatePicker({
  id,
  name,
  value,
  defaultValue = "",
  onChange,
  placeholder = "Pilih tanggal",
  ariaLabel,
  required,
  disabled,
  clearable = !required,
  className,
}: DatePickerProps) {
  const [internalValue, setInternalValue] = React.useState(defaultValue)
  const [open, setOpen] = React.useState(false)
  const [preferredSide, setPreferredSide] = React.useState<"top" | "bottom">("bottom")
  const triggerRef = React.useRef<HTMLButtonElement | null>(null)
  const currentValue = value !== undefined ? value : internalValue

  const selectedDate = parseIsoDate(currentValue)

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setPreferredSide(getPreferredPopoverSide(triggerRef.current, 340))
    }
    setOpen(nextOpen)
  }

  const handleSelect = (date: Date | undefined) => {
    const next = date ? formatIsoDate(date) : ""
    if (value === undefined) {
      setInternalValue(next)
    }
    onChange?.(next)
    setOpen(false)
  }

  const viewportBoundary =
    typeof document !== "undefined" ? document.documentElement : undefined

  return (
    <div className={cn("relative flex items-center", className)}>
      {name ? (
        <input type="hidden" name={name} value={currentValue} required={required} />
      ) : null}
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger
          render={
            <Button
              ref={triggerRef}
              id={id}
              type="button"
              variant="outline"
              disabled={disabled}
              aria-label={ariaLabel}
              className={cn(
                "h-9 w-full justify-between border-[#dfe2e9] px-3 text-left font-normal",
                !currentValue && "text-muted-foreground",
                clearable && currentValue && "pr-8"
              )}
            >
              <span className="truncate">
                {currentValue ? formatDisplayDateId(currentValue) : placeholder}
              </span>
              <CalendarIcon className="size-4 shrink-0 text-muted-foreground" />
            </Button>
          }
        />
        <PopoverContent
          className="w-auto p-0"
          align="start"
          side={preferredSide}
          collisionBoundary={viewportBoundary}
        >
          <Calendar selected={selectedDate} onSelect={handleSelect} />
          <div className="flex items-center justify-between gap-2 border-t border-[#eef1f6] px-3 py-2">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => handleSelect(new Date())}
            >
              Hari ini
            </Button>
            {clearable && currentValue ? (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => handleSelect(undefined)}
              >
                Hapus
              </Button>
            ) : null}
          </div>
        </PopoverContent>
      </Popover>
      {clearable && currentValue && !disabled ? (
        <button
          type="button"
          aria-label="Hapus tanggal"
          onClick={() => handleSelect(undefined)}
          className="absolute right-8 inline-flex size-5 items-center justify-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <XIcon className="size-3" />
        </button>
      ) : null}
    </div>
  )
}

export interface MonthPickerProps {
  id?: string
  name?: string
  value?: string
  defaultValue?: string
  onChange?: (value: string) => void
  placeholder?: string
  ariaLabel?: string
  required?: boolean
  disabled?: boolean
  className?: string
}

export function MonthPicker({
  id,
  name,
  value,
  defaultValue = "",
  onChange,
  placeholder = "Pilih bulan",
  ariaLabel,
  required,
  disabled,
  className,
}: MonthPickerProps) {
  const [internalValue, setInternalValue] = React.useState(defaultValue)
  const [open, setOpen] = React.useState(false)
  const [preferredSide, setPreferredSide] = React.useState<"top" | "bottom">("bottom")
  const triggerRef = React.useRef<HTMLButtonElement | null>(null)
  const currentValue = value !== undefined ? value : internalValue

  const parsedYear = /^\d{4}-(0[1-9]|1[0-2])$/.test(currentValue)
    ? Number(currentValue.slice(0, 4))
    : new Date().getFullYear()
  const [viewYear, setViewYear] = React.useState(parsedYear)

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setPreferredSide(getPreferredPopoverSide(triggerRef.current, 280))
      if (/^\d{4}-(0[1-9]|1[0-2])$/.test(currentValue)) {
        setViewYear(Number(currentValue.slice(0, 4)))
      }
    }
    setOpen(nextOpen)
  }

  const handlePickMonth = (year: number, monthIndex: number) => {
    const next = `${year}-${String(monthIndex + 1).padStart(2, "0")}`
    if (value === undefined) {
      setInternalValue(next)
    }
    onChange?.(next)
    setOpen(false)
  }

  const viewportBoundary =
    typeof document !== "undefined" ? document.documentElement : undefined

  return (
    <div className={cn("relative flex items-center", className)}>
      {name ? (
        <input type="hidden" name={name} value={currentValue} required={required} />
      ) : null}
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger
          render={
            <Button
              ref={triggerRef}
              id={id}
              type="button"
              variant="outline"
              disabled={disabled}
              aria-label={ariaLabel}
              className={cn(
                "h-9 w-full justify-between border-[#dfe2e9] px-3 text-left font-normal",
                !currentValue && "text-muted-foreground"
              )}
            >
              <span className="truncate">
                {currentValue ? formatDisplayMonthId(currentValue) : placeholder}
              </span>
              <CalendarIcon className="size-4 shrink-0 text-muted-foreground" />
            </Button>
          }
        />
        <PopoverContent
          className="w-64 p-3"
          align="start"
          side={preferredSide}
          collisionBoundary={viewportBoundary}
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Tahun sebelumnya"
              onClick={() => setViewYear((y) => y - 1)}
            >
              <ChevronLeftIcon className="size-4" />
            </Button>
            <span className="text-sm font-medium">{viewYear}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Tahun berikutnya"
              onClick={() => setViewYear((y) => y + 1)}
            >
              <ChevronRightIcon className="size-4" />
            </Button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {MONTHS_SHORT_ID.map((label, idx) => {
              const ym = `${viewYear}-${String(idx + 1).padStart(2, "0")}`
              const isSelected = currentValue === ym
              return (
                <Button
                  key={ym}
                  type="button"
                  size="sm"
                  variant={isSelected ? "default" : "ghost"}
                  onClick={() => handlePickMonth(viewYear, idx)}
                  className="w-full"
                >
                  {label}
                </Button>
              )
            })}
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-[#eef1f6] pt-2">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => {
                const now = new Date()
                handlePickMonth(now.getFullYear(), now.getMonth())
              }}
            >
              Bulan ini
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}

const EMPTY_SENTINEL = "__empty__"

export interface SelectFieldOption {
  value: string
  label: string
}

export interface SelectFieldProps {
  id?: string
  name?: string
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  options: readonly SelectFieldOption[]
  placeholder?: string
  ariaLabel?: string
  required?: boolean
  disabled?: boolean
  className?: string
}

export function SelectField({
  id,
  name,
  value,
  defaultValue = "",
  onValueChange,
  options,
  placeholder = "Pilih...",
  ariaLabel,
  required,
  disabled,
  className,
}: SelectFieldProps) {
  const [internalValue, setInternalValue] = React.useState(defaultValue)
  const currentValue = value !== undefined ? value : internalValue

  const encodedValue = currentValue === "" ? EMPTY_SENTINEL : currentValue
  const selectedOption = options.find((opt) => opt.value === currentValue)

  const handleChange = (next: unknown) => {
    const str = typeof next === "string" ? next : ""
    const decoded = !str || str === EMPTY_SENTINEL ? "" : str
    if (value === undefined) {
      setInternalValue(decoded)
    }
    onValueChange?.(decoded)
  }

  return (
    <>
      {name ? (
        <input type="hidden" name={name} value={currentValue} required={required} />
      ) : null}
      <Select
        value={encodedValue}
        onValueChange={handleChange}
        disabled={disabled}
      >
        <SelectTrigger
          id={id}
          aria-label={ariaLabel}
          className={cn("w-full bg-background", className)}
        >
          <SelectValue placeholder={placeholder}>
            {selectedOption ? selectedOption.label : placeholder}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {options.map((opt) => {
            const optVal = opt.value === "" ? EMPTY_SENTINEL : opt.value
            return (
              <SelectItem key={optVal} value={optVal}>
                {opt.label}
              </SelectItem>
            )
          })}
        </SelectContent>
      </Select>
    </>
  )
}
