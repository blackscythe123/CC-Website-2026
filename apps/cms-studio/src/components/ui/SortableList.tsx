"use client";

import type { CSSProperties, ReactNode } from "react";
import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";

/**
 * A drag-and-drop sortable list with a drag handle on each row (mouse, touch and keyboard).
 * Rows keep their own up/down arrows for people who prefer buttons. `onMove(from, to)` reports the drop;
 * callers usually replay it as arrow moves with `dragSteps` so their own rules still apply.
 */
export default function SortableList<T>({
  items,
  getId,
  onMove,
  renderItem,
  label,
  disabled = false,
  itemDisabled,
  className = "space-y-3",
}: {
  items: readonly T[];
  getId: (item: T, index: number) => string;
  onMove: (from: number, to: number) => void;
  renderItem: (item: T, index: number, handle: ReactNode) => ReactNode;
  /** What one row is, for the handle's label ("section", "person"…). */
  label: (item: T, index: number) => string;
  disabled?: boolean;
  /** Rows that can not be dragged (e.g. an item marked for removal). */
  itemDisabled?: (item: T, index: number) => boolean;
  className?: string;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  const ids = items.map((item, i) => getId(item, i));
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = ids.indexOf(String(e.active.id));
    const to = ids.indexOf(String(e.over.id));
    if (from >= 0 && to >= 0) onMove(from, to);
  };
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy} disabled={disabled}>
        <ul className={className}>
          {items.map((item, i) => (
            <SortableRow key={ids[i]} id={ids[i]} label={label(item, i)} disabled={disabled || Boolean(itemDisabled?.(item, i))}>
              {(handle) => renderItem(item, i, handle)}
            </SortableRow>
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

function SortableRow({ id, label, disabled, children }: { id: string; label: string; disabled: boolean; children: (handle: ReactNode) => ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id, disabled });
  const style: CSSProperties = { transform: CSS.Transform.toString(transform), transition, position: "relative", zIndex: isDragging ? 10 : undefined, opacity: isDragging ? 0.85 : undefined };
  const handle = (
    <button
      type="button"
      ref={setActivatorNodeRef}
      {...attributes}
      {...listeners}
      disabled={disabled}
      aria-label={`Drag to reorder ${label}`}
      title="Drag to reorder, or use the arrows"
      className="inline-flex h-8 w-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-text active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-40"
    >
      <GripVertical className="h-4 w-4" aria-hidden />
    </button>
  );
  return (
    <li ref={setNodeRef} style={style} className={isDragging ? "rounded-lg shadow-card ring-2 ring-[var(--color-primary,currentColor)]" : undefined}>
      {children(handle)}
    </li>
  );
}
