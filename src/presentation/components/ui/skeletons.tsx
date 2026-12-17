import type { ReactNode } from 'react';
import { View } from 'react-native';
import { es } from '@/shared/i18n/es';
import { Skeleton } from './skeleton';

/** Widths taken in turns, so the lines do not look like a table. */
const TITLE_WIDTHS = ['w-3/5', 'w-2/5', 'w-1/2', 'w-2/3'] as const;

const times = (count: number) => Array.from({ length: count }, (_, index) => index);

/** A loading block: one "Cargando..." for a screen reader, whatever its shapes. */
function Loading({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <View
      testID="loading-skeleton"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={es.common.loading}
      className={className}
    >
      {children}
    </View>
  );
}

/** Rows like `ListItem`: customers, orders, payments, products. */
export function ListSkeleton({
  rows = 8,
  leading = false,
}: {
  rows?: number;
  /** With the picture or icon at the start of the row. */
  leading?: boolean;
}) {
  return (
    <Loading>
      {times(rows).map((row) => (
        <View
          key={row}
          className={`flex-row items-center bg-card px-4 py-3.5 ${
            row > 0 ? 'border-t border-border' : ''
          }`}
        >
          {leading ? <Skeleton className="mr-3 h-9 w-9" /> : null}
          <View className="flex-1 gap-2">
            <Skeleton className={`h-4 rounded-md ${TITLE_WIDTHS[row % TITLE_WIDTHS.length]}`} />
            <Skeleton className="h-3 w-2/5 rounded-md" />
          </View>
          <Skeleton className="ml-3 h-5 w-14 rounded-full" />
        </View>
      ))}
    </Loading>
  );
}

function TaskCard({ index }: { index: number }) {
  return (
    <View className="flex-row items-center rounded-2xl border border-border bg-card p-4">
      <Skeleton className="mr-3 h-9 w-9" />
      <View className="flex-1 gap-2">
        <Skeleton className={`h-4 rounded-md ${TITLE_WIDTHS[index % TITLE_WIDTHS.length]}`} />
        <Skeleton className="h-3 w-4/5 rounded-md" />
        <Skeleton className="h-5 w-16 rounded-full" />
      </View>
    </View>
  );
}

function SummaryCard() {
  return (
    <View className="gap-3 rounded-2xl border border-border bg-card p-4">
      <Skeleton className="h-3 w-1/4 rounded-md" />
      <Skeleton className="h-5 w-2/5 rounded-md" />
      <Skeleton className="h-2 w-full rounded-full" />
      <View className="flex-row gap-4">
        <Skeleton className="h-3 w-16 rounded-md" />
        <Skeleton className="h-3 w-16 rounded-md" />
        <Skeleton className="h-3 w-16 rounded-md" />
      </View>
    </View>
  );
}

/** How the day goes, like `AgendaSummary`. */
export function SummarySkeleton() {
  return (
    <Loading>
      <SummaryCard />
    </Loading>
  );
}

/** Task cards, under the day's summary when the screen has it. */
export function TaskCardsSkeleton({
  cards = 4,
  summary = false,
}: {
  cards?: number;
  summary?: boolean;
}) {
  return (
    <Loading className="gap-3">
      {summary ? <SummaryCard /> : null}
      {times(cards).map((card) => (
        <TaskCard key={card} index={card} />
      ))}
    </Loading>
  );
}

/** A card with lines of text: documents, figures, data of a record. */
function LinesCard({ lines }: { lines: number }) {
  return (
    <View className="gap-3 rounded-2xl border border-border bg-card p-4">
      <Skeleton className="h-4 w-1/2 rounded-md" />
      {times(lines).map((line) => (
        <View key={line} className="flex-row items-center justify-between">
          <Skeleton className="h-3 w-1/3 rounded-md" />
          <Skeleton className="h-3 w-1/4 rounded-md" />
        </View>
      ))}
    </View>
  );
}

/** Cards one under another, each with the lines given: `[2, 5]` is a short one and a long one. */
export function CardsSkeleton({ cards = [3] }: { cards?: readonly number[] }) {
  return (
    <Loading className="gap-4">
      {cards.map((lines, index) => (
        <LinesCard key={index} lines={lines} />
      ))}
    </Loading>
  );
}

/** A record opened on its own screen: who it is, then its cards. */
export function DetailSkeleton({ cards = [2, 5] }: { cards?: readonly number[] }) {
  return (
    <Loading className="gap-4 p-4">
      <View className="flex-row items-center rounded-2xl border border-border bg-card p-4">
        <Skeleton className="h-12 w-12 rounded-2xl" />
        <View className="ml-3 flex-1 gap-2">
          <Skeleton className="h-5 w-3/5 rounded-md" />
          <Skeleton className="h-3 w-2/5 rounded-md" />
        </View>
      </View>
      {cards.map((lines, index) => (
        <LinesCard key={index} lines={lines} />
      ))}
    </Loading>
  );
}
