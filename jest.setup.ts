import '@testing-library/jest-native/extend-expect';

// Mock react-native-worklets
jest.mock('react-native-worklets', () => ({}));

// Mock react-native-reanimated
jest.mock('react-native-reanimated', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View, Text } = require('react-native');

  const mockAnimationBuilder = {
    duration: () => mockAnimationBuilder,
    delay: () => mockAnimationBuilder,
    springify: () => mockAnimationBuilder,
    damping: () => mockAnimationBuilder,
  };

  return {
    __esModule: true,
    default: {
      View,
      Text,
      createAnimatedComponent: (component: unknown) => component,
    },
    useSharedValue: (init: unknown) => ({ value: init }),
    useAnimatedStyle: (fn: () => Record<string, unknown>) => fn() || {},
    withTiming: (toValue: unknown) => toValue,
    withSpring: (toValue: unknown) => toValue,
    withRepeat: (toValue: unknown) => toValue,
    withDelay: (_delay: number, toValue: unknown) => toValue,
    FadeInDown: mockAnimationBuilder,
    FadeInUp: mockAnimationBuilder,
    FadeOutUp: mockAnimationBuilder,
    SlideInLeft: mockAnimationBuilder,
    SlideInRight: mockAnimationBuilder,
  };
});

// Mock safe-area-context
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaProvider: ({ children }: { children: unknown }) => children,
}));

// Mock expo-secure-store
const mockSecureStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockSecureStore.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockSecureStore.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockSecureStore.delete(key);
  }),
}));

// Mock expo-haptics
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn().mockResolvedValue(undefined),
  notificationAsync: jest.fn().mockResolvedValue(undefined),
  selectionAsync: jest.fn().mockResolvedValue(undefined),
  ImpactFeedbackStyle: {
    Light: 'light',
    Medium: 'medium',
    Heavy: 'heavy',
  },
  NotificationFeedbackType: {
    Success: 'success',
    Warning: 'warning',
    Error: 'error',
  },
}));

// Mock expo-router
jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
  }),
  useSegments: () => ['(auth)'],
  useNavigation: () => ({ isFocused: () => true }),
  Link: 'Link',
}));

// Mock expo-location
jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: jest
    .fn()
    .mockResolvedValue({ status: 'granted', granted: true, canAskAgain: true }),
  requestForegroundPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  getCurrentPositionAsync: jest.fn().mockResolvedValue({
    coords: {
      latitude: -0.180653,
      longitude: -78.467834,
      altitude: 2800,
      accuracy: 5,
      altitudeAccuracy: 5,
      heading: 0,
      speed: 0,
    },
    timestamp: Date.now(),
  }),
  LocationAccuracy: {
    Lowest: 1,
    Low: 2,
    Balanced: 3,
    High: 4,
    Highest: 5,
    BestForNavigation: 6,
  },
}));

// Mock expo-image-picker
jest.mock('expo-image-picker', () => ({
  getCameraPermissionsAsync: jest
    .fn()
    .mockResolvedValue({ status: 'granted', granted: true, canAskAgain: true }),
  requestCameraPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  requestMediaLibraryPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  launchCameraAsync: jest.fn().mockResolvedValue({
    canceled: false,
    assets: [
      {
        uri: 'file:///mock/image.jpg',
        width: 800,
        height: 600,
        type: 'image',
        fileName: 'image.jpg',
        fileSize: 1024 * 100,
      },
    ],
  }),
  launchImageLibraryAsync: jest.fn().mockResolvedValue({
    canceled: false,
    assets: [
      {
        uri: 'file:///mock/gallery.jpg',
        width: 800,
        height: 600,
        type: 'image',
        fileName: 'gallery.jpg',
        fileSize: 1024 * 100,
      },
    ],
  }),
  MediaTypeOptions: {
    All: 'All',
    Images: 'Images',
    Videos: 'Videos',
  },
}));

// Mock expo-crypto (UUIDs for offline-created entities)
jest.mock('expo-crypto', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  randomUUID: () => require('crypto').randomUUID(),
}));

// Mock NetInfo with the library's official mock
jest.mock('@react-native-community/netinfo', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

// expo-sqlite is native: repository tests use sql.js through __tests__/helpers/test-database
jest.mock('expo-sqlite', () => ({
  openDatabaseSync: jest.fn(() => {
    throw new Error('expo-sqlite is not available in tests: use createTestDatabase()');
  }),
}));

// Mock expo-file-system (photos copied for offline upload)
jest.mock('expo-file-system', () => {
  class MockFile {
    uri: string;
    exists = false;
    constructor(...parts: unknown[]) {
      this.uri = parts
        .map((part) => (typeof part === 'string' ? part : String((part as { uri?: string }).uri)))
        .join('/');
    }
    copy = jest.fn().mockResolvedValue(undefined);
    delete = jest.fn();
  }
  class MockDirectory extends MockFile {
    create = jest.fn();
  }
  return { File: MockFile, Directory: MockDirectory, Paths: { document: 'file:///documents' } };
});

// Mock sonner-native (global toasts render in a native overlay)
jest.mock('sonner-native', () => ({
  Toaster: () => null,
  toast: Object.assign(jest.fn(), { success: jest.fn(), error: jest.fn(), info: jest.fn() }),
}));

// Mock @gorhom/bottom-sheet with the library's official mock
jest.mock('@gorhom/bottom-sheet', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@gorhom/bottom-sheet/mock'),
);

// Mock react-native-keyboard-controller with the library's official mock
jest.mock('react-native-keyboard-controller', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('react-native-keyboard-controller/jest'),
);

// Navigation ignores a second move for a moment (app ADR 0029): each test starts free.
beforeEach(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@/shared/hooks/use-app-router').resetNavigationLock();
});
