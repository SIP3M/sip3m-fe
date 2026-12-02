import React, { useEffect, useMemo, useState } from 'react';
import { Search, AlertCircle, Loader2 } from 'lucide-react';
import { searchMahasiswa, Mahasiswa } from '../proposal.api';
import { debounce } from 'lodash';
import {
  useFloating,
  useClick,
  useDismiss,
  useInteractions,
  autoUpdate,
  offset,
  shift,
  size,
} from '@floating-ui/react';
import { createPortal } from 'react-dom';

interface MahasiswaAutocompleteProps {
  onSelect: (mahasiswa: Mahasiswa) => void;
  placeholder?: string;
}

export default function MahasiswaAutocomplete({ 
  onSelect, 
  placeholder = "Cari atau ketik nama mahasiswa..." 
}: MahasiswaAutocompleteProps) {
  const [input, setInput] = useState('');
  const [suggestions, setSuggestions] = useState<Mahasiswa[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const { refs, floatingStyles, context } = useFloating({
    open: isOpen,
    onOpenChange: setIsOpen,
    placement: "bottom-start",
    strategy: "absolute",
    middleware: [
      offset(4),
      shift({ padding: 8, mainAxis: false, crossAxis: true }),
      size({
        apply({ rects, elements }) {
          elements.floating.style.width = `${rects.reference.width}px`;
        },
      }),
    ],
    whileElementsMounted: autoUpdate,
  });

  const click = useClick(context);
  const dismiss = useDismiss(context);
  const { getFloatingProps } = useInteractions([click, dismiss]);

  // Debounced search function
  const debouncedSearch = useMemo(
    () => debounce(async (query: string) => {
      if (query.length < 2) {
        setSuggestions([]);
        setError(null);
        return;
      }

      setLoading(true);
      setError(null);
      
      try {
        const response = await searchMahasiswa(query);
        setSuggestions(response.data || []);
        setIsOpen(true);
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : 'Gagal mencari mahasiswa. Silakan coba lagi.';
        setError(message);
        setSuggestions([]);
      } finally {
        setLoading(false);
      }
    }, 300),
    [],
  );

  useEffect(() => () => debouncedSearch.cancel(), [debouncedSearch]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setInput(value);
    
    if (value.length < 2) {
      setSuggestions([]);
      setIsOpen(false);
      setError(null);
    } else {
      debouncedSearch(value);
    }
  };

  const handleSelect = (mahasiswa: Mahasiswa) => {
    setInput(mahasiswa.name);
    setSuggestions([]);
    setIsOpen(false);
    setError(null);
    onSelect(mahasiswa);
  };

  return (
    <>
      <div className="relative w-full">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={16} />
          <input
            ref={refs.setReference}
            type="text"
            value={input}
            onChange={handleInputChange}
            onFocus={() => input.length >= 2 && setIsOpen(true)}
            placeholder={placeholder}
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-gray-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-200 outline-none transition-all bg-white"
          />
          {loading && (
            <Loader2 className="absolute right-3 top-1/2 transform -translate-y-1/2 text-blue-500 animate-spin" size={16} />
          )}
        </div>

        {/* Error message */}
        {error && (
          <div className="mt-2 flex items-center gap-2 p-2.5 bg-red-50 border border-red-200 rounded-lg">
            <AlertCircle size={14} className="text-red-500 flex-shrink-0" />
            <p className="text-xs text-red-600">{error}</p>
          </div>
        )}
      </div>

      {/* Dropdown suggestions - using Portal to escape overflow containers */}
      {isOpen && createPortal(
        <div
          ref={refs.setFloating}
          style={floatingStyles}
          {...getFloatingProps()}
          className="z-[9999] bg-white border border-gray-300 rounded-xl shadow-2xl max-h-64 overflow-y-auto"
        >
          {suggestions.length > 0 ? (
            <ul className="divide-y divide-gray-100">
              {suggestions.map((mahasiswa) => (
                <li key={mahasiswa.id}>
                  <button
                    type="button"
                    onClick={() => handleSelect(mahasiswa)}
                    className="w-full text-left px-4 py-3 hover:bg-blue-50 transition-colors focus:outline-none focus:bg-blue-50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-800 truncate">{mahasiswa.name}</p>
                        <p className="text-xs text-gray-500">{mahasiswa.nim}</p>
                        <p className="text-xs text-gray-400 truncate">{mahasiswa.program_studi.nama}</p>
                      </div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            !loading && (
              <div className="px-4 py-8 text-center">
                <p className="text-sm text-gray-500">Tidak ada hasil ditemukan</p>
              </div>
            )
          )}
        </div>,
        document.body
      )}
    </>
  );
}
