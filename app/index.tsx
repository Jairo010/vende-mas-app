import { Redirect } from 'expo-router';
import { useAuthStore } from '@/stores/auth.store';

/**
 * Root entry ("/"). Signed-in users land on the agenda and the rest on the login, without passing
 * through the signed-in area. The root layout waits for the stored session before rendering this.
 */
export default function IndexScreen() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  return <Redirect href={isAuthenticated ? '/(app)/(tabs)/agenda' : '/(auth)/login'} />;
}
