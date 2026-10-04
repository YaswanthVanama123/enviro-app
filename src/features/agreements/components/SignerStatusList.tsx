import React, {useState} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  StyleSheet,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {Colors, Spacing, Radius, FontSize} from '../../../theme';
import {useTranslation} from '../../../i18n';
import {formatTimeAgo} from '../../../shared/utils/date.utils';
import {formatLocationSummary} from '../../../shared/utils/geolocation.utils';
import {
  signatureApi,
  type SignatureRequest,
  type Signer,
  type SignerStatus,
} from '../../../services/api/endpoints/signature.api';
import {SIGNATURE_FONTS} from './SignaturePadModal';

const STATUS_STYLE: Record<
  SignerStatus,
  {bg: string; text: string; dot: string}
> = {
  pending: {bg: Colors.gray100, text: Colors.gray600, dot: Colors.gray400},
  sent: {
    bg: Colors.orangeLight,
    text: Colors.statusPendingDark,
    dot: Colors.orange,
  },
  signed: {
    bg: Colors.greenLight,
    text: Colors.statusDoneDark,
    dot: Colors.green,
  },
  declined: {bg: '#fef2f2', text: '#991b1b', dot: '#ef4444'},
};

function nativeFontFor(family: string): string | undefined {
  return SIGNATURE_FONTS.find(font => font.family === family)?.native;
}

export interface SignerStatusListProps {
  request: SignatureRequest;
  busySignerId: string | null;
  onSign: (signer: Signer) => void;
  onSendInvite: (signer: Signer) => void;
  onRevokeLink: (signer: Signer) => void;
  onCreateLink: (signer: Signer) => void;
  onResetSigner: (signer: Signer) => void;
  onCopyLink: (signer: Signer) => void;
  onShareLink: (signer: Signer) => void;
  onEdit: (signer: Signer) => void;
  onRemove: (signer: Signer) => void;
  onShowLocation: (signer: Signer) => void;
  onAddSigner: () => void;
}

export function SignerStatusList({
  request,
  busySignerId,
  onSign,
  onSendInvite,
  onRevokeLink,
  onCreateLink,
  onResetSigner,
  onCopyLink,
  onShareLink,
  onEdit,
  onRemove,
  onShowLocation,
  onAddSigner,
}: SignerStatusListProps) {
  const {t} = useTranslation();
  const [imageFailed, setImageFailed] = useState<Set<string>>(new Set());

  const progress =
    request.totalSigners > 0
      ? Math.round((request.signedCount / request.totalSigners) * 100)
      : 0;

  return (
    <View>
      <View style={styles.head}>
        <View style={styles.headText}>
          <Text style={styles.title}>{t('signatures.panel.title')}</Text>
          <Text style={styles.sub}>
            {t('signatures.panel.progress', {
              signed: request.signedCount,
              total: request.totalSigners,
            })}
          </Text>
        </View>
        <TouchableOpacity style={styles.addBtn} onPress={onAddSigner}>
          <Ionicons
            name="person-add-outline"
            size={14}
            color={Colors.primary}
          />
          <Text style={styles.addBtnText}>
            {t('signatures.panel.addSigner')}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.bar}>
        <View style={[styles.barFill, {width: `${progress}%`}]} />
      </View>

      {request.signers.length === 0 ? (
        <Text style={styles.empty}>{t('signatures.panel.empty')}</Text>
      ) : (
        request.signers.map((signer, index) => {
          const badge = STATUS_STYLE[signer.status];
          const busy = busySignerId === signer.id;
          const signed = signer.status === 'signed';
          const location = formatLocationSummary(signer.location);

          return (
            <View key={signer.id} style={styles.row}>
              <View style={styles.rowTop}>
                <View style={styles.rowIndex}>
                  <Text style={styles.rowIndexText}>{index + 1}</Text>
                </View>
                <Text style={styles.rowPlacement} numberOfLines={1}>
                  {signer.placement || t('signatures.rows.defaultPlacement')}
                </Text>
                <View style={[styles.badge, {backgroundColor: badge.bg}]}>
                  <View
                    style={[styles.badgeDot, {backgroundColor: badge.dot}]}
                  />
                  <Text style={[styles.badgeText, {color: badge.text}]}>
                    {t(`signatures.status.${signer.status}`)}
                  </Text>
                </View>
              </View>

              <View style={styles.rowMain}>
                <Text style={styles.rowName}>{signer.name}</Text>
                <Text style={styles.rowMeta} numberOfLines={1}>
                  {signer.title || t(`signatures.roles.${signer.role}`)}
                  {signer.email ? ` · ${signer.email}` : ''}
                </Text>
              </View>

              {signed && signer.signedAt ? (
                <Text style={styles.rowTime}>
                  {new Date(signer.signedAt).toLocaleString()}
                  {location ? ` · ${location}` : ''}
                </Text>
              ) : null}

              {signer.status === 'sent' && signer.invitedAt ? (
                <Text style={styles.rowTime}>
                  {t('signatures.rows.sentAt', {
                    time: formatTimeAgo(signer.invitedAt),
                  })}
                </Text>
              ) : null}

              {signer.status === 'declined' && signer.declineReason ? (
                <Text style={styles.rowDeclined}>
                  {t('signatures.rows.declinedReason', {
                    reason: signer.declineReason,
                  })}
                </Text>
              ) : null}

              {signer.linkActive && signer.signingUrl ? (
                <View style={styles.linkBox}>
                  <Text style={styles.linkLabel}>
                    {t('signatures.rows.linkLabel')}
                  </Text>
                  <Text style={styles.linkValue} numberOfLines={1} selectable>
                    {signer.signingUrl}
                  </Text>
                  <View style={styles.linkActions}>
                    <TouchableOpacity
                      style={styles.linkBtn}
                      onPress={() => onCopyLink(signer)}
                    >
                      <Ionicons
                        name="copy-outline"
                        size={12}
                        color={Colors.textSecondary}
                      />
                      <Text style={styles.linkBtnText}>
                        {t('signatures.rows.copyLink')}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.linkBtn}
                      onPress={() => onShareLink(signer)}
                    >
                      <Ionicons
                        name="share-outline"
                        size={12}
                        color={Colors.textSecondary}
                      />
                      <Text style={styles.linkBtnText}>
                        {t('signatures.rows.shareLink')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}

              {signed ? (
                <View style={styles.proof}>
                  {imageFailed.has(signer.id) ? (
                    <Text
                      style={[
                        styles.proofTyped,
                        {fontFamily: nativeFontFor(signer.typedFontFamily)},
                      ]}
                      numberOfLines={1}
                    >
                      {signer.typedName}
                    </Text>
                  ) : (
                    <Image
                      source={{
                        uri: signatureApi.getSignerImageUrl(
                          request.agreementId,
                          signer.id,
                          signer.signedAt,
                        ),
                      }}
                      style={styles.proofImage}
                      resizeMode="contain"
                      onError={() =>
                        setImageFailed(prev => new Set(prev).add(signer.id))
                      }
                    />
                  )}
                </View>
              ) : null}

              <View style={styles.actions}>
                {busy ? (
                  <ActivityIndicator size="small" color={Colors.primary} />
                ) : null}

                {signed ? (
                  <TouchableOpacity
                    style={styles.chip}
                    onPress={() => onShowLocation(signer)}
                  >
                    <Ionicons
                      name="location-outline"
                      size={13}
                      color={Colors.blueDark}
                    />
                    <Text style={styles.chipText}>
                      {t('signatures.rows.location')}
                    </Text>
                  </TouchableOpacity>
                ) : signer.status === 'declined' ? (
                  <>
                    <TouchableOpacity
                      style={styles.chipPrimary}
                      onPress={() => onResetSigner(signer)}
                      disabled={busy}
                    >
                      <Ionicons
                        name="refresh-outline"
                        size={13}
                        color={Colors.textWhite}
                      />
                      <Text style={styles.chipPrimaryText}>
                        {t('signatures.rows.reset')}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.chipDanger}
                      onPress={() => onRemove(signer)}
                      disabled={busy}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={13}
                        color={Colors.primary}
                      />
                      <Text style={styles.chipDangerText}>
                        {t('common.delete')}
                      </Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <>
                    <TouchableOpacity
                      style={styles.chipPrimary}
                      onPress={() => onSign(signer)}
                      disabled={busy}
                    >
                      <Ionicons
                        name="create-outline"
                        size={13}
                        color={Colors.textWhite}
                      />
                      <Text style={styles.chipPrimaryText}>
                        {t('signatures.rows.sign')}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.chip}
                      onPress={() => onSendInvite(signer)}
                      disabled={busy}
                    >
                      <Ionicons
                        name="paper-plane-outline"
                        size={13}
                        color={Colors.blueDark}
                      />
                      <Text style={styles.chipText}>
                        {signer.inviteCount > 0
                          ? t('signatures.rows.resendLink')
                          : t('signatures.rows.sendLink')}
                      </Text>
                    </TouchableOpacity>

                    {signer.linkActive ? (
                      <TouchableOpacity
                        style={styles.chip}
                        onPress={() => onRevokeLink(signer)}
                        disabled={busy}
                      >
                        <Ionicons
                          name="unlink-outline"
                          size={13}
                          color={Colors.textSecondary}
                        />
                        <Text style={styles.chipText}>
                          {t('signatures.rows.revokeLink')}
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        style={styles.chip}
                        onPress={() => onCreateLink(signer)}
                        disabled={busy}
                      >
                        <Ionicons
                          name="link-outline"
                          size={13}
                          color={Colors.textSecondary}
                        />
                        <Text style={styles.chipText}>
                          {t('signatures.rows.createLink')}
                        </Text>
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity
                      style={styles.chip}
                      onPress={() => onEdit(signer)}
                      disabled={busy}
                    >
                      <Ionicons
                        name="pencil-outline"
                        size={13}
                        color={Colors.textSecondary}
                      />
                      <Text style={styles.chipText}>{t('common.edit')}</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.chipDanger}
                      onPress={() => onRemove(signer)}
                      disabled={busy}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={13}
                        color={Colors.primary}
                      />
                      <Text style={styles.chipDangerText}>
                        {t('common.delete')}
                      </Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  head: {flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm},
  headText: {flex: 1},
  title: {
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  sub: {fontSize: FontSize.xs, color: Colors.textMuted, marginTop: 2},
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: '#fecaca',
    backgroundColor: Colors.primaryLight,
  },
  addBtnText: {
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Colors.primary,
  },

  bar: {
    height: 5,
    borderRadius: Radius.full,
    backgroundColor: Colors.gray100,
    overflow: 'hidden',
    marginTop: Spacing.sm,
    marginBottom: Spacing.md,
  },
  barFill: {
    height: '100%',
    borderRadius: Radius.full,
    backgroundColor: Colors.green,
  },

  empty: {
    textAlign: 'center',
    fontSize: FontSize.sm,
    color: Colors.textMuted,
    paddingVertical: Spacing.xxl,
  },

  row: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  rowTop: {flexDirection: 'row', alignItems: 'center', gap: Spacing.sm},
  rowIndex: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.gray100,
  },
  rowIndexText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  rowPlacement: {
    flex: 1,
    minWidth: 0,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: Colors.primary,
  },
  rowMain: {minWidth: 0, marginTop: Spacing.xs},
  rowName: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  rowMeta: {fontSize: FontSize.xs, color: Colors.textMuted, marginTop: 1},
  rowTime: {fontSize: FontSize.xs, color: Colors.textMuted, marginTop: 2},
  rowDeclined: {fontSize: FontSize.xs, color: '#dc2626', marginTop: 2},

  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  badgeDot: {width: 5, height: 5, borderRadius: 2.5},
  badgeText: {fontSize: 10, fontWeight: '700'},

  linkBox: {
    marginTop: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.gray50,
    gap: 4,
  },
  linkLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: Colors.textMuted,
  },
  linkValue: {fontSize: 10, color: Colors.textPrimary},
  linkActions: {flexDirection: 'row', gap: Spacing.xs, marginTop: 2},
  linkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  linkBtnText: {fontSize: 10, fontWeight: '600', color: Colors.textSecondary},

  proof: {marginTop: Spacing.sm},
  proofImage: {
    height: 52,
    width: 200,
    backgroundColor: '#fffdf8',
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  proofTyped: {fontSize: 24, color: '#111827'},

  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.xs,
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.gray50,
  },
  chipText: {fontSize: 11, fontWeight: '600', color: Colors.textSecondary},
  chipPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    backgroundColor: Colors.primary,
  },
  chipPrimaryText: {fontSize: 11, fontWeight: '700', color: Colors.textWhite},
  chipDanger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: '#fecaca',
    backgroundColor: '#fff5f5',
  },
  chipDangerText: {fontSize: 11, fontWeight: '600', color: Colors.primary},
});
