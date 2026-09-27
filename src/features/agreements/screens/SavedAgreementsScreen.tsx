import React, {useCallback, useRef} from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  StyleSheet,
  Platform,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useFocusEffect} from '@react-navigation/native';
import {useSavedAgreements} from '../hooks/useSavedAgreements';
import {AgreementCard} from '../components/AgreementCard';
import {SavedFileGroup, FileType} from '../../../services/api/endpoints/agreements.api';
import {Colors} from '../../../theme/colors';
import {Spacing, Radius} from '../../../theme/spacing';
import {FontSize} from '../../../theme/typography';

const FILTERS = [
  {key: 'all', label: 'All'},
  {key: 'saved', label: 'Saved'},
  {key: 'draft', label: 'Draft'},
  {key: 'pending_approval', label: 'Pending'},
  {key: 'approved_salesman', label: 'Approved'},
  {key: 'finalized', label: 'Finalized'},
];

const OWNERSHIP_FILTERS = [
  {key: 'all' as const, label: 'All Agreements'},
  {key: 'mine' as const, label: 'My Agreements'},
];

const SOURCE_FILTERS = [
  {key: 'all' as const, label: 'All Sources', icon: 'layers-outline'},
  {key: 'migrated' as const, label: 'Migrated', icon: 'cloud-download-outline'},
  {key: 'local' as const, label: 'Created Here', icon: 'document-outline'},
];

function SearchBar({
  value,
  onChange,
}: {
  value: string;
  onChange: (t: string) => void;
}) {
  return (
    <View style={styles.searchRow}>
      <Ionicons name="search-outline" size={18} color={Colors.textMuted} />
      <TextInput
        style={styles.searchInput}
        placeholder="Search agreements..."
        placeholderTextColor={Colors.textMuted}
        value={value}
        onChangeText={onChange}
        autoCapitalize="none"
        autoCorrect={false}
        clearButtonMode="while-editing"
        returnKeyType="search"
      />
    </View>
  );
}

function FilterChips({
  active,
  onSelect,
}: {
  active: string;
  onSelect: (k: string) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.filtersContent}
      style={styles.filtersRow}>
      {FILTERS.map(f => (
        <TouchableOpacity
          key={f.key}
          onPress={() => onSelect(f.key)}
          style={[styles.chip, f.key === active && styles.chipActive]}>
          <Text
            style={[styles.chipText, f.key === active && styles.chipTextActive]}>
            {f.label}
          </Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

function OwnershipChips({
  active,
  onSelect,
}: {
  active: 'all' | 'mine';
  onSelect: (k: 'all' | 'mine') => void;
}) {
  return (
    <View style={styles.ownershipRow}>
      {OWNERSHIP_FILTERS.map(f => (
        <TouchableOpacity
          key={f.key}
          onPress={() => onSelect(f.key)}
          style={[
            styles.ownershipChip,
            f.key === active && styles.ownershipChipActive,
          ]}>
          <Ionicons
            name={f.key === 'mine' ? 'person' : 'people'}
            size={14}
            color={f.key === active ? Colors.textWhite : Colors.textSecondary}
          />
          <Text
            style={[
              styles.ownershipChipText,
              f.key === active && styles.ownershipChipTextActive,
            ]}>
            {f.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

function SourceChips({
  active,
  onSelect,
}: {
  active: 'all' | 'migrated' | 'local';
  onSelect: (k: 'all' | 'migrated' | 'local') => void;
}) {
  return (
    <View style={styles.ownershipRow}>
      {SOURCE_FILTERS.map(f => (
        <TouchableOpacity
          key={f.key}
          onPress={() => onSelect(f.key)}
          style={[
            styles.ownershipChip,
            f.key === active && styles.ownershipChipActive,
          ]}>
          <Ionicons
            name={f.icon}
            size={14}
            color={f.key === active ? Colors.textWhite : Colors.textSecondary}
          />
          <Text
            style={[
              styles.ownershipChipText,
              f.key === active && styles.ownershipChipTextActive,
            ]}>
            {f.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

function EmptyState({
  hasSearch,
  hasFilter,
  error,
  onRetry,
}: {
  hasSearch: boolean;
  hasFilter: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  if (error) {
    return (
      <View style={styles.emptyState}>
        <Ionicons name="warning-outline" size={52} color={Colors.statusPending} />
        <Text style={styles.emptyTitle}>Connection Error</Text>
        <Text style={styles.emptySub}>{error}</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={onRetry}>
          <Text style={styles.retryText}>Try Again</Text>
        </TouchableOpacity>
      </View>
    );
  }
  if (hasSearch || hasFilter) {
    return (
      <View style={styles.emptyState}>
        <Ionicons name="search-outline" size={52} color={Colors.textMuted} />
        <Text style={styles.emptyTitle}>No Results</Text>
        <Text style={styles.emptySub}>Try a different search or filter</Text>
      </View>
    );
  }
  return (
    <View style={styles.emptyState}>
      <Ionicons name="documents-outline" size={52} color={Colors.textMuted} />
      <Text style={styles.emptyTitle}>No Agreements Yet</Text>
      <Text style={styles.emptySub}>
        Create your first agreement using the + tab
      </Text>
    </View>
  );
}

function SkeletonCard() {
  return (
    <View style={styles.skeletonCard}>
      <View style={styles.skeletonAvatar} />
      <View style={styles.skeletonMeta}>
        <View style={[styles.skeletonLine, {width: '70%'}]} />
        <View style={[styles.skeletonLine, {width: '45%', marginTop: 6}]} />
        <View style={[styles.skeletonLine, {width: '30%', marginTop: 6}]} />
      </View>
    </View>
  );
}

export function SavedAgreementsScreen() {
  const insets = useSafeAreaInsets();
  const {
    agreements,
    loading,
    refreshing,
    apiError,
    total,
    hasMore,
    searchQuery,
    activeFilter,
    ownershipFilter,
    sourceFilter,
    setSearchQuery,
    setActiveFilter,
    setOwnershipFilter,
    setSourceFilter,
    refresh,
    loadMore,
    deleteAgreement,
    deleteFile,
  } = useSavedAgreements();

  const hasFocusedOnceRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      if (!hasFocusedOnceRef.current) {
        hasFocusedOnceRef.current = true;
        return;
      }
      refresh();
    }, [refresh]),
  );

  const handleDeleteAgreement = useCallback(
    async (agreement: SavedFileGroup) => {
      await deleteAgreement(agreement.id);
    },
    [deleteAgreement],
  );

  const handleDeleteFile = useCallback(
    async (fileId: string, agreementId: string, fileType: FileType) => {
      await deleteFile(fileId, agreementId, fileType);
    },
    [deleteFile],
  );

  const renderItem = useCallback(
    ({item}: {item: SavedFileGroup}) => (
      <AgreementCard
        agreement={item}
        onDelete={handleDeleteAgreement}
        onDeleteFile={handleDeleteFile}
        onRefresh={refresh}
      />
    ),
    [handleDeleteAgreement, handleDeleteFile, refresh],
  );

  const ListFooter = hasMore ? (
    <TouchableOpacity style={styles.loadMoreBtn} onPress={loadMore}>
      <Text style={styles.loadMoreText}>Load More</Text>
    </TouchableOpacity>
  ) : null;

  return (
    <View style={[styles.screen, {paddingTop: insets.top}]}>
      <View style={styles.stickyTop}>
        <View style={styles.searchContainer}>
          <SearchBar value={searchQuery} onChange={setSearchQuery} />
        </View>
        <OwnershipChips active={ownershipFilter} onSelect={setOwnershipFilter} />
        <SourceChips active={sourceFilter} onSelect={setSourceFilter} />
        <FilterChips active={activeFilter} onSelect={setActiveFilter} />
      </View>

      {loading && agreements.length === 0 ? (
        <View style={styles.skeletonList}>
          {[1, 2, 3, 4].map(i => (
            <SkeletonCard key={i} />
          ))}
        </View>
      ) : (
        <FlatList
          data={agreements}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          ListHeaderComponent={
            !loading ? (
              <Text style={styles.countText}>
                {total === 0
                  ? 'No agreements'
                  : `${total} agreements · ${agreements.reduce((s, a) => s + a.fileCount, 0)} files`}
              </Text>
            ) : null
          }
          ListEmptyComponent={
            <EmptyState
              hasSearch={searchQuery.length > 0}
              hasFilter={activeFilter !== 'all'}
              error={apiError}
              onRetry={refresh}
            />
          }
          ListFooterComponent={ListFooter}
          contentContainerStyle={[
            styles.listContent,
            {paddingBottom: insets.bottom + 16},
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor={Colors.primary}
              colors={[Colors.primary]}
            />
          }
          onEndReached={loadMore}
          onEndReachedThreshold={0.3}
        />
      )}
    </View>
  );
}

const SKELETON_BG = '#e5e7eb';

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },

  stickyTop: {
    backgroundColor: Colors.background,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },

  searchContainer: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1.5,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
    paddingVertical: Platform.OS === 'ios' ? Spacing.md : Spacing.sm,
    gap: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: FontSize.md,
    color: Colors.textPrimary,
    padding: 0,
  },

  filtersRow: {
    paddingBottom: Spacing.sm,
  },
  filtersContent: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
  },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,





  },
  chipText: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  chipTextActive: {
    color: Colors.textWhite,
    fontWeight: '700',
  },

  ownershipRow: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.sm,
    gap: Spacing.sm,
  },
  ownershipChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  ownershipChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  ownershipChipText: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  ownershipChipTextActive: {
    color: Colors.textWhite,
    fontWeight: '600',
  },

  countText: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.sm,
    fontWeight: '500',
  },

  listContent: {
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.sm,
  },

  loadMoreBtn: {
    marginHorizontal: Spacing.lg,
    marginTop: Spacing.sm,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.primaryLight,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: '#fecaca',
    alignItems: 'center',
  },
  loadMoreText: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.primary,
  },

  emptyState: {
    alignItems: 'center',
    paddingVertical: 64,
    paddingHorizontal: Spacing.xxxl,
    gap: Spacing.sm,
  },
  emptyTitle: {
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  emptySub: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
  retryBtn: {
    marginTop: Spacing.xl,
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.xxl,
    paddingVertical: Spacing.md,
    borderRadius: Radius.lg,
  },
  retryText: {
    color: Colors.textWhite,
    fontSize: FontSize.md,
    fontWeight: '600',
  },

  skeletonList: {
    flex: 1,
  },
  skeletonCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    marginHorizontal: Spacing.lg,
    marginBottom: Spacing.md,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  skeletonAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: SKELETON_BG,
  },
  skeletonMeta: {
    flex: 1,
  },
  skeletonLine: {
    height: 12,
    backgroundColor: SKELETON_BG,
    borderRadius: Radius.xs,
  },
});
