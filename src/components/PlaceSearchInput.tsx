import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { MapPin, Search } from 'lucide-react';
import type { LatLng } from '../types';

interface PlaceSearchInputProps {
  placeholder?: string;
  initialValue?: string;
  locationBias?: LatLng;
  onPlaceSelected: (coords: LatLng, label: string) => void;
}

function checkQuotaError(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  if (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('429')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}

export const PlaceSearchInput: React.FC<PlaceSearchInputProps> = ({
  placeholder = 'Search address or neighborhood...',
  initialValue = '',
  locationBias,
  onPlaceSelected,
}) => {
  const placesLib = useMapsLibrary('places');
  const [inputValue, setInputValue] = useState(initialValue);
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [open, setOpen] = useState(false);

  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const biasLat = locationBias?.lat;
  const biasLng = locationBias?.lng;

  const trimmed = inputValue.trim();

  useEffect(() => {
    if (!placesLib || !open) return;

    if (trimmed.length < 2) {
      lastFetchedKeyRef.current = null;
      setSuggestions([]);
      setError(null);
      setIsLoading(false);
      return;
    }

    const requestKey = `${trimmed}::${biasLat ?? ''},${biasLng ?? ''}::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      const request: google.maps.places.AutocompleteRequest = {
        input: trimmed,
        sessionToken: sessionTokenRef.current,
        ...(biasLat !== undefined && biasLng !== undefined
          ? {
              locationBias: {
                center: { lat: biasLat, lng: biasLng },
                radius: 25000,
              },
            }
          : {}),
      };

      setIsLoading(true);
      setError(null);

      AutocompleteSuggestion.fetchAutocompleteSuggestions(request)
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setSuggestions(res.suggestions ?? []);
          setIsLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          completed = true;
          setSuggestions([]);
          setIsLoading(false);
          checkQuotaError(err);
          setError('Search unavailable right now.');
          console.error('Autocomplete request failed:', err);
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      if (!completed && lastFetchedKeyRef.current === requestKey) {
        lastFetchedKeyRef.current = null;
        setIsLoading(false);
      }
    };
  }, [placesLib, trimmed, biasLat, biasLng, retryCount, open]);

  const handleSelect = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      const place = suggestion.placePrediction.toPlace();
      const predText = suggestion.placePrediction.text.text;

      try {
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location'],
        });
        const loc = place.location;
        if (loc) {
          const coords: LatLng = { lat: loc.lat(), lng: loc.lng() };
          const label = place.displayName || place.formattedAddress || predText;
          setInputValue(label);
          setOpen(false);
          setSuggestions([]);
          sessionTokenRef.current = null;
          lastFetchedKeyRef.current = null;
          onPlaceSelected(coords, label);
        }
      } catch (err: unknown) {
        checkQuotaError(err);
        setError('Could not load selected place coordinates.');
        console.error('Place fetchFields failed:', err);
      }
    },
    [placesLib, onPlaceSelected]
  );

  return (
    <div className="relative w-full">
      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
        <input
          type="text"
          value={inputValue}
          onChange={(e) => {
            setInputValue(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
        />
      </div>

      {error && (
        <div className="mt-1.5 flex items-center justify-between text-xs text-red-600 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 rounded-lg px-2.5 py-1.5">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => {
              lastFetchedKeyRef.current = null;
              setError(null);
              setRetryCount((c) => c + 1);
            }}
            className="font-semibold underline ml-2 whitespace-nowrap shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {open && (isLoading || suggestions.length > 0) && (
        <div className="absolute z-30 left-0 right-0 mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg overflow-hidden max-h-60 overflow-y-auto">
          {isLoading && suggestions.length === 0 && (
            <div className="px-3 py-2.5 text-xs text-slate-500 dark:text-slate-400">
              Searching places...
            </div>
          )}
          {suggestions.map((suggestion) => {
            const pred = suggestion.placePrediction;
            if (!pred) return null;
            return (
              <button
                key={pred.placeId || pred.text.text}
                type="button"
                onClick={() => {
                  void handleSelect(suggestion);
                }}
                className="w-full text-left px-3 py-2.5 text-xs text-slate-800 dark:text-slate-200 hover:bg-orange-50 dark:hover:bg-slate-800 flex items-start gap-2 border-b border-slate-100 dark:border-slate-800 last:border-b-0 transition-colors"
              >
                <MapPin className="w-3.5 h-3.5 text-orange-600 mt-0.5 shrink-0" />
                <span className="leading-snug">{pred.text.text}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
