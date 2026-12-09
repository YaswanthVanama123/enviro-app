import {useCallback, useState} from 'react';
import {Clipboard, Share} from 'react-native';
import {useTranslation} from '../../../i18n';
import {
  signatureApi,
  type SignatureRoomResponse,
  type Signer,
  type SignerInput,
  type SignerRole,
  type SignPayload,
} from '../../../services/api/endpoints/signature.api';

export interface SignerFormState {
  name: string;
  email: string;
  title: string;
  placement: string;
  role: SignerRole;
}

export const EMPTY_SIGNER_FORM: SignerFormState = {
  name: '',
  email: '',
  title: '',
  placement: '',
  role: 'other',
};

interface SignTarget {
  agreementId: string;
  signer: Signer;
  documentLabel?: string;
}

interface FormTarget {
  agreementId: string;
  signer: Signer | null;
}

export interface SignatureNotice {
  ok: boolean;
  title: string;
  body?: string;
}

export interface UseSignatureActionsOptions {
  onUpdated: (room: SignatureRoomResponse) => void;
}

export function useSignatureActions({onUpdated}: UseSignatureActionsOptions) {
  const {t} = useTranslation();

  const [signTarget, setSignTarget] = useState<SignTarget | null>(null);
  const [signing, setSigning] = useState(false);
  const [signError, setSignError] = useState<string | null>(null);

  const [formTarget, setFormTarget] = useState<FormTarget | null>(null);
  const [formState, setFormState] =
    useState<SignerFormState>(EMPTY_SIGNER_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [savingSigner, setSavingSigner] = useState(false);

  const [locationSigner, setLocationSigner] = useState<Signer | null>(null);
  const [removeTarget, setRemoveTarget] = useState<SignTarget | null>(null);
  const [busySignerId, setBusySignerId] = useState<string | null>(null);
  const [notice, setNotice] = useState<SignatureNotice | null>(null);

  const startSign = useCallback(
    (agreementId: string, signer: Signer, documentLabel?: string) => {
      setSignError(null);
      setSignTarget({agreementId, signer, documentLabel});
    },
    [],
  );

  const cancelSign = useCallback(() => setSignTarget(null), []);

  const submitSign = useCallback(
    async (payload: SignPayload) => {
      if (!signTarget) {
        return;
      }
      setSigning(true);
      setSignError(null);
      try {
        const next = await signatureApi.sign(
          signTarget.agreementId,
          signTarget.signer.id,
          payload,
        );
        onUpdated(next);
        setSignTarget(null);
        setNotice({
          ok: true,
          title: t('signatures.room.signedToast', {
            name: signTarget.signer.name,
          }),
        });
      } catch (error) {
        setSignError(
          error instanceof Error
            ? error.message
            : t('signatures.room.signFailed'),
        );
      } finally {
        setSigning(false);
      }
    },
    [signTarget, onUpdated, t],
  );

  const startAdd = useCallback((agreementId: string) => {
    setFormError(null);
    setFormState(EMPTY_SIGNER_FORM);
    setFormTarget({agreementId, signer: null});
  }, []);

  const startEdit = useCallback((agreementId: string, signer: Signer) => {
    setFormError(null);
    setFormState({
      name: signer.name,
      email: signer.email,
      title: signer.title,
      placement: signer.placement,
      role: signer.role,
    });
    setFormTarget({agreementId, signer});
  }, []);

  const cancelForm = useCallback(() => setFormTarget(null), []);

  const submitForm = useCallback(async () => {
    if (!formTarget || !formState.name.trim()) {
      return;
    }
    setSavingSigner(true);
    setFormError(null);
    const input: SignerInput = {
      name: formState.name.trim(),
      email: formState.email.trim(),
      title: formState.title.trim(),
      placement: formState.placement.trim(),
      role: formState.role,
    };
    try {
      const isNewSigner = !formTarget.signer;
      const next = formTarget.signer
        ? await signatureApi.updateSigner(
            formTarget.agreementId,
            formTarget.signer.id,
            input,
          )
        : await signatureApi.addSigner(formTarget.agreementId, input);
      onUpdated(next);
      setFormTarget(null);
      if (isNewSigner && input.email) {
        if (next.inviteWarning) {
          setNotice({
            ok: false,
            title: t('signatures.room.signerAddedInviteFailed', {
              name: input.name,
              reason: next.inviteWarning,
            }),
          });
        } else {
          setNotice({
            ok: true,
            title: t('signatures.room.signerAddedInvited', {
              name: input.name,
              email: input.email,
            }),
          });
        }
      }
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : t('signatures.room.signerSaveFailed'),
      );
    } finally {
      setSavingSigner(false);
    }
  }, [formTarget, formState, onUpdated, t]);

  const sendInvite = useCallback(
    async (agreementId: string, signer: Signer) => {
      if (!signer.email) {
        startEdit(agreementId, signer);
        setFormError(t('signatures.room.emailRequired'));
        return;
      }
      setBusySignerId(signer.id);
      try {
        await signatureApi.sendInvite(agreementId, signer.id);
        onUpdated(await signatureApi.getRoom(agreementId));
        setNotice({
          ok: true,
          title: t('signatures.room.inviteSent', {email: signer.email}),
        });
      } catch (error) {
        setNotice({
          ok: false,
          title: t('signatures.room.inviteFailed'),
          body: error instanceof Error ? error.message : undefined,
        });
      } finally {
        setBusySignerId(null);
      }
    },
    [onUpdated, startEdit, t],
  );

  const revokeLink = useCallback(
    async (agreementId: string, signer: Signer) => {
      setBusySignerId(signer.id);
      try {
        await signatureApi.revokeLink(agreementId, signer.id);
        onUpdated(await signatureApi.getRoom(agreementId));
        setNotice({ok: true, title: t('signatures.room.linkRevoked')});
      } catch (error) {
        setNotice({
          ok: false,
          title: t('signatures.room.linkRevokeFailed'),
          body: error instanceof Error ? error.message : undefined,
        });
      } finally {
        setBusySignerId(null);
      }
    },
    [onUpdated, t],
  );

  const copyLink = useCallback(
    (signer: Signer) => {
      if (!signer.signingUrl) {
        return;
      }
      try {
        Clipboard.setString(signer.signingUrl);
        setNotice({ok: true, title: t('signatures.room.linkCopied')});
      } catch {
        setNotice({ok: false, title: t('signatures.room.linkCopyFailed')});
      }
    },
    [t],
  );

  const shareLink = useCallback(
    async (signer: Signer, agreementTitle?: string) => {
      if (!signer.signingUrl) {
        return;
      }
      try {
        await Share.share({
          message: t('signatures.rows.shareMessage', {
            title: agreementTitle || '',
            url: signer.signingUrl,
          }),
          url: signer.signingUrl,
        });
      } catch {
        setNotice({ok: false, title: t('signatures.room.linkShareFailed')});
      }
    },
    [t],
  );

  const createLink = useCallback(
    async (agreementId: string, signer: Signer) => {
      setBusySignerId(signer.id);
      try {
        const result = await signatureApi.createLink(agreementId, signer.id);
        onUpdated(await signatureApi.getRoom(agreementId));
        try {
          Clipboard.setString(result.signingUrl);
          setNotice({ok: true, title: t('signatures.room.linkCreatedCopied')});
        } catch {
          setNotice({ok: true, title: t('signatures.room.linkCreated')});
        }
      } catch (error) {
        setNotice({
          ok: false,
          title: t('signatures.room.linkCreateFailed'),
          body: error instanceof Error ? error.message : undefined,
        });
      } finally {
        setBusySignerId(null);
      }
    },
    [onUpdated, t],
  );

  const resetSigner = useCallback(
    async (agreementId: string, signer: Signer) => {
      setBusySignerId(signer.id);
      try {
        const next = await signatureApi.resetSigner(agreementId, signer.id);
        onUpdated(next);
        setNotice({
          ok: true,
          title: t('signatures.room.signerReset', {name: signer.name}),
        });
      } catch (error) {
        setNotice({
          ok: false,
          title: t('signatures.room.signerResetFailed'),
          body: error instanceof Error ? error.message : undefined,
        });
      } finally {
        setBusySignerId(null);
      }
    },
    [onUpdated, t],
  );

  const askRemove = useCallback(
    (agreementId: string, signer: Signer) =>
      setRemoveTarget({agreementId, signer}),
    [],
  );

  const cancelRemove = useCallback(() => setRemoveTarget(null), []);

  const confirmRemove = useCallback(async () => {
    if (!removeTarget) {
      return;
    }
    setBusySignerId(removeTarget.signer.id);
    try {
      const next = await signatureApi.removeSigner(
        removeTarget.agreementId,
        removeTarget.signer.id,
      );
      onUpdated(next);
      setNotice({ok: true, title: t('signatures.room.signerRemoved')});
    } catch (error) {
      setNotice({
        ok: false,
        title: t('signatures.room.signerRemoveFailed'),
        body: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setBusySignerId(null);
      setRemoveTarget(null);
    }
  }, [removeTarget, onUpdated, t]);

  return {
    signTarget,
    signing,
    signError,
    startSign,
    cancelSign,
    submitSign,

    formTarget,
    formState,
    setFormState,
    formError,
    savingSigner,
    startAdd,
    startEdit,
    cancelForm,
    submitForm,

    sendInvite,
    revokeLink,
    copyLink,
    shareLink,
    createLink,
    resetSigner,

    locationSigner,
    showLocation: setLocationSigner,
    hideLocation: () => setLocationSigner(null),

    removeTarget,
    askRemove,
    cancelRemove,
    confirmRemove,

    busySignerId,
    notice,
    setNotice,
  };
}

export type SignatureActions = ReturnType<typeof useSignatureActions>;
