import { type RadicalMatchInfo, limitSearchResults } from "../../shared/radicalSearch";
import { rankSubjectsByQuery } from "../utils/subjectSearch";
import { RadicalMatch } from "./RadicalMatch";
import { Ionicons } from '@expo/vector-icons';
import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import { resolveFixedHeaderTopPadding, useOptionalSafeAreaInsets } from "../utils/safe-area";
import { WaniKaniItemType } from '../types/wanikani';
import { fetchAllPages, getSubjects, Subject } from '../utils/api';
import {
  checkSubjectsCacheHealth,
  repairSubjectsCache,
  type CacheHealthStatus
} from '../utils/cache';
import { fontStyles } from '../utils/fonts';
import { getSubjectTypeColor } from '../utils/subjectColors';
import { useAuthStore } from '../utils/store';
import { useTheme } from '../utils/theme';

interface SearchResult {
  radicalMatch?: RadicalMatchInfo;
  id: number;
  characters: string;
  meaning: string;
  type: WaniKaniItemType;
  level: number;
}

interface SearchModalProps {
  visible: boolean;
  onClose: () => void;
}

// Adaptive debounce - longer delay for shorter queries to reduce API calls
function useAdaptiveDebounce(value: string, baseDelay: number) {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    // Longer delay for shorter queries to reduce performance impact
    const delay = value.length <= 1 ? baseDelay * 3 : 
                  value.length <= 2 ? baseDelay * 2 : 
                  baseDelay;
    
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(handler);
    };
  }, [value, baseDelay]);

  return debouncedValue;
}

export default function SearchModal({ visible, onClose }: SearchModalProps) {
  const { theme } = useTheme();
  const insets = useOptionalSafeAreaInsets();
  const { apiToken } = useAuthStore();
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingSubjects, setIsLoadingSubjects] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [allSubjects, setAllSubjects] = useState<Subject[] | null>(null);
  const [cacheHealthStatus, setCacheHealthStatus] = useState<CacheHealthStatus | null>(null);
  const [isRepairing, setIsRepairing] = useState(false);

  const debouncedSearchQuery = useAdaptiveDebounce(searchQuery, 300);

  // Load all subjects when modal opens (once per session)
  useEffect(() => {
    if (visible && !allSubjects && apiToken) {
      loadAllSubjects();
    }
  }, [visible, apiToken, allSubjects]);

  // Reset search state when modal opens/closes
  useEffect(() => {
    if (visible) {
      setSearchQuery('');
      setSearchResults([]);
      setError(null);
    }
  }, [visible]);

  // Perform search when debounced query changes
  useEffect(() => {
    if (!visible || !allSubjects || !debouncedSearchQuery.trim()) {
      setSearchResults([]);
      setIsLoading(false);
      return;
    }

    performSearch(debouncedSearchQuery.trim());
  }, [debouncedSearchQuery, visible, allSubjects]);

  // Function to fetch all subjects from API (used for cache repair)
  const fetchAllSubjectsFromApi = useCallback(async (token: string) => {
    const initialResponse = await getSubjects(token, {}, { skipCollectionCache: true });
    const completeResponse = await fetchAllPages(initialResponse, token);
    return {
      data: completeResponse.data,
      data_updated_at: completeResponse.data_updated_at
    };
  }, []);

  // Handle cache repair
  const handleRepairCache = useCallback(async () => {
    if (!apiToken) return;

    setIsRepairing(true);
    setError(null);

    try {
      const result = await repairSubjectsCache(apiToken, fetchAllSubjectsFromApi);

      if (result.success) {
        setCacheHealthStatus(result.newStatus || null);

        // Reload subjects after repair
        if (result.action === 'refetched' && result.newStatus?.isHealthy) {
          const response = await getSubjects(apiToken, {}, { skipCollectionCache: true });
          setAllSubjects(response.data);
        }

        Alert.alert(
          'Cache Repaired',
          result.message,
          [{ text: 'OK' }]
        );
      } else {
        setError(`Cache repair failed: ${result.message}`);
        Alert.alert(
          'Repair Failed',
          result.message,
          [{ text: 'OK' }]
        );
      }
    } catch {
      setError('Failed to repair cache. Please try again.');
      Alert.alert(
        'Error',
        'Failed to repair cache. Please try again later.',
        [{ text: 'OK' }]
      );
    } finally {
      setIsRepairing(false);
    }
  }, [apiToken, fetchAllSubjectsFromApi]);

  const loadAllSubjects = useCallback(async () => {
    if (!apiToken) return;

    setIsLoadingSubjects(true);
    setError(null);

    try {
      // First check cache health
      const healthStatus = await checkSubjectsCacheHealth();
      setCacheHealthStatus(healthStatus);

      if (!healthStatus.isHealthy) {

        // Offer to repair automatically if there are critical issues
        const hasCriticalIssues = healthStatus.issues.some(i => i.severity === 'critical');

        if (hasCriticalIssues) {
          Alert.alert(
            'Cache Corrupted',
            'The search cache appears to be corrupted. Would you like to repair it now? This will download fresh data from WaniKani.',
            [
              {
                text: 'Repair Now',
                onPress: () => handleRepairCache(),
              },
              {
                text: 'Try Anyway',
                style: 'cancel',
                onPress: async () => {
                  // Try to load anyway
                  try {
                    const response = await getSubjects(apiToken, {}, { skipCollectionCache: true });
                    setAllSubjects(response.data);
                  } catch {
                    setError('Failed to load subjects. Try repairing the cache.');
                  }
                },
              },
            ]
          );
          setIsLoadingSubjects(false);
          return;
        }
      }

      const response = await getSubjects(apiToken, {}, { skipCollectionCache: true });
      setAllSubjects(response.data);
    } catch {
      setError('Failed to load subjects for search. Please try again.');
    } finally {
      setIsLoadingSubjects(false);
    }
  }, [apiToken, handleRepairCache]);

  const performSearch = useCallback((query: string) => {
    if (!allSubjects) return;

    setIsLoading(true);
    
    // Use setTimeout to avoid blocking the UI
    setTimeout(() => {
      try {
        const maxResults = query.length <= 2 ? 25 : 50;
        const results = limitSearchResults(rankSubjectsByQuery(allSubjects, query), maxResults)
          .map(({ subject, radicalMatch }) => ({
            id: subject.id,
            characters: subject.data.characters || subject.data.meanings[0]?.meaning || '',
            meaning: subject.data.meanings.find(m => m.primary)?.meaning || subject.data.meanings[0]?.meaning || '',
            type: subject.object as WaniKaniItemType,
            level: subject.data.level || 1,
            radicalMatch,
          }));
        setSearchResults(results);
      } catch {
        setError('Search failed. Please try again.');
      } finally {
        setIsLoading(false);
      }
    }, 0);
  }, [allSubjects]);

  const handleSubjectPress = useCallback((subjectId: number) => {
    // Close the search modal first, then navigate to subject details
    // This is necessary because React Native modals block navigation
    onClose();
    router.push(`/subject/${subjectId}`);
  }, [onClose, router]);

  const getItemColor = (type: WaniKaniItemType) => {
    return getSubjectTypeColor(type);
  };

  const renderSearchResult = ({ item }: { item: SearchResult }) => (
    <TouchableOpacity 
      style={[styles.itemContainer, { backgroundColor: theme.cardBackground }]} 
      activeOpacity={0.7}
      onPress={() => handleSubjectPress(item.id)}
    >
      <View style={[
        styles.itemBox, 
        { backgroundColor: getItemColor(item.type) },
        (item.type === 'vocabulary' || item.type === 'kana_vocabulary') && 
        item.characters && item.characters.length > 1 && 
        { width: 48 + (item.characters.length - 2) * 24 + 16 }
      ]}>
        <Text 
          style={[styles.itemCharacter, fontStyles.japaneseText]}
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          {item.characters || item.meaning}
        </Text>
      </View>
      <View style={styles.itemDetails}>
        <Text style={[styles.itemMeaning, { color: theme.textColor }, item.radicalMatch && { paddingRight: 26 }]}>{item.meaning}</Text>
        <RadicalMatch match={item.radicalMatch} />
        <View style={styles.itemMetadata}>
          <Text style={[styles.itemType, { color: theme.textSecondary }]}>{item.type}</Text>
          <Text style={[styles.itemLevel, { color: theme.textLight }]}>Level {item.level}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );

  const flatListData = useMemo(() => searchResults, [searchResults]);

  // Show loading/repairing state if subjects haven't been loaded yet
  if (isLoadingSubjects || isRepairing) {
    return (
      <Modal
        visible={visible}
        animationType="fade"
        statusBarTranslucent
        onRequestClose={onClose}
      >
        <View style={[styles.container, { backgroundColor: theme.backgroundColor }]}>
          <View
            style={[
              styles.header,
              {
                backgroundColor: theme.headerBackground,
                paddingTop: resolveFixedHeaderTopPadding(insets.top),
                paddingLeft: 16 + insets.left,
                paddingRight: 16 + insets.right,
              },
            ]}
          >
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeButton}
              activeOpacity={0.7}
            >
              <Ionicons name="close" size={24} color={theme.headerText} />
            </TouchableOpacity>
            <Text style={[styles.headerTitle, { color: theme.headerText }]}>Search</Text>
          </View>

          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={theme.primary} />
            <Text style={[styles.loadingText, { color: theme.textSecondary }]}>
              {isRepairing ? 'Repairing cache...' : 'Loading subjects for search...'}
            </Text>
            {isRepairing && (
              <Text style={[styles.loadingSubtext, { color: theme.textLight }]}>
                This may take a moment
              </Text>
            )}
          </View>
        </View>
      </Modal>
    );
  }

  return (
    <Modal
      visible={visible}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={[styles.container, { backgroundColor: theme.backgroundColor }]}>
        {/* Header */}
        <View
          style={[
            styles.header,
            {
              backgroundColor: theme.headerBackground,
              paddingTop: resolveFixedHeaderTopPadding(insets.top),
              paddingLeft: 16 + insets.left,
              paddingRight: 16 + insets.right,
            },
          ]}
        >
          <TouchableOpacity 
            onPress={onClose} 
            style={styles.closeButton}
            activeOpacity={0.7}
          >
            <Ionicons name="close" size={24} color={theme.headerText} />
          </TouchableOpacity>
          
          <View style={[styles.searchInputContainer, { backgroundColor: theme.cardBackground }]}>
            <Ionicons name="search" size={20} color={theme.textSecondary} style={styles.searchIcon} />
            <TextInput
              style={[styles.searchInput, { color: theme.textColor }]}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Kanji, vocab, meanings, or radicals"
              placeholderTextColor={theme.textSecondary}
              autoFocus
              autoCorrect={false}
              returnKeyType="search"
              clearButtonMode="while-editing"
            />
          </View>
        </View>

        {/* Content */}
        <KeyboardAvoidingView
          style={[
            styles.content,
            {
              paddingLeft: insets.left,
              paddingRight: insets.right,
              paddingBottom: insets.bottom,
            },
          ]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {!allSubjects ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="download-outline" size={64} color={theme.textLight} />
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                Loading search data...
              </Text>
            </View>
          ) : !searchQuery.trim() ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="search-outline" size={64} color={theme.textLight} />
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                Search for kanji, vocabulary, or meanings
              </Text>
              <Text style={[styles.emptySubtext, { color: theme.textLight }]}>
                Type Japanese characters or English meanings
              </Text>
            </View>
          ) : isLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={theme.primary} />
              <Text style={[styles.loadingText, { color: theme.textSecondary }]}>
                Searching...
              </Text>
            </View>
          ) : error ? (
            <View style={styles.errorContainer}>
              <Ionicons name="alert-circle-outline" size={48} color={theme.error} />
              <Text style={[styles.errorText, { color: theme.error }]}>{error}</Text>
              <View style={styles.errorButtonsContainer}>
                <TouchableOpacity
                  style={[styles.retryButton, { backgroundColor: theme.primary }]}
                  onPress={() => loadAllSubjects()}
                  activeOpacity={0.7}
                >
                  <Text style={styles.retryButtonText}>Retry</Text>
                </TouchableOpacity>
                {cacheHealthStatus && !cacheHealthStatus.isHealthy && (
                  <TouchableOpacity
                    style={[styles.repairButton, { backgroundColor: '#ff9500' }]}
                    onPress={handleRepairCache}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="build-outline" size={16} color="white" style={styles.repairIcon} />
                    <Text style={styles.retryButtonText}>Repair Cache</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ) : searchResults.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="file-tray-outline" size={48} color={theme.textLight} />
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                No results found
              </Text>
              <Text style={[styles.emptySubtext, { color: theme.textLight }]}>
                Try searching with different terms
              </Text>
            </View>
          ) : (
            <>
              <View style={styles.resultsHeader}>
                <Text style={[styles.resultsCount, { color: theme.textSecondary }]}>
                  {searchResults.length} result{searchResults.length !== 1 ? 's' : ''}
                </Text>
              </View>
              <FlashList
                data={flatListData}
                renderItem={renderSearchResult}
                keyExtractor={item => item.id.toString()}
                contentContainerStyle={styles.listContent}
                keyboardShouldPersistTaps="handled"
              />
            </>
          )}
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 60,
    paddingBottom: 16,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginLeft: 12,
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchInputContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    marginLeft: 12,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    height: 44,
  },
  content: {
    flex: 1,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    marginTop: 16,
    textAlign: 'center',
  },
  emptySubtext: {
    fontSize: 14,
    marginTop: 8,
    textAlign: 'center',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  errorText: {
    fontSize: 16,
    textAlign: 'center',
    marginTop: 16,
    marginBottom: 24,
  },
  retryButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  repairButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
  },
  repairIcon: {
    marginRight: 8,
  },
  retryButtonText: {
    color: 'white',
    fontWeight: '600',
    fontSize: 16,
  },
  errorButtonsContainer: {
    alignItems: 'center',
  },
  loadingSubtext: {
    marginTop: 8,
    fontSize: 14,
  },
  resultsHeader: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  resultsCount: {
    fontSize: 14,
    fontWeight: '500',
  },
  listContent: {
    paddingHorizontal: 16,
  },
  itemContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    marginBottom: 8,
    borderRadius: 8,
    shadowColor: "rgba(0,0,0,0.1)",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.8,
    shadowRadius: 2,
    elevation: 1,
  },
  itemBox: {
    width: 48,
    height: 48,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  itemCharacter: {
    fontSize: 20,
    fontWeight: 'bold',
    color: 'white',
    textAlign: 'center',
  },
  itemDetails: {
    flex: 1,
  },
  itemMeaning: {
    fontSize: 16,
    fontWeight: '500',
  },
  itemMetadata: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  itemType: {
    fontSize: 12,
    textTransform: 'capitalize',
    marginRight: 8,
  },
  itemLevel: {
    fontSize: 12,
  },
}); 
