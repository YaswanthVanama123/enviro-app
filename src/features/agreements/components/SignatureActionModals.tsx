import React from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Modal,
  Linking,
  StyleSheet,
  Platform,
} from 'react-native';
import {Colors, Spacing, Radius, FontSize} from '../../../theme';
import {useTranslation} from '../../../i18n';
import {formatLocationSummary} from '../../../shared/utils/geolocation.utils';
import type {SignerRole} from '../../../services/api/endpoints/signature.api';
import {SignaturePadModal} from './SignaturePadModal';
import {ConfirmModal, InfoModal} from '../../../shared/components/ui/AppModal';
import type {SignatureActions} from '../hooks/useSignatureActions';

const ROLES: SignerRole[] = ['customer', 'em_franchisee', 'witness', 'other'];

export interface SignatureActionModalsProps {
  actions: SignatureActions;
}

export function SignatureActionModals({actions}: SignatureActionModalsProps) {
  const {t} = useTranslation();
  const {formState, setFormState, locationSigner} = actions;

  return (
    <>
      <SignaturePadModal
        visible={!!actions.signTarget}
        signerName={actions.signTarget?.signer.name ?? ''}
        signerPlacement={actions.signTarget?.signer.placement}
        documentLabel={actions.signTarget?.documentLabel}
        submitting={actions.signing}
        error={actions.signError}
        onClose={actions.cancelSign}
        onSubmit={actions.submitSign}
      />

      <Modal
        visible={!!actions.formTarget}
        transparent
        animationType="slide"
        onRequestClose={actions.cancelForm}
      >
        <View style={styles.overlay}>
          <View style={styles.card}>
            <Text style={styles.title}>
              {actions.formTarget?.signer
                ? t('signatures.form.editTitle')
                : t('signatures.form.addTitle')}
            </Text>
            <Text style={styles.sub}>{t('signatures.form.subtitle')}</Text>

            <ScrollView
              style={styles.formScroll}
              keyboardShouldPersistTaps="handled"
            >
              {actions.formError ? (
                <Text style={styles.formError}>{actions.formError}</Text>
              ) : null}

              <Text style={styles.label}>{t('signatures.form.name')}</Text>
              <TextInput
                style={styles.input}
                value={formState.name}
                onChangeText={value =>
                  setFormState(prev => ({...prev, name: value}))
                }
                placeholder={t('signatures.form.namePlaceholder')}
                placeholderTextColor={Colors.textMuted}
                autoCapitalize="words"
              />

              <Text style={styles.label}>{t('signatures.form.email')}</Text>
              <TextInput
                style={styles.input}
                value={formState.email}
                onChangeText={value =>
                  setFormState(prev => ({...prev, email: value}))
                }
                placeholder={t('signatures.form.emailPlaceholder')}
                placeholderTextColor={Colors.textMuted}
                autoCapitalize="none"
                keyboardType="email-address"
              />
              <Text style={styles.hint}>{t('signatures.form.emailHint')}</Text>

              <Text style={styles.label}>{t('signatures.form.placement')}</Text>
              <TextInput
                style={styles.input}
                value={formState.placement}
                onChangeText={value =>
                  setFormState(prev => ({...prev, placement: value}))
                }
                placeholder={t('signatures.form.placementPlaceholder')}
                placeholderTextColor={Colors.textMuted}
              />

              <Text style={styles.label}>{t('signatures.form.title')}</Text>
              <TextInput
                style={styles.input}
                value={formState.title}
                onChangeText={value =>
                  setFormState(prev => ({...prev, title: value}))
                }
                placeholder={t('signatures.form.titlePlaceholder')}
                placeholderTextColor={Colors.textMuted}
              />

              <Text style={styles.label}>{t('signatures.form.role')}</Text>
              <View style={styles.roleRow}>
                {ROLES.map(role => (
                  <TouchableOpacity
                    key={role}
                    style={[
                      styles.roleChip,
                      formState.role === role && styles.roleChipActive,
                    ]}
                    onPress={() => setFormState(prev => ({...prev, role}))}
                  >
                    <Text
                      style={[
                        styles.roleChipText,
                        formState.role === role && styles.roleChipTextActive,
                      ]}
                    >
                      {t(`signatures.roles.${role}`)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            <View style={styles.footer}>
              <TouchableOpacity
                style={styles.ghostBtn}
                onPress={actions.cancelForm}
                disabled={actions.savingSigner}
              >
                <Text style={styles.ghostBtnText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.primaryBtn,
                  !formState.name.trim() && styles.btnOff,
                ]}
                onPress={actions.submitForm}
                disabled={!formState.name.trim() || actions.savingSigner}
              >
                {actions.savingSigner ? (
                  <ActivityIndicator size="small" color={Colors.textWhite} />
                ) : (
                  <Text style={styles.primaryBtnText}>
                    {actions.formTarget?.signer
                      ? t('common.save')
                      : t('signatures.form.add')}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={!!locationSigner}
        transparent
        animationType="fade"
        onRequestClose={actions.hideLocation}
      >
        <View style={styles.overlay}>
          <View style={styles.card}>
            <Text style={styles.title}>{t('signatures.location.title')}</Text>
            <Text style={styles.sub}>{locationSigner?.name}</Text>

            <View style={styles.locList}>
              {locationSigner?.signedAt ? (
                <View style={styles.locRow}>
                  <Text style={styles.locLabel}>
                    {t('signatures.location.signedAt')}
                  </Text>
                  <Text style={styles.locValue}>
                    {new Date(locationSigner.signedAt).toLocaleString()}
                  </Text>
                </View>
              ) : null}

              {formatLocationSummary(locationSigner?.location ?? null) ? (
                <View style={styles.locRow}>
                  <Text style={styles.locLabel}>
                    {t('signatures.location.address')}
                  </Text>
                  <Text style={styles.locValue}>
                    {formatLocationSummary(locationSigner?.location ?? null)}
                  </Text>
                </View>
              ) : null}

              {locationSigner?.location?.latitude != null &&
              locationSigner?.location?.longitude != null ? (
                <View style={styles.locRow}>
                  <Text style={styles.locLabel}>
                    {t('signatures.location.coordinates')}
                  </Text>
                  <Text style={styles.locValue}>
                    {locationSigner.location.latitude.toFixed(6)},{' '}
                    {locationSigner.location.longitude.toFixed(6)}
                  </Text>
                </View>
              ) : null}

              {locationSigner?.location?.accuracyMeters != null ? (
                <View style={styles.locRow}>
                  <Text style={styles.locLabel}>
                    {t('signatures.location.accuracy')}
                  </Text>
                  <Text style={styles.locValue}>
                    {t('signatures.location.accuracyValue', {
                      meters: locationSigner.location.accuracyMeters,
                    })}
                  </Text>
                </View>
              ) : null}

              {locationSigner?.signedVia ? (
                <View style={styles.locRow}>
                  <Text style={styles.locLabel}>
                    {t('signatures.location.signedVia')}
                  </Text>
                  <Text style={styles.locValue}>
                    {t(`signatures.via.${locationSigner.signedVia}`)}
                  </Text>
                </View>
              ) : null}

              {!locationSigner?.location ? (
                <Text style={styles.locEmpty}>
                  {t('signatures.location.none')}
                </Text>
              ) : null}
            </View>

            <View style={styles.footer}>
              {locationSigner?.location?.mapUrl ? (
                <TouchableOpacity
                  style={styles.ghostBtn}
                  onPress={() =>
                    Linking.openURL(locationSigner.location!.mapUrl!).catch(
                      () => {},
                    )
                  }
                >
                  <Text style={styles.ghostBtnText}>
                    {t('signatures.location.openMap')}
                  </Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={actions.hideLocation}
              >
                <Text style={styles.primaryBtnText}>{t('common.close')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <ConfirmModal
        visible={!!actions.removeTarget}
        icon="trash-outline"
        iconColor="#ef4444"
        iconBg="#fef2f2"
        title={t('signatures.remove.title')}
        subtitle={actions.removeTarget?.signer.name ?? ''}
        confirmLabel={t('common.delete')}
        confirmColor="#ef4444"
        cancelLabel={t('common.cancel')}
        loading={actions.busySignerId === actions.removeTarget?.signer.id}
        onConfirm={actions.confirmRemove}
        onCancel={actions.cancelRemove}
      />

      <InfoModal
        visible={actions.notice !== null}
        icon={
          actions.notice?.ok
            ? 'checkmark-circle-outline'
            : 'alert-circle-outline'
        }
        iconColor={actions.notice?.ok ? Colors.greenDark : '#ef4444'}
        iconBg={actions.notice?.ok ? Colors.greenLight : '#fef2f2'}
        title={actions.notice?.title ?? ''}
        subtitle={actions.notice?.body}
        onClose={() => actions.setNotice(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: Colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  card: {
    width: '100%',
    maxHeight: '85%',
    backgroundColor: Colors.surface,
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    gap: Spacing.xs,
  },
  title: {
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  sub: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    marginBottom: Spacing.sm,
  },

  formScroll: {maxHeight: 420},
  formError: {
    fontSize: FontSize.xs,
    color: '#dc2626',
    backgroundColor: '#fef2f2',
    borderRadius: Radius.sm,
    padding: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  label: {
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Colors.textSecondary,
    marginTop: Spacing.sm,
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Platform.OS === 'ios' ? Spacing.md : Spacing.sm,
    fontSize: FontSize.sm,
    color: Colors.textPrimary,
  },
  hint: {fontSize: 10, color: Colors.textMuted, marginTop: 4},
  roleRow: {flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs},
  roleChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.gray50,
  },
  roleChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  roleChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  roleChipTextActive: {color: Colors.textWhite},

  locList: {gap: Spacing.sm},
  locRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingBottom: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  locLabel: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    color: Colors.textMuted,
  },
  locValue: {
    flex: 1,
    fontSize: FontSize.xs,
    color: Colors.textPrimary,
    textAlign: 'right',
  },
  locEmpty: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
    textAlign: 'center',
  },

  footer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.sm,
    marginTop: Spacing.md,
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
  btnOff: {opacity: 0.5},
});
