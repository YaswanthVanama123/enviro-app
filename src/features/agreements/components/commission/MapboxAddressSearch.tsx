import React, {useCallback, useEffect, useRef, useState} from 'react';
import {View, TextInput, Text, TouchableOpacity, StyleSheet, ActivityIndicator} from 'react-native';
import {MAPBOX_ACCESS_TOKEN, isMapboxConfigured} from '../../../../config/mapbox';
import {Colors} from '../../../../theme/colors';
import {Spacing, Radius} from '../../../../theme/spacing';
import {FontSize} from '../../../../theme/typography';

const SUGGEST_URL = 'https://api.mapbox.com/search/searchbox/v1/suggest';
const RETRIEVE_URL = 'https://api.mapbox.com/search/searchbox/v1/retrieve';

export interface MapboxAddressResult {
  formattedAddress: string;
  lat: number;
  lng: number;
}

interface Suggestion {
  mapboxId: string;
  name: string;
  fullAddress: string;
}

function createSessionToken(): string {
  return `session-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function MapboxAddressSearch({
  onSelect,
  placeholder,
  disabled,
}: {
  onSelect: (result: MapboxAddressResult) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sessionTokenRef = useRef(createSessionToken());
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const runSuggest = useCallback((text: string) => {
    if (!isMapboxConfigured()) {
      setError('Mapbox is not configured.');
      return;
    }
    if (!text || text.trim().length < 3) {
      setSuggestions([]);
      return;
    }

    setLoading(true);
    setError(null);

    const params = new URLSearchParams({
      q: text,
      access_token: MAPBOX_ACCESS_TOKEN,
      session_token: sessionTokenRef.current,
      limit: '5',
      country: 'us',
      types: 'address,place,street',
    });

    fetch(`${SUGGEST_URL}?${params.toString()}`)
      .then(res => {
        if (!res.ok) throw new Error(`Mapbox suggest failed (${res.status})`);
        return res.json();
      })
      .then(data => {
        const results: Suggestion[] = (data?.suggestions || []).map((s: any) => ({
          mapboxId: s.mapbox_id,
          name: s.name || '',
          fullAddress: s.full_address || s.place_formatted || s.name || '',
        }));
        setSuggestions(results);
      })
      .catch(err => {
        console.error('[MapboxAddressSearch] suggest error:', err);
        setError('Could not look up addresses right now.');
        setSuggestions([]);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleChangeText = (text: string) => {
    setQuery(text);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => runSuggest(text), 300);
  };

  const handleSelect = (suggestion: Suggestion) => {
    setLoading(true);
    setError(null);
    setSuggestions([]);

    const params = new URLSearchParams({
      access_token: MAPBOX_ACCESS_TOKEN,
      session_token: sessionTokenRef.current,
    });

    fetch(`${RETRIEVE_URL}/${encodeURIComponent(suggestion.mapboxId)}?${params.toString()}`)
      .then(res => {
        if (!res.ok) throw new Error(`Mapbox retrieve failed (${res.status})`);
        return res.json();
      })
      .then(data => {
        const feature = data?.features?.[0];
        const coords = feature?.geometry?.coordinates;
        const formattedAddress = feature?.properties?.full_address || suggestion.fullAddress;

        if (!feature || !Array.isArray(coords) || coords.length < 2) {
          throw new Error('Mapbox did not return valid coordinates for this address');
        }

        const [lng, lat] = coords;
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          throw new Error('Mapbox returned invalid coordinates for this address');
        }

        setQuery(formattedAddress);
        sessionTokenRef.current = createSessionToken();
        onSelect({formattedAddress, lat, lng});
      })
      .catch(err => {
        console.error('[MapboxAddressSearch] retrieve error:', err);
        setError('Could not retrieve that address. Please pick another suggestion.');
      })
      .finally(() => setLoading(false));
  };

  return (
    <View style={styles.container}>
      <TextInput
        style={styles.input}
        value={query}
        onChangeText={handleChangeText}
        placeholder={placeholder || 'Search for the company address…'}
        placeholderTextColor={Colors.gray500}
        editable={!disabled}
        autoCorrect={false}
      />
      {loading && <ActivityIndicator size="small" color={Colors.primary} style={styles.loading} />}
      {error && <Text style={styles.error}>{error}</Text>}
      {suggestions.length > 0 && (
        <View style={styles.dropdown}>
          {suggestions.map(s => (
            <TouchableOpacity key={s.mapboxId} style={styles.option} onPress={() => handleSelect(s)}>
              <Text style={styles.optionName}>{s.name}</Text>
              <Text style={styles.optionAddress}>{s.fullAddress}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {marginVertical: Spacing.sm},
  input: {
    borderWidth: 1,
    borderColor: Colors.gray300,
    borderRadius: Radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: FontSize.sm,
    color: Colors.gray800,
  },
  loading: {marginTop: 6, alignSelf: 'flex-start'},
  error: {marginTop: 6, fontSize: FontSize.xs, color: '#991b1b'},
  dropdown: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: Colors.gray200,
    borderRadius: Radius.sm,
    backgroundColor: '#ffffff',
    overflow: 'hidden',
  },
  option: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray200,
  },
  optionName: {fontSize: FontSize.sm, fontWeight: '700', color: Colors.gray800},
  optionAddress: {fontSize: FontSize.xs, color: Colors.gray500, marginTop: 2},
});

export default MapboxAddressSearch;
