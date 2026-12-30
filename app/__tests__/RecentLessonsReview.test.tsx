import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { getStudyMaterials } from '../../src/utils/api';
import { useDashboardData } from '../../src/hooks/useDashboardData';
import type ReviewQuestionScreen from '../../src/components/ReviewQuestionScreen';
import type RecentLessonsResultsScreen from '../../src/components/RecentLessonsResultsScreen';
import { useAuthStore, useSettingsStore } from '../../src/utils/store';
import RecentLessonsReview from '../(app)/recent-lessons-review';

let mockReviewProps: React.ComponentProps<typeof ReviewQuestionScreen>;
let mockResultsProps: React.ComponentProps<typeof RecentLessonsResultsScreen>;

// Mock dependencies
jest.mock('expo-router', () => ({
  router: {
    replace: jest.fn(),
    back: jest.fn(),
    dismissAll: jest.fn(),
  },
  useLocalSearchParams: jest.fn(() => ({ days: '7' })),
}));

jest.mock('../../src/utils/api', () => ({
  getStudyMaterials: jest.fn(),
}));

jest.mock('../../src/contexts/AuthContext', () => ({
  useSession: jest.fn(() => ({ isLoading: false })),
}));

jest.mock('../../src/hooks/useDashboardData', () => ({
  useDashboardData: jest.fn(),
}));

jest.mock('../../src/utils/store', () => ({
  useAuthStore: jest.fn(),
  useSettingsStore: jest.fn(() => ({
    ankiCardMode: false,
    ankiGroupQuestions: false,
    ankiCardModeScope: 'both',
    acceptUserSynonymsAsAnswers: false,
    reviewQuestionOrderEnabled: false,
    meaningFirst: true,
  })),
}));

jest.mock('../../src/utils/theme', () => ({
  useTheme: jest.fn(() => ({
    theme: {
      primary: '#7c3aed',
    },
  })),
}));

jest.mock('../../src/components/ReviewQuestionScreen', () => {
  const React = jest.requireActual('react');
  const { Text, TextInput, TouchableOpacity, View } = jest.requireActual('react-native');

  return function MockReviewQuestionScreen(props: typeof mockReviewProps) {
    mockReviewProps = props;
    const { item, questionType, isWrapUpAvailable, isWrapUpMode, remainingSubjectsCount, onWrapUp } = props;
    const [answer, setAnswer] = React.useState('');
    const [feedback, setFeedback] = React.useState(null);
    const correctAnswer =
      item.subject.data.meanings.find((meaning) => meaning.primary)?.meaning ||
      item.subject.data.meanings[0]?.meaning ||
      '';

    return (
      <View>
        <Text>{questionType === 'meaning' ? 'Meaning' : 'Reading'}</Text>
        <Text>{item.subject.object === 'kanji' ? 'Kanji' : item.subject.object}</Text>
        <Text>{item.subject.data.characters}</Text>
        <TextInput
          placeholder={questionType === 'meaning' ? 'Enter meaning...' : 'Enter reading...'}
          value={answer}
          onChangeText={setAnswer}
        />
        <TouchableOpacity
          onPress={() => {
            setFeedback(
              answer.trim().toLowerCase() === correctAnswer.toLowerCase()
                ? 'correct'
                : 'incorrect',
            );
          }}
        >
          <Text>Submit</Text>
        </TouchableOpacity>
        {feedback === 'correct' ? <Text>Correct! - Next</Text> : null}
        {feedback === 'incorrect' ? (
          <View>
            <Text>Incorrect - Next</Text>
            <Text>Correct answer:</Text>
            <Text>{correctAnswer}</Text>
          </View>
        ) : null}
        {isWrapUpMode ? (
          <TouchableOpacity onPress={onWrapUp}>
            <Text>Wrapping Up ({remainingSubjectsCount} left)</Text>
          </TouchableOpacity>
        ) : isWrapUpAvailable ? (
          <TouchableOpacity onPress={onWrapUp}>
            <Text>Wrap Up ({remainingSubjectsCount} left)</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  };
});

jest.mock('../../src/components/RecentLessonsResultsScreen', () => {
  const React = jest.requireActual('react');
  const { Text } = jest.requireActual('react-native');

  return function MockRecentLessonsResultsScreen(props: typeof mockResultsProps) {
    mockResultsProps = props;
    return <Text>Recent lessons results</Text>;
  };
});

jest.mock('../../src/utils/reviewUtils', () => ({
  prepareReviewData: jest.fn((subjects: any[], assignments: any[]) => {
    // Simple mock implementation that returns formatted review items.
    return subjects.map((subject, index) => ({
      id: index,
      subjectId: subject.id,
      assignmentId: assignments[index]?.id ?? index,
      characters: subject.data.characters,
      meanings: subject.data.meanings,
      readings: subject.data.readings,
      characterImages: subject.data.character_images,
      pronunciationAudios: subject.data.pronunciation_audios,
      type: subject.object,
      srsStage: assignments[index]?.srs_stage,
      meaningQuestion: {
        type: 'meaning',
        itemId: index,
      },
      readingQuestion:
        Array.isArray(subject.data.readings) && subject.data.readings.length > 0
          ? {
              type: 'reading',
              itemId: index,
            }
          : null,
    }));
  }),
  shuffleArray: jest.fn(arr => arr), // Return array unchanged for predictability
}));

// Mock the answer checker to make testing easier
jest.mock('../../src/utils/answerChecker', () => ({
  isAnswerCorrect: jest.fn((answer, _subject, taskType) => {
    if (taskType === 'meaning' && answer.toLowerCase() === 'chinese') {
      return true;
    }
    if (taskType === 'reading' && answer === 'かん') {
      return true;
    }
    return false;
  }),
}));

describe('RecentLessonsReview Screen', () => {
  afterEach(() => { jest.useRealTimers(); });

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    
    // Setup auth store mock
    (useAuthStore as unknown as jest.Mock).mockReturnValue({
      apiToken: 'test-token',
    });

    (useDashboardData as jest.Mock).mockReturnValue({
      isLoading: false,
      dashboardData: {
        assignments: [
          {
            id: 123,
            data: {
              subject_id: 1001,
              subject_type: 'kanji',
              srs_stage: 1,
              started_at: new Date().toISOString(),
              burned_at: null,
              passed_at: null,
            }
          }
        ],
        subjects: [
          {
            id: 1001,
            object: 'kanji',
            data: {
              characters: '漢',
              level: 1,
              meanings: [
                { meaning: 'Chinese', primary: true },
              ],
              readings: [
                { reading: 'かん', primary: true },
              ],
              character_images: [],
              pronunciation_audios: [],
            }
          }
        ],
      },
    });

    (getStudyMaterials as jest.Mock).mockResolvedValue({
      data: [],
    });
  });

  it('should render loading state initially', () => {
    (useDashboardData as jest.Mock).mockReturnValueOnce({
      isLoading: true,
      dashboardData: {
        assignments: [],
        subjects: [],
      },
    });

    const { getByText } = render(<RecentLessonsReview />);
    expect(getByText('Loading recent lessons...')).toBeTruthy();
  });

  it('should load review items and display the first question', async () => {
    const { getByText, getByPlaceholderText } = render(<RecentLessonsReview />);
    
    // Wait for loading to complete
    await waitFor(() => {
      expect(getByText('漢')).toBeTruthy();
    });
    
    // Verify question is displayed
    expect(getByText('Meaning')).toBeTruthy();
    expect(getByText('Kanji')).toBeTruthy();
    expect(getByText('漢')).toBeTruthy();
    expect(getByPlaceholderText('Enter meaning...')).toBeTruthy();
  });

  it('should start once review source data is ready even if the dashboard is still loading', async () => {
    (useDashboardData as jest.Mock).mockReturnValue({
      isLoading: true,
      dashboardData: {
        assignments: [
          {
            id: 123,
            data: {
              subject_id: 1001,
              subject_type: 'kanji',
              srs_stage: 1,
              started_at: new Date().toISOString(),
              burned_at: null,
              passed_at: null,
            },
          },
        ],
        subjects: [
          {
            id: 1001,
            object: 'kanji',
            data: {
              characters: '漢',
              level: 1,
              meanings: [{ meaning: 'Chinese', primary: true }],
              readings: [{ reading: 'かん', primary: true }],
              character_images: [],
              pronunciation_audios: [],
            },
          },
        ],
      },
    });

    const { getByText } = render(<RecentLessonsReview />);

    await waitFor(() => {
      expect(getByText('漢')).toBeTruthy();
      expect(getByText('Meaning')).toBeTruthy();
    });
  });

  it('should handle correct answers properly', async () => {
    const { getByText, getByPlaceholderText } = render(<RecentLessonsReview />);
    
    await waitFor(() => {
      expect(getByText('漢')).toBeTruthy();
    });
    
    // Enter a correct answer
    const inputField = getByPlaceholderText('Enter meaning...');
    fireEvent.changeText(inputField, 'chinese');
    
    // Submit answer
    fireEvent.press(getByText('Submit'));
    
    // Verify correct feedback
    await waitFor(() => {
      expect(getByText('Correct! - Next')).toBeTruthy();
    });
  });

  it('should handle incorrect answers properly', async () => {
    const { getByText, getByPlaceholderText } = render(<RecentLessonsReview />);
    
    await waitFor(() => {
      expect(getByText('漢')).toBeTruthy();
    });
    
    // Enter an incorrect answer
    const inputField = getByPlaceholderText('Enter meaning...');
    fireEvent.changeText(inputField, 'wrong');
    
    // Submit answer
    fireEvent.press(getByText('Submit'));
    
    // Verify incorrect feedback and showing correct answer
    await waitFor(() => {
      expect(getByText('Incorrect - Next')).toBeTruthy();
      expect(getByText('Correct answer:')).toBeTruthy();
      expect(getByText('Chinese')).toBeTruthy();
    });
  });

  function renderTwelveReviews() {
    const subjects = Array.from({ length: 12 }, (_, index) => ({
      id: 1001 + index,
      object: 'kanji',
      data: {
        characters: `漢${index}`,
        level: 1,
        meanings: [
          { meaning: `Chinese ${index}`, primary: true },
        ],
        readings: [
          { reading: 'かん', primary: true },
        ],
        character_images: [],
        pronunciation_audios: [],
      },
    }));
    const assignments = subjects.map((subject, index) => ({
      id: 123 + index,
      data: {
        subject_id: subject.id,
        subject_type: 'kanji',
        srs_stage: 1,
        started_at: new Date().toISOString(),
        burned_at: null,
        passed_at: null,
      },
    }));

    (useDashboardData as jest.Mock).mockReturnValue({
      isLoading: false,
      dashboardData: {
        assignments,
        subjects,
      },
    });

    return render(<RecentLessonsReview />);
  }

  it('should toggle recent lesson wrap up back to the full queue', async () => {
    const { getByText } = renderTwelveReviews();

    await waitFor(() => {
      expect(getByText('Wrap Up (12 left)')).toBeTruthy();
    });

    fireEvent.press(getByText('Wrap Up (12 left)'));

    await waitFor(() => {
      expect(getByText('Wrapping Up (10 left)')).toBeTruthy();
    });

    fireEvent.press(getByText('Wrapping Up (10 left)'));

    await waitFor(() => {
      expect(getByText('Wrap Up (12 left)')).toBeTruthy();
    });
  });

  it('keeps ten pending readings plus the current subject when wrapping up', async () => {
    const screen = renderTwelveReviews();
    await screen.findByText('Wrap Up (12 left)');
    const random = jest.spyOn(Math, 'random').mockReturnValue(0.99);
    try {
      // Send every missed reading to the back of the queue.
      for (let i = 0; i < 10; i++) {
        act(() => mockReviewProps.onAnswer(mockReviewProps.item, 'meaning', true, false, false));
        act(() => mockReviewProps.onAnswer(mockReviewProps.item, 'reading', false, true, false));
      }
      const current = mockReviewProps.item.id;
      fireEvent.press(screen.getByText('Wrap Up (12 left)'));
      expect(screen.getByText('Wrapping Up (11 left)')).toBeTruthy();
      expect(mockReviewProps.item.id).toBe(current);
    } finally {
      random.mockRestore();
    }
  });
  it('restores a grouped final recent-lesson card and its first-attempt statistics', async () => {
    (useSettingsStore as unknown as jest.Mock).mockReturnValue({
      ankiCardMode: true, ankiUndoEnabled: true, ankiGroupQuestions: true, ankiCardModeScope: 'both',
    });
    const screen = render(<RecentLessonsReview />);
    await screen.findByText('漢');
    const grade = () => {
      const card = mockReviewProps;
      act(() => {
        card.onAnswer(card.item, 'meaning', true, false, true);
        card.onAnswer(card.item, 'reading', true, false, true);
      });
    };
    grade();
    expect(mockReviewProps.extraStudyComplete).toBe(true);
    act(() => jest.advanceTimersByTime(1000));
    await screen.findByText('Recent lessons results');
    expect(mockResultsProps.onUndoLastAnswer).toBeDefined();
    await act(async () => mockResultsProps.onUndoLastAnswer?.());
    expect(mockReviewProps.currentItem).toBe(0);
    expect(mockReviewProps.completedCount).toBe(0);
    expect(mockReviewProps.onUndoLastAnswer).toBeUndefined();
    grade();
    expect(mockReviewProps.extraStudyComplete).toBe(true);
    act(() => jest.advanceTimersByTime(1000));
    await screen.findByText('Recent lessons results');
    expect(mockResultsProps.answerStats).toMatchObject({ answered: 2, correct: 2, meaningAttempts: 1, readingAttempts: 1 });
  });

});
