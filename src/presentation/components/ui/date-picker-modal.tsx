import { useMemo, useState, useEffect } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { ChevronLeft, ChevronRight, X, Calendar as CalendarIcon } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Button } from './button';
import { ModalBottomInset } from './modal-bottom-inset';
import { formatMonthTitle, MonthGrid } from './month-grid';
import { es } from '@/shared/i18n/es';
import { useThemeColorWithAlpha, useThemeColors } from '@/theme';

export interface DatePickerModalProps {
  visible: boolean;
  initialDate?: string | null;
  minDate?: string | null;
  /** Last day that can be picked. */
  maxDate?: string | null;
  /** Days that can be picked; the others stay visible but disabled (e.g. off the route). */
  isDateEnabled?: (date: string) => boolean;
  title?: string;
  onConfirm: (date: string) => void;
  onClose: () => void;
}

const formatToIso = (d: Date): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/** One tap to the days a visit is usually moved to. */
const QUICK_PRESETS = [
  { testID: 'date-preset-today', days: 0, label: es.datePresets.today },
  { testID: 'date-preset-tomorrow', days: 1, label: es.datePresets.tomorrow },
  { testID: 'date-preset-3days', days: 3, label: es.datePresets.inThreeDays },
  { testID: 'date-preset-nextweek', days: 7, label: es.datePresets.inOneWeek },
  { testID: 'date-preset-15days', days: 15, label: es.datePresets.inFifteenDays },
] as const;

const presetDate = (offsetDays: number): string => {
  const target = new Date();
  target.setDate(target.getDate() + offsetDays);
  return formatToIso(target);
};

export function DatePickerModal({
  visible,
  initialDate,
  minDate,
  maxDate,
  isDateEnabled,
  title = 'Seleccionar Fecha',
  onConfirm,
  onClose,
}: DatePickerModalProps) {
  const primaryTintStrong = useThemeColorWithAlpha('primary', 0.18);
  const activeColors = useThemeColors();

  const todayIso = useMemo(() => formatToIso(new Date()), []);

  // What it opens on: never before the first day that can be picked.
  const firstDate = minDate && minDate > todayIso ? minDate : todayIso;

  // Current selected date (YYYY-MM-DD)
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    return initialDate || firstDate;
  });

  // Calendar viewport (year & month, 0-indexed month)
  const [viewYear, setViewYear] = useState<number>(() => {
    if (initialDate) {
      const parts = initialDate.split('-').map(Number);
      if (parts[0] && !isNaN(parts[0])) return parts[0];
    }
    return new Date().getFullYear();
  });

  const [viewMonth, setViewMonth] = useState<number>(() => {
    if (initialDate) {
      const parts = initialDate.split('-').map(Number);
      if (parts[1] && !isNaN(parts[1])) return parts[1] - 1;
    }
    return new Date().getMonth();
  });

  // Sync state on open
  useEffect(() => {
    if (visible) {
      const target = initialDate || firstDate;
      setSelectedDate(target);
      const parts = target.split('-').map(Number);
      if (parts[0] && parts[1]) {
        setViewYear(parts[0]);
        setViewMonth(parts[1] - 1);
      }
    }
  }, [visible, initialDate, firstDate]);

  const handlePrevMonth = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((prev) => prev - 1);
    } else {
      setViewMonth((prev) => prev - 1);
    }
  };

  const handleNextMonth = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((prev) => prev + 1);
    } else {
      setViewMonth((prev) => prev + 1);
    }
  };

  // Quick preset handlers
  const handleQuickPreset = (offsetDays: number) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const iso = presetDate(offsetDays);
    const [year, month] = iso.split('-').map(Number);
    setSelectedDate(iso);
    setViewYear(year);
    setViewMonth(month - 1);
  };

  const viewMonthKey = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
  const isDayDisabled = (date: string) =>
    (minDate ? date < minDate : false) ||
    (maxDate ? date > maxDate : false) ||
    (isDateEnabled ? !isDateEnabled(date) : false);

  const handleSelectDay = (date: string) => {
    void Haptics.selectionAsync().catch(() => {});
    setSelectedDate(date);
  };

  const handleConfirm = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    onConfirm(selectedDate);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <SafeAreaProvider>
        <View className="flex-1 justify-end bg-overlay/60">
          <Pressable className="flex-1" onPress={onClose} />

          <View className="rounded-t-3xl border-t border-border bg-card px-5 pt-4 max-h-[85%]">
            {/* Sheet Handle */}
            <View className="items-center mb-3">
              <View className="h-1.5 w-12 rounded-full bg-muted-foreground/30" />
            </View>

            {/* Header */}
            <View className="flex-row items-center justify-between pb-3 border-b border-border">
              <View className="flex-row items-center">
                <CalendarIcon size={18} color={activeColors.primary} className="mr-2" />
                <Text className="text-lg font-bold text-foreground">{title}</Text>
              </View>
              <Pressable
                testID="close-date-picker-btn"
                onPress={onClose}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                className="p-2 rounded-full bg-muted"
              >
                <X size={18} color={activeColors.foreground} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingTop: 14 }}
            >
              {/* Quick Presets: skipped when only some days can be picked (they would bypass it). */}
              <View className={`flex-row flex-wrap gap-2 mb-4 ${isDateEnabled ? 'hidden' : ''}`}>
                {QUICK_PRESETS.map((preset) => {
                  const date = presetDate(preset.days);
                  if (isDayDisabled(date)) return null;
                  const selected = selectedDate === date;
                  return (
                    <Pressable
                      key={preset.testID}
                      testID={preset.testID}
                      accessibilityRole="button"
                      onPress={() => handleQuickPreset(preset.days)}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                        borderRadius: 8,
                        backgroundColor: selected ? primaryTintStrong : activeColors.muted,
                        borderWidth: 1,
                        borderColor: selected ? activeColors.primary : activeColors.border,
                      }}
                    >
                      <Text
                        className={`text-xs font-semibold ${
                          selected ? 'text-primary' : 'text-foreground'
                        }`}
                      >
                        {preset.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Month & Year Navigation */}
              <View className="flex-row items-center justify-between px-2 py-2 mb-3 bg-muted/40 rounded-xl border border-border">
                <Pressable
                  testID="date-prev-month-btn"
                  onPress={handlePrevMonth}
                  className="p-2 rounded-lg bg-card active:opacity-70 border border-border"
                >
                  <ChevronLeft size={18} color={activeColors.foreground} />
                </Pressable>

                <Text className="text-base font-bold text-foreground">
                  {formatMonthTitle(viewMonthKey)}
                </Text>

                <Pressable
                  testID="date-next-month-btn"
                  onPress={handleNextMonth}
                  className="p-2 rounded-lg bg-card active:opacity-70 border border-border"
                >
                  <ChevronRight size={18} color={activeColors.foreground} />
                </Pressable>
              </View>

              <MonthGrid
                month={viewMonthKey}
                selectedDate={selectedDate}
                today={todayIso}
                onSelectDay={handleSelectDay}
                isDayDisabled={isDayDisabled}
              />
            </ScrollView>

            {/* Action Buttons */}
            <View className="flex-row items-center space-x-3 pt-4">
              <View className="flex-1 mr-2">
                <Button variant="outline" size="default" onPress={onClose}>
                  Cancelar
                </Button>
              </View>
              <View className="flex-1">
                <Button
                  testID="confirm-date-btn"
                  disabled={isDayDisabled(selectedDate)}
                  variant="default"
                  size="default"
                  onPress={handleConfirm}
                >
                  Seleccionar
                </Button>
              </View>
            </View>
            <ModalBottomInset />
          </View>
        </View>
      </SafeAreaProvider>
    </Modal>
  );
}
