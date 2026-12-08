import { Text, View } from 'react-native';
import type { VisitType } from '@/core/types/visit.types';
import { es } from '@/shared/i18n/es';

/** Written out in full so Tailwind sees them. */
const CLASSES: Readonly<Record<VisitType, { box: string; text: string }>> = {
  ORDER: { box: 'bg-visit-order/10', text: 'text-visit-order' },
  COLLECTION: { box: 'bg-visit-collection/10', text: 'text-visit-collection' },
  OPPORTUNITY: { box: 'bg-visit-opportunity/10', text: 'text-visit-opportunity' },
};

/** Sales first, as the CRM agenda lists them. */
export const TASK_TYPE_ORDER: readonly VisitType[] = ['ORDER', 'COLLECTION', 'OPPORTUNITY'];

/** `9V`: how many tasks of a type. The letter tells the type even without the color. */
export function TaskTypeCount({ type, count }: { type: VisitType; count: number }) {
  return (
    <View className={`rounded-md px-1.5 py-0.5 ${CLASSES[type].box}`}>
      <Text
        accessibilityLabel={`${count} ${es.agenda.dayCard.names[type]}`}
        className={`text-sm font-bold ${CLASSES[type].text}`}
      >
        {count}
        {es.agenda.dayCard.letters[type]}
      </Text>
    </View>
  );
}

/** What each letter stands for. */
export function TaskTypeLegend() {
  return (
    <View className="flex-row flex-wrap gap-x-4 gap-y-1">
      {TASK_TYPE_ORDER.map((type) => (
        <Text key={type} className="text-xs text-muted-foreground">
          <Text className={`font-bold ${CLASSES[type].text}`}>
            {es.agenda.dayCard.letters[type]}
          </Text>{' '}
          {es.agenda.dayCard.names[type]}
        </Text>
      ))}
    </View>
  );
}
