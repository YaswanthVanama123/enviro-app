import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  Linking,
  StyleSheet,
  Platform,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useNavigation, useRoute} from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {Colors, Spacing, Radius, FontSize} from '../../../theme';
import {useTranslation} from '../../../i18n';
import {
  signatureApi,
  type SignatureRoomResponse,
} from '../../../services/api/endpoints/signature.api';
import {SignerStatusList} from '../components/SignerStatusList';
import {SignatureActionModals} from '../components/SignatureActionModals';
import {useSignatureActions} from '../hooks/useSignatureActions';

let WebViewComp: any = null;
try {
  WebViewComp = require('react-native-webview').WebView;
} catch {
  WebViewComp = null;
}

export function SignatureRoomScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const {t} = useTranslation();
  const {agreementId, agreementTitle} = (route.params || {}) as {
    agreementId: string;
    agreementTitle?: string;
  };

  const [room, setRoom] = useState<SignatureRoomResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [statusesOpen, setStatusesOpen] = useState(false);
  const [showSignedCopy, setShowSignedCopy] = useState(true);
  const [pdfLoading, setPdfLoading] = useState(true);
  const [pdfFailed, setPdfFailed] = useState(false);

  const [pickerOpen, setPickerOpen] = useState(false);
  const actions = useSignatureActions({onUpdated: setRoom});

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await signatureApi.getRoom(agreementId);
      setRoom(data);
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : t('signatures.room.loadFailed'),
      );
    } finally {
      setLoading(false);
    }
  }, [agreementId, t]);

  useEffect(() => {
    load();
  }, [load]);

  const signedAvailable = room?.request.signedPdf?.available ?? false;
  const viewingSigned = signedAvailable && showSignedCopy;

  const documentUrl = useMemo(() => {
    if (!room) {
      return null;
    }
    return viewingSigned
      ? signatureApi.getSignedPdfUrl(
          room.request.agreementId,
          room.request.signedPdf?.sha256 ?? null,
        )
      : signatureApi.getDocumentUrl(room.document);
  }, [room, viewingSigned]);

  const pendingSigners = useMemo(
    () =>
      (room?.request.signers || []).filter(
        signer => signer.status !== 'signed',
      ),
    [room],
  );

  const openSignFlow = () => {
    if (pendingSigners.length === 0) {
      actions.setNotice({ok: true, title: t('signatures.room.allSigned')});
      return;
    }
    if (pendingSigners.length === 1) {
      actions.startSign(agreementId, pendingSigners[0], room?.document.label);
      return;
    }
    setPickerOpen(true);
  };

  const syncVersion = async () => {
    if (!room) {
      return;
    }
    try {
      setRoom(await signatureApi.syncToLatestVersion(room.request.agreementId));
      actions.setNotice({
        ok: true,
        title: t('signatures.room.versionSynced'),
      });
    } catch (error) {
      actions.setNotice({
        ok: false,
        title: t('signatures.room.versionSyncFailed'),
        body: error instanceof Error ? error.message : undefined,
      });
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.centered} edges={['top']}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={styles.centeredText}>{t('signatures.room.loading')}</Text>
      </SafeAreaView>
    );
  }

  if (loadError || !room) {
    return (
      <SafeAreaView style={styles.centered} edges={['top']}>
        <Ionicons name="warning-outline" size={48} color={Colors.orange} />
        <Text style={styles.centeredTitle}>
          {t('signatures.room.loadFailed')}
        </Text>
        <Text style={styles.centeredText}>{loadError}</Text>
        <View style={styles.centeredActions}>
          <TouchableOpacity
            style={styles.ghostBtn}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.ghostBtnText}>{t('common.back')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.primaryBtn} onPress={load}>
            <Text style={styles.primaryBtnText}>{t('common.retry')}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const {request, document: doc} = room;
  const canInlineRender = !!WebViewComp && Platform.OS === 'ios' && !pdfFailed;

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="arrow-back" size={22} color={Colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerText}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {request.agreementTitle || agreementTitle}
          </Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            {t('signatures.room.documentLine', {
              document: doc.label,
              signed: request.signedCount,
              total: request.totalSigners,
            })}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() =>
            documentUrl && Linking.openURL(documentUrl).catch(() => {})
          }
        >
          <Ionicons
            name="download-outline"
            size={20}
            color={Colors.greenDark}
          />
        </TouchableOpacity>
      </View>

      {signedAvailable ? (
        <View style={styles.sealRow}>
          <Ionicons
            name="shield-checkmark"
            size={16}
            color={Colors.greenDark}
          />
          <Text style={styles.sealText} numberOfLines={2}>
            {t('signatures.room.sealBody', {
              signed: request.signedCount,
              total: request.totalSigners,
            })}
          </Text>
          <TouchableOpacity
            style={styles.sealToggle}
            onPress={() => setShowSignedCopy(value => !value)}
          >
            <Text style={styles.sealToggleText}>
              {showSignedCopy
                ? t('signatures.room.copyOriginal')
                : t('signatures.room.copySigned')}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={styles.actionBar}>
        <TouchableOpacity
          style={[styles.signBtn, pendingSigners.length === 0 && styles.btnOff]}
          onPress={openSignFlow}
          disabled={pendingSigners.length === 0}
        >
          <Ionicons name="create-outline" size={16} color={Colors.textWhite} />
          <Text style={styles.signBtnText}>{t('signatures.room.sign')}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.statusBtn, statusesOpen && styles.statusBtnActive]}
          onPress={() => setStatusesOpen(open => !open)}
        >
          <Ionicons
            name="list-outline"
            size={16}
            color={statusesOpen ? Colors.textWhite : Colors.textSecondary}
          />
          <Text
            style={[
              styles.statusBtnText,
              statusesOpen && styles.statusBtnTextActive,
            ]}
          >
            {t('signatures.room.statuses', {
              signed: request.signedCount,
              total: request.totalSigners,
            })}
          </Text>
        </TouchableOpacity>
      </View>

      {room.hasNewerVersion ? (
        <View style={styles.banner}>
          <Ionicons
            name="alert-circle-outline"
            size={16}
            color={Colors.statusPendingDark}
          />
          <Text style={styles.bannerText}>
            {t('signatures.room.newerVersionBody', {
              pinned: doc.label,
              latest: room.latestVersion?.label ?? '',
            })}
          </Text>
          <TouchableOpacity onPress={syncVersion}>
            <Text style={styles.bannerAction}>
              {t('signatures.room.useLatest')}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {statusesOpen ? (
        <ScrollView
          style={styles.panel}
          contentContainerStyle={styles.panelContent}
        >
          <SignerStatusList
            request={request}
            busySignerId={actions.busySignerId}
            onSign={signer =>
              actions.startSign(request.agreementId, signer, doc.label)
            }
            onSendInvite={signer =>
              actions.sendInvite(request.agreementId, signer)
            }
            onRevokeLink={signer =>
              actions.revokeLink(request.agreementId, signer)
            }
            onCreateLink={signer =>
              actions.createLink(request.agreementId, signer)
            }
            onResetSigner={signer =>
              actions.resetSigner(request.agreementId, signer)
            }
            onCopyLink={actions.copyLink}
            onShareLink={signer =>
              actions.shareLink(signer, request.agreementTitle)
            }
            onEdit={signer => actions.startEdit(request.agreementId, signer)}
            onRemove={signer => actions.askRemove(request.agreementId, signer)}
            onShowLocation={actions.showLocation}
            onAddSigner={() => actions.startAdd(request.agreementId)}
          />
        </ScrollView>
      ) : (
        <View style={styles.viewer}>
          {canInlineRender && documentUrl ? (
            <>
              {pdfLoading ? (
                <View style={styles.viewerOverlay}>
                  <ActivityIndicator size="large" color={Colors.primary} />
                </View>
              ) : null}
              <WebViewComp
                source={{uri: documentUrl}}
                style={styles.webview}
                onLoadEnd={() => setPdfLoading(false)}
                onError={() => {
                  setPdfLoading(false);
                  setPdfFailed(true);
                }}
              />
            </>
          ) : (
            <View style={styles.viewerFallback}>
              <Ionicons
                name="document-text-outline"
                size={56}
                color={Colors.gray400}
              />
              <Text style={styles.viewerTitle}>
                {t('signatures.room.mobileTitle')}
              </Text>
              <Text style={styles.viewerText}>
                {t('signatures.room.mobileHint')}
              </Text>
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() =>
                  documentUrl && Linking.openURL(documentUrl).catch(() => {})
                }
              >
                <Ionicons
                  name="open-outline"
                  size={16}
                  color={Colors.textWhite}
                />
                <Text style={styles.primaryBtnText}>
                  {t('signatures.room.openPdf')}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}

      <Modal
        visible={pickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {t('signatures.picker.title')}
            </Text>
            <Text style={styles.modalSub}>
              {t('signatures.picker.subtitle')}
            </Text>
            <ScrollView style={styles.pickerList}>
              {pendingSigners.map(signer => (
                <TouchableOpacity
                  key={signer.id}
                  style={styles.pickerItem}
                  onPress={() => {
                    setPickerOpen(false);
                    actions.startSign(request.agreementId, signer, doc.label);
                  }}
                >
                  <Text style={styles.pickerName}>{signer.name}</Text>
                  <Text style={styles.pickerPlacement}>
                    {signer.placement || t(`signatures.roles.${signer.role}`)}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity
              style={styles.modalClose}
              onPress={() => setPickerOpen(false)}
            >
              <Text style={styles.modalCloseText}>{t('common.cancel')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <SignatureActionModals actions={actions} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: Colors.background},
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    padding: Spacing.xl,
    backgroundColor: Colors.background,
  },
  centeredTitle: {
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  centeredText: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
    textAlign: 'center',
  },
  centeredActions: {flexDirection: 'row', gap: Spacing.sm},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  iconBtn: {padding: Spacing.sm},
  headerText: {flex: 1, minWidth: 0},
  headerTitle: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  headerSub: {fontSize: FontSize.xs, color: Colors.textMuted, marginTop: 1},
  sealRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.greenLight,
  },
  sealText: {flex: 1, fontSize: FontSize.xs, color: Colors.statusDoneDark},
  sealToggle: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  sealToggleText: {fontSize: 11, fontWeight: '700', color: Colors.greenDark},

  actionBar: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  signBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    flex: 1,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    backgroundColor: Colors.primary,
  },
  signBtnText: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Colors.textWhite,
  },
  statusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    flex: 1,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.gray50,
  },
  statusBtnActive: {
    backgroundColor: Colors.gray700,
    borderColor: Colors.gray700,
  },
  statusBtnText: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  statusBtnTextActive: {color: Colors.textWhite},
  btnOff: {opacity: 0.5},
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.orangeLight,
  },
  bannerText: {
    flex: 1,
    fontSize: FontSize.xs,
    color: Colors.statusPendingDark,
  },
  bannerAction: {
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Colors.primary,
  },
  viewer: {flex: 1, backgroundColor: Colors.gray900},
  webview: {flex: 1, backgroundColor: Colors.gray900},
  viewerOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
    backgroundColor: Colors.gray900,
  },
  viewerFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    padding: Spacing.xl,
    backgroundColor: Colors.background,
  },
  viewerTitle: {
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  viewerText: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
  panel: {flex: 1},
  panelContent: {
    padding: Spacing.lg,
    gap: Spacing.sm,
    paddingBottom: Spacing.xxl,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: Colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  modalCard: {
    width: '100%',
    maxHeight: '85%',
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    gap: Spacing.xs,
  },
  modalTitle: {
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  modalSub: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    marginBottom: Spacing.sm,
  },
  modalClose: {alignSelf: 'center', paddingVertical: Spacing.sm},
  modalCloseText: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  pickerList: {maxHeight: 320},
  pickerItem: {
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.sm,
  },
  pickerName: {
    fontSize: FontSize.md,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  pickerPlacement: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    marginTop: 2,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: Radius.md,
    backgroundColor: Colors.primary,
  },
  primaryBtnText: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Colors.textWhite,
  },
  ghostBtn: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.gray50,
  },
  ghostBtnText: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
});
