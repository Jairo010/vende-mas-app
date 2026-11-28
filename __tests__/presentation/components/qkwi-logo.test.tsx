import { act, render, screen } from '@testing-library/react-native';
import { colorScheme } from 'nativewind';
import { processColor } from 'react-native';
import type { ReactTestRendererJSON } from 'react-test-renderer';
import { QkwiLogo } from '@/presentation/components/common/qkwi-logo';
import { ScreenHeader } from '@/presentation/components/common/screen-header';
import { es } from '@/shared/i18n/es';
import { useAuthStore } from '@/stores/auth.store';
import { palette } from '@/theme/palette';
import { hslColor } from '@/theme/theme-vars';
import { IN_TEST_COMPANY, TEST_COMPANY } from '../../helpers/session';

const setScheme = (scheme: 'light' | 'dark') =>
  act(async () => {
    colorScheme.set(scheme);
  });

type HostNode = ReactTestRendererJSON;

/** Native SVG paths of the rendered tree. */
function svgPaths(node: HostNode | HostNode[] | null = screen.toJSON() as HostNode): HostNode[] {
  if (!node) return [];
  if (Array.isArray(node)) return node.flatMap((child) => svgPaths(child));
  const own = node.type === 'RNSVGPath' ? [node] : [];
  return [
    ...own,
    ...(node.children ?? []).flatMap((child) => (typeof child === 'string' ? [] : svgPaths(child))),
  ];
}

/** Colors painted by the logo (strokes and fills of every path), as native color numbers. */
const paintedColors = () =>
  new Set(
    svgPaths()
      .flatMap((path) => [path.props.stroke, path.props.fill])
      .filter(Boolean)
      .map((color: { payload: number }) => color.payload),
  );

/** A palette triplet as the native color number react-native-svg sends. */
const nativeColor = (triplet: string) => processColor(hslColor(triplet));

describe('QkwiLogo', () => {
  afterEach(async () => {
    await setScheme('light');
    useAuthStore.setState({ user: null });
  });

  it('keeps the proportions of each variant from its height', async () => {
    await render(
      <>
        <QkwiLogo testID="symbol" variant="symbol" height={50} />
        <QkwiLogo testID="horizontal" variant="horizontal" height={50} />
        <QkwiLogo testID="stacked" variant="stacked" height={50} />
      </>,
    );

    const width = (id: string) => screen.getByTestId(id).props.width as number;
    expect(width('symbol')).toBeCloseTo(50 * (80.6 / 76.6), 1);
    // The horizontal lockup is about five times wider than tall; the stacked one is wider than tall.
    expect(width('horizontal') / 50).toBeGreaterThan(4.5);
    expect(width('horizontal') / 50).toBeLessThan(5.5);
    expect(width('stacked')).toBeGreaterThan(50);
    expect(width('stacked')).toBeLessThan(width('horizontal'));
  });

  it('is announced as the app name', async () => {
    await render(<QkwiLogo testID="logo" />);

    expect(screen.getByTestId('logo').props.accessibilityLabel).toBe(es.common.appName);
  });

  it('draws the wordmark only when the variant has letters', async () => {
    await render(<QkwiLogo variant="symbol" />);
    expect(svgPaths()).toHaveLength(3);

    await render(<QkwiLogo variant="horizontal" />);
    expect(svgPaths()).toHaveLength(5);
  });

  it('paints with the app palette, not the company brand color', async () => {
    useAuthStore.setState({
      user: { ...IN_TEST_COMPANY, company: { ...TEST_COMPANY, brandColor: '#1D4ED8' } },
    } as never);

    await render(<QkwiLogo variant="horizontal" />);

    expect(paintedColors()).toEqual(
      new Set([nativeColor(palette.light.primary), nativeColor(palette.light.foreground)]),
    );
  });

  it('follows dark mode', async () => {
    await setScheme('dark');

    await render(<QkwiLogo variant="horizontal" />);

    expect(paintedColors()).toEqual(
      new Set([nativeColor(palette.dark.primary), nativeColor(palette.dark.foreground)]),
    );
  });

  it('shows only the symbol in a screen header when asked', async () => {
    await render(<ScreenHeader title="Clientes" showLogo />);

    expect(screen.getByTestId('screen-header-logo')).toBeTruthy();
    expect(svgPaths()).toHaveLength(3);
  });

  it('leaves the screen header without logo by default', async () => {
    await render(<ScreenHeader title="Detalle" />);

    expect(screen.queryByTestId('screen-header-logo')).toBeNull();
  });
});
