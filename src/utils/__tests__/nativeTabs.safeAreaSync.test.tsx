/* eslint-disable @typescript-eslint/no-require-imports -- Jest mock factories load their dependencies locally. */
import React from 'react';
import { act, render } from '@testing-library/react-native';
import { Text, View } from 'react-native';
import {
  SafeAreaFrameContext,
  SafeAreaInsetsContext,
  useSafeAreaFrame,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { DefaultTheme, ThemeProvider } from 'expo-router/react-navigation';
import { NativeTabsView } from 'expo-router/build/native-tabs/NativeTabsView.ios';

type Metrics = {
  insets: { top: number; right: number; bottom: number; left: number };
  frame: { x: number; y: number; width: number; height: number };
};

type TabSpec = {
  name: string;
  title: string;
  probe: string;
  role?: 'search';
  onRender?: () => void;
};

const mockListenerCallbacks = new Map<string, (data: Metrics) => void>();

jest.mock('react-native-safe-area-context', () => {
  const ReactActual = require('react');
  const { View: RNView } = require('react-native');
  const InsetsContext = ReactActual.createContext(null);
  const FrameContext = ReactActual.createContext(null);
  return {
    SafeAreaInsetsContext: InsetsContext,
    SafeAreaFrameContext: FrameContext,
    useSafeAreaInsets: () => ReactActual.useContext(InsetsContext),
    useSafeAreaFrame: () => ReactActual.useContext(FrameContext),
    SafeAreaListener: ({
      onChange,
      children,
      ...rest
    }: {
      onChange: (data: Metrics) => void;
      children?: React.ReactNode;
    }) => {
      const tabKey =
        (children as any)?.props?.children?.props?.children?.props?.options?.title ??
        (children as any)?.props?.options?.title ??
        'unknown';
      mockListenerCallbacks.set(tabKey, onChange);
      return ReactActual.createElement(RNView, rest, children);
    },
    SafeAreaProvider: ({ children }: { children?: React.ReactNode }) => children,
  };
});

jest.mock('react-native-screens', () => {
  const ReactActual = require('react');
  const { View: RNView } = require('react-native');
  return {
    Tabs: {
      Host: ({ children }: { children?: React.ReactNode }) =>
        ReactActual.createElement(RNView, { testID: 'tabs-host' }, children),
      Screen: ({ children, screenKey }: { children?: React.ReactNode; screenKey: string }) =>
        ReactActual.createElement(RNView, { testID: `tab-screen-${screenKey}` }, children),
    },
  };
});

jest.mock('expo-router/build/native-tabs/utils/optionsIconConverter', () => ({
  resolveIconRenderingMode: () => undefined,
  convertOptionsIconToScreensPropsIcon: () => undefined,
}));

jest.mock('expo-router/build/native-tabs/appearance', () => ({
  createStandardAppearanceFromOptions: () => ({}),
  createScrollEdgeAppearanceFromOptions: () => undefined,
}));

jest.mock('expo-router/build/native-tabs/utils/bottomAccessory', () => ({
  useBottomAccessoryFunctionFromBottomAccessories: () => undefined,
}));

function TabMetricsProbe({ name, onRender }: { name: string; onRender?: () => void }) {
  onRender?.();
  const insets = useSafeAreaInsets();
  const frame = useSafeAreaFrame();
  return (
    <View>
      <Text testID={`metrics-${name}`}>
        {`${insets.top},${insets.right},${insets.bottom},${insets.left}|${frame.width}x${frame.height}`}
      </Text>
    </View>
  );
}

function createTabs(specs: TabSpec[]) {
  return specs.map(({ name, title, probe, role, onRender }) => ({
    name,
    routeKey: `${name}-key`,
    options: role ? { title, role } : { title },
    contentRenderer: () => <TabMetricsProbe name={probe} onRender={onRender} />,
  }));
}

function renderNativeTabsTree(
  specs: TabSpec[],
  focusedIndex: number,
  parentInsets: Metrics['insets'],
  parentFrame: Metrics['frame'],
) {
  return (
    <ThemeProvider value={DefaultTheme}>
      <SafeAreaFrameContext.Provider value={parentFrame}>
        <SafeAreaInsetsContext.Provider value={parentInsets}>
          <NativeTabsView
            focusedIndex={focusedIndex}
            provenance={focusedIndex}
            tabs={createTabs(specs)}
            onTabChange={jest.fn()}
          />
        </SafeAreaInsetsContext.Provider>
      </SafeAreaFrameContext.Provider>
    </ThemeProvider>
  );
}

function emitTabMetrics(tabTitle: string, metrics: Metrics) {
  mockListenerCallbacks.get(tabTitle)?.(metrics);
}

beforeEach(() => {
  mockListenerCallbacks.clear();
});

it('syncs focused tab safe-area metrics to inactive tabs offscreen and ignores stale detached updates', () => {
  let homeRenders = 0;
  const specs: TabSpec[] = [
    { name: 'index', title: 'Home', probe: 'home', onRender: () => { homeRenders += 1; } },
    { name: 'progress', title: 'Progress', probe: 'progress' },
    { name: 'search', title: 'Search', probe: 'search', role: 'search' },
  ];
  const parentInsets = { top: 0, right: 0, bottom: 34, left: 0 };
  const parentFrame = { x: 0, y: 0, width: 669, height: 951 };

  const screen = render(renderNativeTabsTree(specs, 0, parentInsets, parentFrame));
  act(() => {
    emitTabMetrics('Home', {
      insets: { top: 0, right: 0, bottom: 83, left: 0 },
      frame: parentFrame,
    });
  });
  expect(screen.getByTestId('metrics-home').props.children).toBe('0,0,83,0|669x951');
  expect(screen.getByTestId('metrics-progress').props.children).toBe('0,0,83,0|669x951');

  screen.rerender(renderNativeTabsTree(specs, 1, parentInsets, parentFrame));
  const landscapeMetrics: Metrics = {
    insets: { top: 0, right: 84, bottom: 21, left: 0 },
    frame: { x: 0, y: 0, width: 951, height: 669 },
  };
  act(() => {
    emitTabMetrics('Progress', landscapeMetrics);
  });
  expect(screen.getByTestId('metrics-progress').props.children).toBe('0,84,21,0|951x669');
  expect(screen.getByTestId('metrics-home').props.children).toBe('0,84,21,0|951x669');

  // Detached stale offscreen report on Home is ignored.
  act(() => {
    emitTabMetrics('Home', {
      insets: { top: 0, right: 0, bottom: 83, left: 0 },
      frame: { x: 0, y: 0, width: 951, height: 669 },
    });
  });
  expect(screen.getByTestId('metrics-home').props.children).toBe('0,84,21,0|951x669');

  // Search tab top bar inset stays local to Search.
  act(() => {
    emitTabMetrics('Search', {
      insets: { top: 96, right: 84, bottom: 21, left: 0 },
      frame: { x: 0, y: 0, width: 951, height: 669 },
    });
  });
  expect(screen.getByTestId('metrics-home').props.children).toBe('0,84,21,0|951x669');
  expect(screen.getByTestId('metrics-search').props.children).toBe('96,84,21,0|951x669');

  screen.rerender(renderNativeTabsTree(specs, 0, parentInsets, parentFrame));
  const rendersBeforeConfirm = homeRenders;
  act(() => {
    emitTabMetrics('Home', landscapeMetrics);
  });
  expect(homeRenders).toBe(rendersBeforeConfirm);
  expect(screen.getByTestId('metrics-home').props.children).toBe('0,84,21,0|951x669');
});

it('recovers from synchronous multi-display background snapshot bursts without dropping restored insets', () => {
  const specs: TabSpec[] = [
    { name: 'index', title: 'Home', probe: 'home' },
    { name: 'progress', title: 'Progress', probe: 'progress' },
  ];
  const coverMetrics: Metrics = {
    insets: { top: 0, right: 84, bottom: 34, left: 0 },
    frame: { x: 0, y: 0, width: 466, height: 678 },
  };
  const screen = render(
    renderNativeTabsTree(specs, 1, coverMetrics.insets, coverMetrics.frame),
  );

  act(() => {
    emitTabMetrics('Progress', coverMetrics);
  });
  expect(screen.getByTestId('metrics-progress').props.children).toBe('0,84,34,0|466x678');

  act(() => {
    emitTabMetrics('Progress', {
      insets: { top: 0, right: 0, bottom: 25, left: 0 },
      frame: coverMetrics.frame,
    });
    emitTabMetrics('Progress', coverMetrics);
  });
  expect(screen.getByTestId('metrics-progress').props.children).toBe('0,84,34,0|466x678');
  expect(screen.getByTestId('metrics-home').props.children).toBe('0,84,34,0|466x678');
});

it('syncs regular tabs when rotating on Search tab or while covered by a pushed stack screen', () => {
  const specs: TabSpec[] = [
    { name: 'index', title: 'Home', probe: 'home' },
    { name: 'search', title: 'Search', probe: 'search', role: 'search' },
  ];
  const portParentInsets = { top: 82, right: 0, bottom: 34, left: 0 };
  const portParentFrame = { x: 0, y: 0, width: 669, height: 951 };
  const screen = render(renderNativeTabsTree(specs, 0, portParentInsets, portParentFrame));

  act(() => {
    emitTabMetrics('Home', {
      insets: { top: 82, right: 0, bottom: 83, left: 0 },
      frame: portParentFrame,
    });
  });
  expect(screen.getByTestId('metrics-home').props.children).toBe('82,0,83,0|669x951');

  screen.rerender(renderNativeTabsTree(specs, 1, portParentInsets, portParentFrame));
  act(() => {
    emitTabMetrics('Search', {
      insets: { top: 0, right: 84, bottom: 72, left: 0 },
      frame: { x: 0, y: 0, width: 951, height: 669 },
    });
  });
  expect(screen.getByTestId('metrics-home').props.children).toBe('0,84,34,0|951x669');
  expect(screen.getByTestId('metrics-search').props.children).toBe('0,84,72,0|951x669');

  screen.rerender(
    renderNativeTabsTree(
      specs,
      0,
      { top: 0, right: 84, bottom: 34, left: 0 },
      { x: 0, y: 0, width: 951, height: 669 },
    ),
  );
  screen.rerender(renderNativeTabsTree(specs, 0, portParentInsets, portParentFrame));
  expect(screen.getByTestId('metrics-home').props.children).toBe('82,0,83,0|669x951');
});

it('does not treat symmetric standard iPhone Landscape as a side rail, never broadcasts Search top:96, and syncs bottom:34->21 changes', () => {
  const specs: TabSpec[] = [
    { name: 'index', title: 'Home', probe: 'home' },
    { name: 'search', title: 'Search', probe: 'search', role: 'search' },
  ];
  const portParentInsets = { top: 59, right: 0, bottom: 34, left: 0 };
  const portParentFrame = { x: 0, y: 0, width: 402, height: 874 };
  const screen = render(renderNativeTabsTree(specs, 0, portParentInsets, portParentFrame));

  act(() => {
    emitTabMetrics('Home', {
      insets: { top: 59, right: 0, bottom: 83, left: 0 },
      frame: portParentFrame,
    });
  });
  expect(screen.getByTestId('metrics-home').props.children).toBe('59,0,83,0|402x874');

  screen.rerender(renderNativeTabsTree(specs, 1, portParentInsets, portParentFrame));
  act(() => {
    emitTabMetrics('Search', {
      insets: { top: 96, right: 62, bottom: 70, left: 62 },
      frame: { x: 0, y: 0, width: 874, height: 402 },
    });
  });
  expect(screen.getByTestId('metrics-home').props.children).toBe('59,62,83,62|874x402');
  expect(screen.getByTestId('metrics-search').props.children).toBe('96,62,70,62|874x402');

  screen.rerender(
    renderNativeTabsTree(
      specs,
      1,
      { top: 0, right: 62, bottom: 21, left: 62 },
      { x: 0, y: 0, width: 874, height: 402 },
    ),
  );
  expect(screen.getByTestId('metrics-home').props.children).toBe('0,62,83,62|874x402');

  const duoLandscapeFrame = { x: 0, y: 0, width: 951, height: 669 };
  screen.rerender(
    renderNativeTabsTree(specs, 0, { top: 0, right: 84, bottom: 34, left: 0 }, duoLandscapeFrame),
  );
  expect(screen.getByTestId('metrics-home').props.children).toBe('0,84,34,0|951x669');
  screen.rerender(
    renderNativeTabsTree(specs, 0, { top: 0, right: 84, bottom: 21, left: 0 }, duoLandscapeFrame),
  );
  expect(screen.getByTestId('metrics-home').props.children).toBe('0,84,21,0|951x669');
});
