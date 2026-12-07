import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
  Platform,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {Colors, Spacing, Radius, FontSize} from '../../../theme';
import {useTranslation} from '../../../i18n';
import {
  captureLocation,
  type GeolocationOutcome,
} from '../../../shared/utils/geolocation.utils';
import {
  signatureApi,
  type SignPayload,
  type SavedSignature,
} from '../../../services/api/endpoints/signature.api';

let WebViewComp: any = null;
try {
  WebViewComp = require('react-native-webview').WebView;
} catch {
  WebViewComp = null;
}

export const SIGNATURE_FONTS = [
  {
    id: 'script',
    family: '"Brush Script MT", "Segoe Script", "Bradley Hand", cursive',
    native: Platform.OS === 'ios' ? 'Bradley Hand' : 'serif',
  },
  {
    id: 'roundhand',
    family: '"Snell Roundhand", "Apple Chancery", "Palatino Linotype", cursive',
    native: Platform.OS === 'ios' ? 'Snell Roundhand' : 'serif',
  },
  {
    id: 'handwriting',
    family: '"Lucida Handwriting", "Segoe Print", "Comic Sans MS", cursive',
    native: Platform.OS === 'ios' ? 'Savoye LET' : 'sans-serif',
  },
];

const TYPED_HTML = `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<style>html, body { margin:0; padding:0; background:transparent; overflow:hidden; }</style>
</head>
<body>
<script>
  function post(payload) {
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify(payload));
    }
  }

  function trimToInk(source) {
    var sctx = source.getContext('2d');
    var w = source.width, h = source.height;
    var data = sctx.getImageData(0, 0, w, h).data;
    var minX = w, minY = h, maxX = -1, maxY = -1;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] > 12) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return null;
    minX = Math.max(0, minX - 2); minY = Math.max(0, minY - 2);
    maxX = Math.min(w - 1, maxX + 2); maxY = Math.min(h - 1, maxY + 2);
    var cw = maxX - minX + 1, ch = maxY - minY + 1;
    var out = document.createElement('canvas');
    out.width = cw; out.height = ch;
    out.getContext('2d').drawImage(source, minX, minY, cw, ch, 0, 0, cw, ch);
    return out.toDataURL('image/png');
  }

  window.__emTyped = function (text, family) {
    var value = String(text || '').trim();
    if (!value) { post({ type: 'typed', dataUrl: null }); return; }

    var size = 96;
    var canvas = document.createElement('canvas');
    var ctx = canvas.getContext('2d');
    var font = size + 'px ' + family;
    ctx.font = font;
    canvas.width = Math.ceil(ctx.measureText(value).width + size);
    canvas.height = Math.ceil(size * 2.2);

    var draw = canvas.getContext('2d');
    draw.clearRect(0, 0, canvas.width, canvas.height);
    draw.font = font;
    draw.fillStyle = '#0d1c6b';
    draw.textAlign = 'left';
    draw.textBaseline = 'alphabetic';
    draw.fillText(value, size / 2, canvas.height * 0.62);

    post({ type: 'typed', dataUrl: trimToInk(canvas) });
  };
</script>
</body>
</html>`;

const CANVAS_HTML = `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<style>
  html, body { margin:0; padding:0; height:100%; background:#fffdf8; overflow:hidden; }
  #pad { display:block; width:100%; height:100%; touch-action:none; }
  #line { position:absolute; left:24px; right:24px; bottom:34px; height:1px; background:#d1d5db; pointer-events:none; }
  #hint { position:absolute; inset:0; display:flex; align-items:center; justify-content:center;
          color:#9ca3af; font:15px -apple-system,Roboto,sans-serif; pointer-events:none; }
</style>
</head>
<body>
<canvas id="pad"></canvas>
<div id="line"></div>
<div id="hint">HINT_TEXT</div>
<script>
  var canvas = document.getElementById('pad');
  var hint = document.getElementById('hint');
  var ctx = canvas.getContext('2d');
  var drawing = false;
  var hasInk = false;
  var ratio = window.devicePixelRatio || 1;

  function post(payload) {
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify(payload));
    }
  }

  function trimToInk(source, alphaThreshold) {
    var sctx = source.getContext('2d');
    var w = source.width, h = source.height;
    var data = sctx.getImageData(0, 0, w, h).data;
    var minX = w, minY = h, maxX = -1, maxY = -1;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] > alphaThreshold) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return null;
    var pad = 6;
    minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
    maxX = Math.min(w - 1, maxX + pad); maxY = Math.min(h - 1, maxY + pad);
    var cw = maxX - minX + 1, ch = maxY - minY + 1;
    var out = document.createElement('canvas');
    out.width = cw; out.height = ch;
    out.getContext('2d').drawImage(source, minX, minY, cw, ch, 0, 0, cw, ch);
    return out.toDataURL('image/png');
  }

  function stripLightBackground(target) {
    var tctx = target.getContext('2d');
    var img = tctx.getImageData(0, 0, target.width, target.height);
    var d = img.data;
    for (var i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      var luma = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (luma >= 232) d[i + 3] = 0;
    }
    tctx.putImageData(img, 0, 0);
  }

  function setup() {
    var rect = canvas.getBoundingClientRect();
    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round(rect.height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#111827';
  }

  function pointOf(event) {
    var rect = canvas.getBoundingClientRect();
    var source = event.touches && event.touches.length ? event.touches[0] : event;
    return { x: source.clientX - rect.left, y: source.clientY - rect.top };
  }

  function start(event) {
    event.preventDefault();
    drawing = true;
    var p = pointOf(event);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + 0.01, p.y + 0.01);
    ctx.stroke();
    if (!hasInk) { hasInk = true; hint.style.display = 'none'; post({ type: 'ink' }); }
  }

  function move(event) {
    if (!drawing) return;
    event.preventDefault();
    var p = pointOf(event);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }

  function end(event) {
    if (!drawing) return;
    event.preventDefault();
    drawing = false;
    var trimmed = trimToInk(canvas, 12);
    if (trimmed) post({ type: 'signature', dataUrl: trimmed });
  }

  window.__emClear = function () {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    setup();
    hasInk = false;
    hint.style.display = 'flex';
    post({ type: 'cleared' });
  };

  canvas.addEventListener('touchstart', start, { passive: false });
  canvas.addEventListener('touchmove', move, { passive: false });
  canvas.addEventListener('touchend', end, { passive: false });
  canvas.addEventListener('touchcancel', end, { passive: false });
  canvas.addEventListener('mousedown', start);
  canvas.addEventListener('mousemove', move);
  canvas.addEventListener('mouseup', end);
  canvas.addEventListener('mouseleave', end);

  window.addEventListener('resize', setup);
  setup();
</script>
</body>
</html>`;

const UPLOAD_HTML = `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<style>
  html, body { margin:0; padding:0; height:100%; background:#fffdf8;
               font:14px -apple-system,Roboto,sans-serif; color:#1f2937; }
  #zone { height:100%; display:flex; flex-direction:column; align-items:center;
          justify-content:center; gap:8px; text-align:center; padding:16px; }
  #zone.hidden { display:none; }
  #cta { background:#c00000; color:#fff; border:none; border-radius:999px;
         padding:10px 22px; font-weight:700; font-size:14px; }
  #hint { color:#6b7280; font-size:11px; line-height:1.4; max-width:260px; }
  #err { color:#dc2626; font-size:11px; }
  #preview { display:none; height:100%; width:100%; object-fit:contain; padding:10px; box-sizing:border-box; }
  #file { display:none; }
</style>
</head>
<body>
<div id="zone">
  <button id="cta" type="button">UPLOAD_CTA</button>
  <div id="hint">UPLOAD_HINT</div>
  <div id="err"></div>
</div>
<img id="preview" />
<input id="file" type="file" accept="image/*" />
<script>
  var zone = document.getElementById('zone');
  var file = document.getElementById('file');
  var preview = document.getElementById('preview');
  var err = document.getElementById('err');

  function post(payload) {
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify(payload));
    }
  }

  function trimToInk(source, alphaThreshold) {
    var sctx = source.getContext('2d');
    var w = source.width, h = source.height;
    var data = sctx.getImageData(0, 0, w, h).data;
    var minX = w, minY = h, maxX = -1, maxY = -1;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] > alphaThreshold) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return null;
    var pad = 6;
    minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
    maxX = Math.min(w - 1, maxX + pad); maxY = Math.min(h - 1, maxY + pad);
    var cw = maxX - minX + 1, ch = maxY - minY + 1;
    var out = document.createElement('canvas');
    out.width = cw; out.height = ch;
    out.getContext('2d').drawImage(source, minX, minY, cw, ch, 0, 0, cw, ch);
    return out.toDataURL('image/png');
  }

  function stripLightBackground(target) {
    var tctx = target.getContext('2d');
    var img = tctx.getImageData(0, 0, target.width, target.height);
    var d = img.data;
    for (var i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      var luma = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (luma >= 232) d[i + 3] = 0;
    }
    tctx.putImageData(img, 0, 0);
  }

  document.getElementById('cta').addEventListener('click', function () {
    err.textContent = '';
    file.click();
  });

  file.addEventListener('change', function () {
    var picked = file.files && file.files[0];
    if (!picked) return;
    var reader = new FileReader();
    reader.onerror = function () { err.textContent = 'UPLOAD_FAILED'; };
    reader.onload = function () {
      var image = new Image();
      image.onerror = function () { err.textContent = 'UPLOAD_FAILED'; };
      image.onload = function () {
        var maxSide = 1400;
        var scale = Math.min(1, maxSide / Math.max(image.width, image.height));
        var canvas = document.createElement('canvas');
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        stripLightBackground(canvas);
        var trimmed = trimToInk(canvas, 12);
        if (!trimmed) { err.textContent = 'UPLOAD_EMPTY'; return; }
        preview.src = trimmed;
        preview.style.display = 'block';
        zone.className = 'hidden';
        post({ type: 'upload', dataUrl: trimmed });
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(picked);
  });

  window.__emResetUpload = function () {
    preview.style.display = 'none';
    preview.removeAttribute('src');
    zone.className = '';
    err.textContent = '';
    file.value = '';
    post({ type: 'uploadCleared' });
  };
</script>
</body>
</html>`;

export interface SignaturePadModalProps {
  visible: boolean;
  signerName: string;
  signerPlacement?: string;
  documentLabel?: string;
  submitting?: boolean;
  error?: string | null;
  standalone?: boolean;
  initialMethod?: 'draw' | 'type' | 'upload' | 'saved';
  onClose: () => void;
  onSubmit: (payload: SignPayload) => void;
}

export function SignaturePadModal({
  visible,
  signerName,
  signerPlacement,
  documentLabel,
  submitting = false,
  error = null,
  standalone = false,
  initialMethod = 'draw',
  onClose,
  onSubmit,
}: SignaturePadModalProps) {
  const {t} = useTranslation();
  const webRef = useRef<any>(null);
  const uploadRef = useRef<any>(null);
  const typedRef = useRef<any>(null);

  const [method, setMethod] = useState<'draw' | 'type' | 'upload' | 'saved'>(
    'draw',
  );
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [uploadDataUrl, setUploadDataUrl] = useState<string | null>(null);
  const [typedDataUrl, setTypedDataUrl] = useState<string | null>(null);
  const [hasInk, setHasInk] = useState(false);
  const [typedName, setTypedName] = useState(signerName);
  const [printedName, setPrintedName] = useState(signerName);
  const [fontIndex, setFontIndex] = useState(0);
  const [consent, setConsent] = useState(false);
  const [locating, setLocating] = useState(false);
  const [outcome, setOutcome] = useState<GeolocationOutcome | null>(null);

  const [savedSignatures, setSavedSignatures] = useState<SavedSignature[]>([]);
  const [savedLoading, setSavedLoading] = useState(false);
  const [savedError, setSavedError] = useState<string | null>(null);
  const [selectedSavedImage, setSelectedSavedImage] = useState<string | null>(
    null,
  );
  const [saveLabel, setSaveLabel] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const requestLocation = useCallback(async () => {
    setLocating(true);
    const next = await captureLocation();
    setOutcome(next);
    setLocating(false);
  }, []);

  const loadSavedSignatures = useCallback(async () => {
    setSavedLoading(true);
    setSavedError(null);
    try {
      const signatures = await signatureApi.listSaved();
      setSavedSignatures(signatures);
    } catch (err) {
      setSavedError(
        err instanceof Error ? err.message : t('signatures.pad.savedLoadFailed'),
      );
    } finally {
      setSavedLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (!visible) {
      return;
    }
    setMethod(initialMethod);
    setDataUrl(null);
    setUploadDataUrl(null);
    setTypedDataUrl(null);
    setHasInk(false);
    setTypedName(signerName);
    setPrintedName(signerName);
    setFontIndex(0);
    setConsent(false);
    setOutcome(null);
    setSelectedSavedImage(null);
    setSaveLabel('');
    setSaveError(null);
    if (!standalone) {
      requestLocation();
    }
    loadSavedSignatures();
  }, [
    visible,
    signerName,
    standalone,
    initialMethod,
    requestLocation,
    loadSavedSignatures,
  ]);

  const renderTyped = useCallback(() => {
    const family = SIGNATURE_FONTS[fontIndex].family;
    typedRef.current?.injectJavaScript(
      `window.__emTyped && window.__emTyped(${JSON.stringify(
        typedName,
      )}, ${JSON.stringify(family)}); true;`,
    );
  }, [typedName, fontIndex]);

  useEffect(() => {
    if (!visible || method !== 'type') {
      return;
    }
    const timeout = setTimeout(renderTyped, 250);
    return () => clearTimeout(timeout);
  }, [visible, method, renderTyped]);

  const handleMessage = (event: any) => {
    try {
      const payload = JSON.parse(event.nativeEvent.data);
      if (payload.type === 'ink') {
        setHasInk(true);
      } else if (payload.type === 'signature') {
        setDataUrl(payload.dataUrl);
      } else if (payload.type === 'cleared') {
        setHasInk(false);
        setDataUrl(null);
      } else if (payload.type === 'upload') {
        setUploadDataUrl(payload.dataUrl);
      } else if (payload.type === 'uploadCleared') {
        setUploadDataUrl(null);
      } else if (payload.type === 'typed') {
        setTypedDataUrl(payload.dataUrl ?? null);
      }
    } catch {
      return;
    }
  };

  const clearCanvas = () => {
    webRef.current?.injectJavaScript('window.__emClear(); true;');
  };

  const currentSignatureImage = (): string | undefined => {
    if (method === 'draw') return dataUrl ?? undefined;
    if (method === 'upload') return uploadDataUrl ?? undefined;
    if (method === 'saved') return selectedSavedImage ?? undefined;
    return typedDataUrl ?? undefined;
  };

  const complete =
    method === 'draw'
      ? !!dataUrl
      : method === 'upload'
      ? !!uploadDataUrl
      : method === 'saved'
      ? !!selectedSavedImage
      : typedName.trim().length > 0;
  const canSign =
    complete && printedName.trim().length > 0 && consent && !submitting;
  const canSaveCurrent = method !== 'saved' && complete && !saving;

  const useSavedSignature = (signature: SavedSignature) => {
    setSelectedSavedImage(signature.imageDataUrl);
  };

  const deleteSavedSignature = async (id: string) => {
    try {
      await signatureApi.deleteSaved(id);
      setSavedSignatures(prev => prev.filter(signature => signature.id !== id));
      if (savedSignatures.find(signature => signature.id === id)?.imageDataUrl === selectedSavedImage) {
        setSelectedSavedImage(null);
      }
    } catch (err) {
      setSavedError(
        err instanceof Error ? err.message : t('signatures.pad.savedDeleteFailed'),
      );
    }
  };

  const saveCurrentSignature = async () => {
    const image = currentSignatureImage();
    const label = saveLabel.trim();
    if (!image || !label || method === 'saved') {
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const created = await signatureApi.createSaved({
        label,
        method,
        signatureImage: image,
        typedName: method === 'type' ? typedName.trim() : undefined,
        typedFontFamily:
          method === 'type' ? SIGNATURE_FONTS[fontIndex].family : undefined,
      });
      setSavedSignatures(prev => [created, ...prev]);
      setSaveLabel('');
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : t('signatures.pad.saveFailed'),
      );
    } finally {
      setSaving(false);
    }
  };

  const submit = () => {
    if (!canSign) {
      return;
    }
    onSubmit({
      method: method === 'type' ? 'type' : 'draw',
      printedName: printedName.trim(),
      signatureImage: currentSignatureImage(),
      typedName: method === 'type' ? typedName.trim() : undefined,
      typedFontFamily:
        method === 'type' ? SIGNATURE_FONTS[fontIndex].family : undefined,
      consentAccepted: true,
      location: outcome?.status === 'captured' ? outcome.location : null,
    });
  };

  const locationLabel = () => {
    if (locating) {
      return t('signatures.sign.locating');
    }
    if (outcome?.status === 'captured') {
      return t('signatures.sign.locationCaptured', {
        lat: outcome.location.latitude.toFixed(5),
        lng: outcome.location.longitude.toFixed(5),
      });
    }
    if (outcome?.status === 'denied') {
      return t('signatures.sign.locationDenied');
    }
    if (outcome?.status === 'timeout') {
      return t('signatures.sign.locationTimeout');
    }
    return t('signatures.sign.locationUnavailable');
  };

  const locationOk = outcome?.status === 'captured';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={styles.title}>
                {standalone
                  ? t('signatures.pad.savedTab')
                  : t('signatures.sign.title')}
              </Text>
              {standalone ? (
                <Text style={styles.subtitle} numberOfLines={2}>
                  {t('signatures.overview.savedDescription')}
                </Text>
              ) : (
                <Text style={styles.subtitle} numberOfLines={2}>
                  {signerPlacement
                    ? t('signatures.sign.subtitleWithPlacement', {
                        name: signerName,
                        placement: signerPlacement,
                      })
                    : t('signatures.sign.subtitle', {name: signerName})}
                </Text>
              )}
            </View>
            <TouchableOpacity
              onPress={onClose}
              disabled={submitting}
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={22} color={Colors.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
          >
            {documentLabel ? (
              <Text style={styles.docLine}>
                {t('signatures.sign.documentLine', {document: documentLabel})}
              </Text>
            ) : null}

            {error ? (
              <View style={styles.errorBox}>
                <Ionicons
                  name="alert-circle-outline"
                  size={16}
                  color="#dc2626"
                />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {standalone ? null : (
              <View>
                <Text style={styles.fieldLabel}>
                  {t('signatures.sign.printedName')}
                </Text>
                <TextInput
                  style={styles.input}
                  value={printedName}
                  onChangeText={setPrintedName}
                  placeholder={t('signatures.sign.printedNamePlaceholder')}
                  placeholderTextColor={Colors.textMuted}
                  editable={!submitting}
                  autoCapitalize="words"
                />
                <Text style={styles.fieldHint}>
                  {t('signatures.sign.printedNameHint')}
                </Text>
              </View>
            )}

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.tabsScroll}
            >
              <View style={styles.tabs}>
                {(['type', 'saved', 'upload', 'draw'] as const).map(key => (
                  <TouchableOpacity
                    key={key}
                    style={[styles.tab, method === key && styles.tabActive]}
                    onPress={() => setMethod(key)}
                    disabled={submitting}
                  >
                    <Text
                      style={[
                        styles.tabText,
                        method === key && styles.tabTextActive,
                      ]}
                    >
                      {t(`signatures.pad.${key}Tab`)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            {method === 'draw' ? (
              <View>
                <View style={styles.canvasBox}>
                  {WebViewComp ? (
                    <WebViewComp
                      ref={webRef}
                      originWhitelist={['*']}
                      source={{
                        html: CANVAS_HTML.replace(
                          'HINT_TEXT',
                          t('signatures.pad.drawHint'),
                        ),
                      }}
                      onMessage={handleMessage}
                      scrollEnabled={false}
                      style={styles.canvas}
                      androidLayerType="hardware"
                    />
                  ) : (
                    <View style={styles.canvasFallback}>
                      <Text style={styles.canvasFallbackText}>
                        {t('signatures.pad.drawUnavailable')}
                      </Text>
                    </View>
                  )}
                </View>
                <TouchableOpacity
                  style={styles.clearBtn}
                  onPress={clearCanvas}
                  disabled={!hasInk || submitting}
                >
                  <Ionicons
                    name="refresh-outline"
                    size={14}
                    color={hasInk ? Colors.primary : Colors.textMuted}
                  />
                  <Text
                    style={[
                      styles.clearBtnText,
                      !hasInk && styles.clearBtnTextOff,
                    ]}
                  >
                    {t('signatures.pad.clear')}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : method === 'type' ? (
              <View>
                <TextInput
                  style={styles.input}
                  value={typedName}
                  onChangeText={setTypedName}
                  placeholder={t('signatures.pad.typePlaceholder')}
                  placeholderTextColor={Colors.textMuted}
                  editable={!submitting}
                  autoCapitalize="words"
                />
                <View style={styles.fontRow}>
                  {SIGNATURE_FONTS.map((font, index) => (
                    <TouchableOpacity
                      key={font.id}
                      style={[
                        styles.fontChip,
                        fontIndex === index && styles.fontChipActive,
                      ]}
                      onPress={() => setFontIndex(index)}
                      disabled={submitting}
                    >
                      <Text
                        numberOfLines={1}
                        style={[styles.fontChipText, {fontFamily: font.native}]}
                      >
                        {typedName.trim() || t('signatures.pad.fontSample')}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <View style={styles.previewBox}>
                  {typedDataUrl ? (
                    <Image
                      source={{uri: typedDataUrl}}
                      style={styles.previewImage}
                      resizeMode="contain"
                    />
                  ) : (
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.previewText,
                        {fontFamily: SIGNATURE_FONTS[fontIndex].native},
                      ]}
                    >
                      {typedName.trim() || t('signatures.pad.typePlaceholder')}
                    </Text>
                  )}
                </View>
                {WebViewComp ? (
                  <WebViewComp
                    ref={typedRef}
                    originWhitelist={['*']}
                    source={{html: TYPED_HTML}}
                    onMessage={handleMessage}
                    onLoadEnd={renderTyped}
                    scrollEnabled={false}
                    style={styles.typedRenderer}
                  />
                ) : null}
              </View>
            ) : null}

            {method === 'upload' ? (
              <View>
                <View style={styles.canvasBox}>
                  {WebViewComp ? (
                    <WebViewComp
                      ref={uploadRef}
                      originWhitelist={['*']}
                      source={{
                        html: UPLOAD_HTML.replace(
                          'UPLOAD_CTA',
                          t('signatures.pad.uploadCta'),
                        )
                          .replace(
                            'UPLOAD_HINT',
                            t('signatures.pad.uploadHint'),
                          )
                          .replace(
                            /UPLOAD_FAILED/g,
                            t('signatures.pad.uploadFailed'),
                          )
                          .replace(
                            'UPLOAD_EMPTY',
                            t('signatures.pad.uploadEmpty'),
                          ),
                      }}
                      onMessage={handleMessage}
                      scrollEnabled={false}
                      style={styles.canvas}
                      allowFileAccess
                      allowFileAccessFromFileURLs
                      androidLayerType="hardware"
                    />
                  ) : (
                    <View style={styles.canvasFallback}>
                      <Text style={styles.canvasFallbackText}>
                        {t('signatures.pad.uploadUnavailable')}
                      </Text>
                    </View>
                  )}
                </View>
                {uploadDataUrl ? (
                  <TouchableOpacity
                    style={styles.clearBtn}
                    onPress={() =>
                      uploadRef.current?.injectJavaScript(
                        'window.__emResetUpload(); true;',
                      )
                    }
                    disabled={submitting}
                  >
                    <Ionicons
                      name="refresh-outline"
                      size={14}
                      color={Colors.primary}
                    />
                    <Text style={styles.clearBtnText}>
                      {t('signatures.pad.uploadReplace')}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : null}

            {method === 'saved' ? (
              <View>
                {savedLoading ? (
                  <Text style={styles.savedHint}>
                    {t('signatures.pad.savedLoading')}
                  </Text>
                ) : null}
                {savedError ? (
                  <Text style={styles.savedError}>{savedError}</Text>
                ) : null}
                {!savedLoading && savedSignatures.length === 0 ? (
                  <Text style={styles.savedHint}>
                    {t('signatures.pad.savedEmpty')}
                  </Text>
                ) : null}
                <View style={styles.savedGrid}>
                  {savedSignatures.map(signature => (
                    <View
                      key={signature.id}
                      style={[
                        styles.savedItem,
                        selectedSavedImage === signature.imageDataUrl &&
                          styles.savedItemActive,
                      ]}
                    >
                      <TouchableOpacity
                        style={styles.savedThumb}
                        onPress={() => useSavedSignature(signature)}
                        disabled={submitting}
                      >
                        <Image
                          source={{uri: signature.imageDataUrl}}
                          style={styles.savedThumbImage}
                          resizeMode="contain"
                        />
                      </TouchableOpacity>
                      <View style={styles.savedMeta}>
                        <Text style={styles.savedLabel} numberOfLines={1}>
                          {signature.label}
                        </Text>
                        <TouchableOpacity
                          onPress={() => deleteSavedSignature(signature.id)}
                          disabled={submitting}
                        >
                          <Ionicons
                            name="trash-outline"
                            size={16}
                            color={Colors.textMuted}
                          />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {canSaveCurrent ? (
              <View style={styles.saveRow}>
                <TextInput
                  style={[styles.input, styles.saveInput]}
                  value={saveLabel}
                  onChangeText={setSaveLabel}
                  placeholder={t('signatures.pad.saveLabelPlaceholder')}
                  placeholderTextColor={Colors.textMuted}
                  editable={!saving}
                />
                <TouchableOpacity
                  style={[
                    styles.saveBtn,
                    (!saveLabel.trim() || saving) && styles.saveBtnOff,
                  ]}
                  onPress={saveCurrentSignature}
                  disabled={!saveLabel.trim() || saving}
                >
                  {saving ? (
                    <ActivityIndicator size="small" color={Colors.textWhite} />
                  ) : (
                    <>
                      <Ionicons
                        name="bookmark-outline"
                        size={14}
                        color={Colors.textWhite}
                      />
                      <Text style={styles.saveBtnText}>
                        {t('signatures.pad.saveButton')}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            ) : null}
            {saveError ? <Text style={styles.savedError}>{saveError}</Text> : null}

            {standalone ? null : (
              <View style={styles.locRow}>
                <Ionicons
                  name="location-outline"
                  size={16}
                  color={Colors.primary}
                />
                {locating ? (
                  <ActivityIndicator size="small" color={Colors.primary} />
                ) : null}
                <Text
                  style={[
                    styles.locText,
                    locationOk ? styles.locTextOk : styles.locTextWarn,
                  ]}
                  numberOfLines={3}
                >
                  {locationLabel()}
                </Text>
                {!locating && !locationOk ? (
                  <TouchableOpacity
                    onPress={requestLocation}
                    disabled={submitting}
                  >
                    <Text style={styles.locRetry}>
                      {t('signatures.sign.retryLocation')}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            )}

            {standalone ? null : (
              <TouchableOpacity
                style={styles.consentRow}
                onPress={() => setConsent(value => !value)}
                disabled={submitting}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={consent ? 'checkbox' : 'square-outline'}
                  size={20}
                  color={consent ? Colors.primary : Colors.textMuted}
                />
                <Text style={styles.consentText}>
                  {t('signatures.sign.consent')}
                </Text>
              </TouchableOpacity>
            )}
          </ScrollView>

          <View style={styles.footer}>
            {standalone ? (
              <TouchableOpacity
                style={[styles.footerBtn, styles.signBtn]}
                onPress={onClose}
              >
                <Text style={styles.signBtnText}>{t('common.done')}</Text>
              </TouchableOpacity>
            ) : (
              <>
                <TouchableOpacity
                  style={[styles.footerBtn, styles.cancelBtn]}
                  onPress={onClose}
                  disabled={submitting}
                >
                  <Text style={styles.cancelBtnText}>{t('common.cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.footerBtn,
                    styles.signBtn,
                    !canSign && styles.signBtnOff,
                  ]}
                  onPress={submit}
                  disabled={!canSign}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color={Colors.textWhite} />
                  ) : (
                    <Text style={styles.signBtnText}>
                      {t('signatures.sign.submit')}
                    </Text>
                  )}
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: Colors.overlay,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '92%',
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerText: {flex: 1, minWidth: 0},
  title: {fontSize: FontSize.lg, fontWeight: '700', color: Colors.textPrimary},
  subtitle: {fontSize: FontSize.xs, color: Colors.textMuted, marginTop: 2},
  closeBtn: {padding: Spacing.xs},

  body: {maxHeight: 520},
  bodyContent: {padding: Spacing.lg, gap: Spacing.md},
  docLine: {fontSize: FontSize.xs, color: Colors.textMuted},

  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  errorText: {flex: 1, fontSize: FontSize.xs, color: '#dc2626'},

  tabs: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    padding: 4,
    gap: 4,
    borderRadius: Radius.full,
    backgroundColor: Colors.gray100,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  tabsScroll: {flexGrow: 0},
  tab: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  tabActive: {backgroundColor: Colors.primary},
  tabText: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  tabTextActive: {color: Colors.textWhite},

  savedHint: {fontSize: FontSize.sm, color: Colors.textMuted},
  savedError: {fontSize: FontSize.sm, color: '#dc2626'},
  savedGrid: {flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm},
  savedItem: {
    width: '47%',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    backgroundColor: '#fffdf8',
  },
  savedItemActive: {borderColor: Colors.primary, borderWidth: 2},
  savedThumb: {
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xs,
  },
  savedThumbImage: {width: '100%', height: '100%'},
  savedMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  savedLabel: {flex: 1, fontSize: FontSize.xs, color: Colors.textSecondary},

  saveRow: {flexDirection: 'row', gap: Spacing.sm, alignItems: 'center'},
  saveInput: {flex: 1},
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Colors.primary,
  },
  saveBtnOff: {opacity: 0.5},
  saveBtnText: {fontSize: FontSize.sm, fontWeight: '700', color: Colors.textWhite},

  canvasBox: {
    height: 190,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colors.borderStrong,
    overflow: 'hidden',
    backgroundColor: '#fffdf8',
  },
  canvas: {flex: 1, backgroundColor: '#fffdf8'},
  canvasFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  canvasFallbackText: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
    textAlign: 'center',
  },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    gap: 4,
    marginTop: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
  },
  clearBtnText: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Colors.primary,
  },
  clearBtnTextOff: {color: Colors.textMuted},

  fieldLabel: {
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Colors.textSecondary,
    marginBottom: 4,
  },
  fieldHint: {fontSize: 10, color: Colors.textMuted, marginTop: 4},
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Platform.OS === 'ios' ? Spacing.md : Spacing.sm,
    fontSize: FontSize.md,
    color: Colors.textPrimary,
    backgroundColor: Colors.surface,
  },
  fontRow: {flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.sm},
  fontChip: {
    flex: 1,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  fontChipActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryLight,
  },
  fontChipText: {fontSize: 18, color: Colors.textPrimary, textAlign: 'center'},
  previewBox: {
    marginTop: Spacing.sm,
    height: 84,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colors.borderStrong,
    backgroundColor: '#fffdf8',
    paddingHorizontal: Spacing.md,
  },
  previewText: {fontSize: 30, color: '#111827'},
  previewImage: {width: '100%', height: 64},
  typedRenderer: {width: 1, height: 1, opacity: 0},

  locRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.gray50,
  },
  locText: {flex: 1, fontSize: FontSize.xs},
  locTextOk: {color: Colors.greenDark},
  locTextWarn: {color: Colors.orangeDark},
  locRetry: {fontSize: FontSize.xs, fontWeight: '700', color: Colors.primary},

  consentRow: {flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm},
  consentText: {
    flex: 1,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    lineHeight: 18,
  },

  footer: {
    flexDirection: 'row',
    gap: Spacing.sm,
    padding: Spacing.lg,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  footerBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.md,
    borderRadius: Radius.md,
  },
  cancelBtn: {
    backgroundColor: Colors.gray100,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cancelBtnText: {
    fontSize: FontSize.md,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  signBtn: {backgroundColor: Colors.primary},
  signBtnOff: {opacity: 0.5},
  signBtnText: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.textWhite,
  },
});
