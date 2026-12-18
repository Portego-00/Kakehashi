import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { Dimensions, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import LevelProgress from '../LevelProgress';
import type { LevelItem } from '../../types/wanikani';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-svg', () => ({ SvgXml: () => null }));
jest.mock('../../utils/radicalSvg', () => ({
  pickBestImage: () => null,
  useRemoteSvg: () => null,
}));
jest.mock('../../utils/theme', () => ({
  useTheme: () => ({
    isDark: true,
    theme: {
      isDark: true,
      cardBackground: '#1c1c1e',
      border: '#333',
      textColor: '#fff',
      textSecondary: '#aaa',
      primary: '#00aaff',
    },
  }),
}));
jest.mock('../../utils/subjectColors', () => ({
  useSubjectColors: () => ({
    radical: '#00aaff',
    kanji: '#dd0093',
    vocabulary: '#882d9e',
  }),
}));

const sampleKanji: LevelItem[] = Array.from({ length: 16 }, (_, idx) => ({
  id: 100 + idx,
  characters: String.fromCharCode(0x4e00 + idx),
  meanings: [`Kanji ${idx}`],
  imageUrl: null,
  isPassed: true,
  item_type: 'kanji',
  srsStage: 5,
}));

it('adjusts kanji row capacity synchronously when safe-area insets or window width change without waiting for onLayout', () => {
  const originalWindow = Dimensions.get('window');
  act(() => Dimensions.set({ window: { ...originalWindow, width: 951, height: 669 } }));

  const makeProps = () => ({
    level: 12,
    completedCount: 16,
    totalCount: 16,
    srsStagesCompleted: 100,
    srsStagesTotal: 200,
    levelTimeRemaining: '3d 9h',
    levelTimeRemainingIsEstimate: false,
    items: sampleKanji,
    onItemPress: jest.fn(),
  });

  try {
    // Render in Duo Landscape with right=0 first (initial onLayout measures 885px inner width)
    const view = render(
      <SafeAreaInsetsContext.Provider value={{ top: 0, right: 0, bottom: 21, left: 0 }}>
        <LevelProgress {...makeProps()} />
      </SafeAreaInsetsContext.Provider>,
    );
    const layoutViews = view.UNSAFE_getAllByType(View).filter((node) => typeof node.props.onLayout === 'function');
    expect(layoutViews.length).toBeGreaterThanOrEqual(2);
    fireEvent(layoutViews[1], 'layout', { nativeEvent: { layout: { width: 885 } } });

    // Count items in the first kanji row before inset shrinks viewport by 84pt
    const getFirstKanjiRowCount = () => {
      const gridContainer = view.UNSAFE_getAllByType(View).filter((node) => typeof node.props.onLayout === 'function')[1];
      const rows = gridContainer.props.children as React.ReactElement[];
      return React.Children.count((rows[0].props as { children: React.ReactNode }).children);
    };
    const wideCount = getFirstKanjiRowCount();
    expect(wideCount).toBe(15);

    // Update safe-area right inset to 84pt WITHOUT firing onLayout yet -> row count must shrink synchronously!
    view.rerender(
      <SafeAreaInsetsContext.Provider value={{ top: 0, right: 84, bottom: 21, left: 0 }}>
        <LevelProgress {...makeProps()} />
      </SafeAreaInsetsContext.Provider>,
    );
    const narrowedCount = getFirstKanjiRowCount();
    expect(narrowedCount).toBeLessThan(wideCount);
    expect(narrowedCount).toBe(13);

    // Rotate to Duo Portrait (669px, right=0) WITHOUT firing onLayout yet -> row count shrinks synchronously again!
    act(() => Dimensions.set({ window: { ...originalWindow, width: 669, height: 951 } }));
    view.rerender(
      <SafeAreaInsetsContext.Provider value={{ top: 0, right: 0, bottom: 83, left: 0 }}>
        <LevelProgress {...makeProps()} />
      </SafeAreaInsetsContext.Provider>,
    );
    const portraitCount = getFirstKanjiRowCount();
    expect(portraitCount).toBeLessThan(narrowedCount);

    view.unmount();
  } finally {
    act(() => Dimensions.set({ window: originalWindow }));
  }
});
