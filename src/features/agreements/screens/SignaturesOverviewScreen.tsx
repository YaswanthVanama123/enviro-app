import React, {useCallback, useEffect, useState} from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  Linking,
  StyleSheet,
  Platform,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useNavigation} from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {Colors, Spacing, Radius, FontSize} from '../../../theme';
import {useTranslation} from '../../../i18n';
import {formatTimeAgo, daysUntil} from '../../../shared/utils/date.utils';
import {
  signatureApi,
  type SignatureRequest,
  type SignatureRequestStatus,
  type SignatureRoomResponse,
  type SignatureSummary,
  type SignerStatus,
} from '../../../services/api/endpoints/signature.api';
import {SignerStatusList} from '../components/SignerStatusList';
import {SignatureActionModals} from '../components/SignatureActionModals';
import {SignaturePadModal} from '../components/SignaturePadModal';
import {useSignatureActions} from '../hooks/useSignatureActions';

const STATUS_FILTERS: (SignatureRequestStatus | 'all')[] = [
  'all',
  'ready',
  'in_progress',
  'declined',
  'completed',
];

const SIGNER_DOT: Record<SignerStatus, string> = {
  pending: Colors.gray400,
  sent: Colors.orange,
  signed: Colors.green,
  declined: '#ef4444',
};

const PER_PAGE = 20;

const EMPTY_SUMMARY: SignatureSummary = {
  actionRequired: 0,
  waitingForOthers: 0,
  expiringSoon: 0,
  completed: 0,
  expiringSoonWindowDays: 7,
};

function soonestExpiry(request: SignatureRequest): number | null {
  const pending = request.signers
    .filter(
      signer =>
        signer.status !== 'signed' &&
        signer.linkActive &&
        signer.tokenExpiresAt,
    )
    .map(signer => daysUntil(signer.tokenExpiresAt))
    .filter((days): days is number => days !== null);
  return pending.length > 0 ? Math.min(...pending) : null;
}

export function SignaturesOverviewScreen() {
  const navigation = useNavigation<any>();
  const {t} = useTranslation();

  const [requests, setRequests] = useState<SignatureRequest[]>([]);
  const [summary, setSummary] = useState<SignatureSummary>(EMPTY_SUMMARY);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<SignatureRequestStatus | 'all'>('all');
  const [mine, setMine] = useState(false);

  const [savedLibraryVisible, setSavedLibraryVisible] = useState(false);

  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const toggleExpanded = useCallback((id: string) => {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const applyUpdatedRequest = useCallback((room: SignatureRoomResponse) => {
    setRequests(prev =>
      prev.map(entry => (entry.id === room.request.id ? room.request : entry)),
    );
  }, []);

  const actions = useSignatureActions({onUpdated: applyUpdatedRequest});

  const fetchRequests = useCallback(
    async (nextPage: number, search: string, isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const data = await signatureApi.list({
          page: nextPage,
          limit: PER_PAGE,
          search,
          status,
          mine,
        });
        setRequests(prev =>
          nextPage > 1 ? [...prev, ...data.requests] : data.requests,
        );
        setSummary(data.summary);
        setCounts(data.counts);
        setTotal(data.total);
        setPage(data.page);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : t('signatures.overview.loadFailed'),
        );
        if (nextPage === 1) {
          setRequests([]);
          setTotal(0);
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [status, mine, t],
  );

  useEffect(() => {
    const timeout = setTimeout(() => fetchRequests(1, query), 300);
    return () => clearTimeout(timeout);
  }, [fetchRequests, query]);

  const openRoom = (request: SignatureRequest) => {
    navigation.navigate('SignatureRoom', {
      agreementId: request.agreementId,
      agreementTitle: request.agreementTitle,
    });
  };

  const hasMore = requests.length < total;

  const summaryRows = [
    {
      key: 'actionRequired',
      label: t('signatures.overview.summary.actionRequired'),
      value: summary.actionRequired,
      icon: 'create-outline',
      color: Colors.primary,
    },
    {
      key: 'waitingForOthers',
      label: t('signatures.overview.summary.waitingForOthers'),
      value: summary.waitingForOthers,
      icon: 'paper-plane-outline',
      color: Colors.textSecondary,
    },
    {
      key: 'expiringSoon',
      label: t('signatures.overview.summary.expiringSoon'),
      value: summary.expiringSoon,
      icon: 'time-outline',
      color:
        summary.expiringSoon > 0 ? Colors.orangeDark : Colors.textSecondary,
    },
    {
      key: 'completed',
      label: t('signatures.overview.summary.completed'),
      value: summary.completed,
      icon: 'checkmark-circle-outline',
      color: Colors.textSecondary,
    },
  ];

  const renderRow = ({item}: {item: SignatureRequest}) => {
    const open = expandedIds.has(item.id);
    const outstanding = item.signers.filter(s => s.status === 'pending').length;
    const nextSigner = item.signers.find(s => s.status !== 'signed');
    const isComplete = item.status === 'completed';
    const isDeclined = item.status === 'declined';
    const expiresInDays = soonestExpiry(item);
    const isExpiringSoon =
      !isComplete &&
      !isDeclined &&
      expiresInDays !== null &&
      expiresInDays >= 0 &&
      expiresInDays <= summary.expiringSoonWindowDays;

    const statusTone = isComplete
      ? styles.statusPillDone
      : isDeclined
      ? styles.statusPillDeclined
      : isExpiringSoon
      ? styles.statusPillWarn
      : null;
    const statusTextTone = isComplete
      ? styles.statusTextDone
      : isDeclined
      ? styles.statusTextDeclined
      : isExpiringSoon
      ? styles.statusTextWarn
      : null;

    return (
      <View style={styles.folderCard}>
        <TouchableOpacity
          style={styles.folderHeader}
          onPress={() => toggleExpanded(item.id)}
          activeOpacity={0.7}
          accessibilityState={{expanded: open}}
        >
          <View style={[styles.folderBox, open && styles.folderBoxOpen]}>
            <Ionicons
              name={open ? 'folder-open' : 'folder'}
              size={20}
              color="#f59e0b"
            />
          </View>
          <View style={styles.folderInfo}>
            <Text style={styles.folderTitle} numberOfLines={1}>
              {item.agreementTitle}
            </Text>
            <Text style={styles.folderMeta} numberOfLines={1}>
              {outstanding > 0
                ? `${t('signatures.overview.tasks.outstanding', {
                    count: outstanding,
                  })}  ·  `
                : ''}
              {formatTimeAgo(item.updatedAt)}
              {item.versionLabel ? `  ·  ${item.versionLabel}` : ''}
            </Text>
            <View style={styles.folderChips}>
              <View style={[styles.statusPill, statusTone]}>
                <Ionicons
                  name={
                    isComplete
                      ? 'checkmark-circle'
                      : isDeclined
                      ? 'close-circle'
                      : 'hourglass-outline'
                  }
                  size={11}
                  color={
                    isComplete
                      ? Colors.greenDark
                      : isDeclined
                      ? '#b91c1c'
                      : isExpiringSoon
                      ? Colors.orangeDark
                      : Colors.textSecondary
                  }
                />
                <Text style={[styles.statusText, statusTextTone]}>
                  {isComplete
                    ? t('signatures.overview.status.completed')
                    : isDeclined
                    ? t('signatures.overview.status.declined')
                    : isExpiringSoon
                    ? t('signatures.overview.expiringIn', {
                        days: expiresInDays as number,
                      })
                    : t('signatures.overview.progress', {
                        signed: item.signedCount,
                        total: item.totalSigners,
                      })}
                </Text>
              </View>
              {item.signers.map(signer => (
                <View key={signer.id} style={styles.folderChip}>
                  <View
                    style={[
                      styles.folderChipDot,
                      {backgroundColor: SIGNER_DOT[signer.status]},
                    ]}
                  />
                  <Text style={styles.folderChipText} numberOfLines={1}>
                    {signer.name}
                  </Text>
                </View>
              ))}
            </View>
          </View>
          <Ionicons
            name={open ? 'chevron-up' : 'chevron-down'}
            size={18}
            color={open ? Colors.primary : Colors.textMuted}
          />
        </TouchableOpacity>

        <View style={styles.folderActions}>
          {nextSigner ? (
            <TouchableOpacity
              style={[styles.folderBtn, styles.folderBtnPrimary]}
              onPress={() =>
                actions.startSign(
                  item.agreementId,
                  nextSigner,
                  item.versionLabel,
                )
              }
              activeOpacity={0.8}
            >
              <Ionicons name="create-outline" size={14} color="#fff" />
              <Text style={styles.folderBtnPrimaryText}>
                {t('signatures.rows.sign')}
              </Text>
            </TouchableOpacity>
          ) : null}

          {item.signedPdf?.available ? (
            <TouchableOpacity
              style={styles.folderBtn}
              onPress={() =>
                Linking.openURL(
                  signatureApi.getSignedPdfUrl(
                    item.agreementId,
                    item.signedPdf?.sha256 ?? null,
                  ),
                ).catch(() => {})
              }
              activeOpacity={0.8}
            >
              <Ionicons
                name="shield-checkmark"
                size={14}
                color={Colors.greenDark}
              />
              <Text style={styles.folderBtnText}>
                {t('signatures.overview.downloadSigned')}
              </Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            style={styles.folderBtn}
            onPress={() => openRoom(item)}
            activeOpacity={0.8}
          >
            <Ionicons
              name="open-outline"
              size={14}
              color={Colors.textSecondary}
            />
            <Text style={styles.folderBtnText}>
              {t('signatures.overview.open')}
            </Text>
          </TouchableOpacity>
        </View>

        {open ? (
          <View style={styles.folderPanel}>
            <SignerStatusList
              request={item}
              busySignerId={actions.busySignerId}
              onSign={signer =>
                actions.startSign(item.agreementId, signer, item.versionLabel)
              }
              onSendInvite={signer =>
                actions.sendInvite(item.agreementId, signer)
              }
              onRevokeLink={signer =>
                actions.revokeLink(item.agreementId, signer)
              }
              onCreateLink={signer =>
                actions.createLink(item.agreementId, signer)
              }
              onResetSigner={signer =>
                actions.resetSigner(item.agreementId, signer)
              }
              onCopyLink={actions.copyLink}
              onShareLink={signer =>
                actions.shareLink(signer, item.agreementTitle)
              }
              onEdit={signer => actions.startEdit(item.agreementId, signer)}
              onRemove={signer => actions.askRemove(item.agreementId, signer)}
              onShowLocation={actions.showLocation}
              onAddSigner={() => actions.startAdd(item.agreementId)}
            />
          </View>
        ) : null}
      </View>
    );
  };

  const listHeader = (
    <View>
      <View style={styles.card}>
        <Text style={styles.cardHeading}>
          {t('signatures.overview.summary.title')}
        </Text>
        {summaryRows.map((row, index) => (
          <View
            key={row.key}
            style={[
              styles.sumRow,
              index === summaryRows.length - 1 && styles.sumRowLast,
            ]}
          >
            <Ionicons name={row.icon} size={15} color={row.color} />
            <Text style={styles.sumLabel}>{row.label}</Text>
            <Text style={[styles.sumValue, {color: row.color}]}>
              {row.value}
            </Text>
          </View>
        ))}
        <Text style={styles.sumNote}>
          {t('signatures.overview.summary.note', {
            days: summary.expiringSoonWindowDays,
          })}
        </Text>
      </View>

      <Text style={styles.cardHeading}>
        {t('signatures.overview.tasks.title')}
      </Text>

      <View style={styles.searchRow}>
        <Ionicons name="search-outline" size={18} color={Colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder={t('signatures.overview.searchPlaceholder')}
          placeholderTextColor={Colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
        />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsRow}
        contentContainerStyle={styles.chipsContent}
      >
        {STATUS_FILTERS.map(key => (
          <TouchableOpacity
            key={key}
            style={[styles.chip, status === key && styles.chipActive]}
            onPress={() => setStatus(key)}
          >
            <Text
              style={[styles.chipText, status === key && styles.chipTextActive]}
            >
              {t(`signatures.overview.filters.${key}`)}
            </Text>
            <View
              style={[
                styles.chipCount,
                status === key && styles.chipCountActive,
              ]}
            >
              <Text
                style={[
                  styles.chipCountText,
                  status === key && styles.chipTextActive,
                ]}
              >
                {counts[key] ?? 0}
              </Text>
            </View>
          </TouchableOpacity>
        ))}
        <TouchableOpacity
          style={[styles.chip, mine && styles.chipActive]}
          onPress={() => setMine(value => !value)}
        >
          <Text style={[styles.chipText, mine && styles.chipTextActive]}>
            {t('signatures.overview.filters.mine')}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );

  const listFooter = (
    <View>
      {hasMore ? (
        <TouchableOpacity
          style={styles.loadMoreBtn}
          onPress={() => fetchRequests(page + 1, query)}
        >
          <Text style={styles.loadMoreText}>
            {t('signatures.overview.loadMore')}
          </Text>
        </TouchableOpacity>
      ) : null}

      <View style={styles.helpCard}>
        <View style={styles.helpIcon}>
          <Ionicons name="book-outline" size={16} color={Colors.primary} />
        </View>
        <View style={styles.helpBody}>
          <Text style={styles.helpTitle}>
            {t('signatures.overview.help.guideTitle')}
          </Text>
          <Text style={styles.helpText}>
            {t('signatures.overview.help.guideBody')}
          </Text>
        </View>
      </View>

      <View style={styles.helpCard}>
        <View style={styles.helpIcon}>
          <Ionicons name="location-outline" size={16} color={Colors.primary} />
        </View>
        <View style={styles.helpBody}>
          <Text style={styles.helpTitle}>
            {t('signatures.overview.help.mobileTitle')}
          </Text>
          <Text style={styles.helpText}>
            {t('signatures.overview.help.mobileBody')}
          </Text>
        </View>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.headerIcon}>
          <Ionicons name="create-outline" size={18} color={Colors.primary} />
        </View>
        <View style={styles.headerText}>
          <Text style={styles.headerTitle}>
            {t('signatures.overview.title')}
          </Text>
          <Text style={styles.headerSub} numberOfLines={2}>
            {t('signatures.overview.description')}
          </Text>
        </View>
      </View>

      <View style={styles.viewTabsRow}>
        <View style={[styles.chip, styles.chipActive]}>
          <Text style={[styles.chipText, styles.chipTextActive]}>
            {t('signatures.overview.tabs.requests')}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.chip}
          onPress={() => setSavedLibraryVisible(true)}
        >
          <Text style={styles.chipText}>
            {t('signatures.overview.tabs.saved')}
          </Text>
        </TouchableOpacity>
      </View>

      {loading && requests.length === 0 ? (
        <View style={styles.state}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.stateText}>
            {t('signatures.overview.loading')}
          </Text>
        </View>
      ) : (
        <FlatList
          data={requests}
          keyExtractor={item => item.id}
          renderItem={renderRow}
          ListHeaderComponent={listHeader}
          ListFooterComponent={listFooter}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          onEndReached={() => {
            if (hasMore && !loading && !refreshing) {
              fetchRequests(page + 1, query);
            }
          }}
          onEndReachedThreshold={0.3}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchRequests(1, query, true)}
              tintColor={Colors.primary}
              colors={[Colors.primary]}
            />
          }
          ListEmptyComponent={
            <View style={styles.state}>
              <Ionicons
                name={error ? 'warning-outline' : 'document-text-outline'}
                size={44}
                color={error ? Colors.orange : Colors.gray400}
              />
              <Text style={styles.stateTitle}>
                {error
                  ? t('signatures.overview.loadFailed')
                  : t('signatures.overview.emptyTitle')}
              </Text>
              <Text style={styles.stateText}>
                {error
                  ? error
                  : query
                  ? t('signatures.overview.emptySearch', {query})
                  : t('signatures.overview.emptyBody')}
              </Text>
              {error ? (
                <TouchableOpacity
                  style={styles.retryBtn}
                  onPress={() => fetchRequests(1, query)}
                >
                  <Text style={styles.retryText}>{t('common.retry')}</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          }
        />
      )}

      <SignatureActionModals actions={actions} />

      <SignaturePadModal
        visible={savedLibraryVisible}
        signerName=""
        standalone
        initialMethod="saved"
        onClose={() => setSavedLibraryVisible(false)}
        onSubmit={() => undefined}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: Colors.background},

  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  headerIcon: {
    width: 34,
    height: 34,
    borderRadius: Radius.md,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {flex: 1, minWidth: 0},
  headerTitle: {
    fontSize: FontSize.xxl,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  headerSub: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    marginTop: 2,
    lineHeight: 16,
  },

  listContent: {paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xxxl},

  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  cardHeading: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },

  sumRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  sumRowLast: {borderBottomWidth: 0},
  sumLabel: {flex: 1, fontSize: FontSize.sm, color: Colors.textSecondary},
  sumValue: {fontSize: FontSize.lg, fontWeight: '700'},
  sumNote: {
    fontSize: 10,
    color: Colors.textMuted,
    marginTop: Spacing.sm,
    lineHeight: 14,
  },

  folderCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    marginBottom: Spacing.sm,
    overflow: 'hidden',
  },
  folderHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
    gap: Spacing.md,
  },
  folderBox: {
    width: 38,
    height: 38,
    borderRadius: Radius.md,
    backgroundColor: '#fff7ed',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  folderBoxOpen: {backgroundColor: '#fef3c7'},
  folderInfo: {flex: 1, minWidth: 0},
  folderTitle: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  folderMeta: {fontSize: FontSize.xs, color: Colors.textMuted, marginTop: 2},
  folderChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 6,
  },
  folderChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: 160,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: '#f8fafc',
  },
  folderChipDot: {width: 6, height: 6, borderRadius: 3},
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: '#f8fafc',
  },
  statusPillDone: {backgroundColor: '#dcfce7', borderColor: '#bbf7d0'},
  statusPillDeclined: {backgroundColor: '#fee2e2', borderColor: '#fecaca'},
  statusPillWarn: {backgroundColor: '#fef3c7', borderColor: '#fde68a'},
  statusText: {fontSize: 11, fontWeight: '700', color: Colors.textSecondary},
  statusTextDone: {color: Colors.greenDark},
  statusTextDeclined: {color: '#b91c1c'},
  statusTextWarn: {color: Colors.orangeDark},
  folderChipText: {fontSize: 11, color: Colors.textSecondary, flexShrink: 1},
  folderActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
  },
  folderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  folderBtnText: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  folderBtnPrimary: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  folderBtnPrimaryText: {
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: '#fff',
  },
  folderPanel: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    paddingTop: Spacing.sm,
  },

  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Platform.OS === 'ios' ? Spacing.md : Spacing.sm,
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
  },
  searchInput: {
    flex: 1,
    fontSize: FontSize.md,
    color: Colors.textPrimary,
    padding: 0,
  },

  chipsRow: {flexGrow: 0, marginTop: Spacing.sm},
  chipsContent: {gap: Spacing.sm, paddingBottom: Spacing.sm},
  viewTabsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  chipActive: {backgroundColor: Colors.primary, borderColor: Colors.primary},
  chipText: {
    fontSize: FontSize.xs,
    fontWeight: '500',
    color: Colors.textSecondary,
  },
  chipTextActive: {color: Colors.textWhite, fontWeight: '700'},
  chipCount: {
    minWidth: 18,
    paddingHorizontal: 5,
    borderRadius: Radius.full,
    backgroundColor: Colors.gray100,
    alignItems: 'center',
  },
  chipCountActive: {backgroundColor: 'rgba(255,255,255,0.25)'},
  chipCountText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textSecondary,
  },

  helpCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
    padding: Spacing.md,
    marginTop: Spacing.md,
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  helpIcon: {
    width: 34,
    height: 34,
    borderRadius: Radius.md,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  helpBody: {flex: 1, minWidth: 0},
  helpTitle: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  helpText: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    marginTop: 2,
    lineHeight: 16,
  },

  state: {
    alignItems: 'center',
    paddingVertical: 56,
    paddingHorizontal: Spacing.xxl,
    gap: Spacing.sm,
  },
  stateTitle: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  stateText: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
  retryBtn: {
    marginTop: Spacing.lg,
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

  loadMoreBtn: {
    marginTop: Spacing.md,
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
});

export default SignaturesOverviewScreen;
