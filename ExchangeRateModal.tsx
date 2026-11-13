import React, { useState } from 'react';
import { useRetail } from '../../context/RetailContext';
import { CurrencyCode, ExchangeRate } from '../../types';
import {
  Coins,
  TrendingUp,
  X,
  CheckCircle2,
  RefreshCw,
  ArrowRightLeft,
  Smartphone,
  Sparkles,
  Calculator,
  Save,
} from 'lucide-react';
import { playSuccessChime } from '../../utils/audio';

interface ExchangeRateModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ExchangeRateModal: React.FC<ExchangeRateModalProps> = ({ isOpen, onClose }) => {
  const { exchangeRates, updateExchangeRate, selectedCurrency, setSelectedCurrency } = useRetail();

  const [editingRates, setEditingRates] = useState<Record<CurrencyCode, string>>(() => {
    const init: Record<string, string> = {};
    exchangeRates.forEach((r) => {
      init[r.code] = r.rate.toString();
    });
    return init as Record<CurrencyCode, string>;
  });

  const [calcAmount, setCalcAmount] = useState('10.00');
  const [calcFromCurrency, setCalcFromCurrency] = useState<CurrencyCode>('USD');
  const [saveSuccess, setSaveSuccess] = useState(false);

  if (!isOpen) return null;

  const handleRateChange = (code: CurrencyCode, val: string) => {
    setEditingRates((prev) => ({ ...prev, [code]: val }));
  };

  const handleSaveRate = (code: CurrencyCode) => {
    const num = parseFloat(editingRates[code]);
    if (num > 0) {
      updateExchangeRate(code, num);
      setSaveSuccess(true);
      playSuccessChime();
      setTimeout(() => setSaveSuccess(false), 2000);
    }
  };

  const handleSaveAll = (e: React.FormEvent) => {
    e.preventDefault();
    Object.entries(editingRates).forEach(([code, val]) => {
      const num = parseFloat(val);
      if (num > 0) {
        updateExchangeRate(code as CurrencyCode, num);
      }
    });
    setSaveSuccess(true);
    playSuccessChime();
    setTimeout(() => setSaveSuccess(false), 2000);
  };

  // Calculator logic
  const calcAmountNum = parseFloat(calcAmount) || 0;
  const fromRate = exchangeRates.find((r) => r.code === calcFromCurrency)?.rate || 1;
  // Convert from calcFromCurrency to USD base
  const amountInUSD = calcFromCurrency === 'USD' ? calcAmountNum : calcAmountNum / fromRate;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl max-w-xl w-full text-neutral-100 max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-neutral-950 px-6 py-4 border-b border-neutral-800 flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center">
              <Coins className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Live Store Exchange Rates &amp; Multi-Currency</h3>
              <p className="text-[11px] text-neutral-400">Reconcile EcoCash, ZiG, ZAR, and regional retail currencies</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-neutral-400 hover:text-white p-1 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 overflow-y-auto text-xs">
          {saveSuccess && (
            <div className="p-3 bg-emerald-950/60 border border-emerald-800 rounded-xl text-emerald-300 flex items-center space-x-2 text-xs font-semibold animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Exchange rates saved &amp; synced across all connected registers!</span>
            </div>
          )}

          {/* EcoCash & Regional Currency Spotlight Banner */}
          <div className="p-3.5 bg-gradient-to-r from-emerald-950/40 via-amber-950/30 to-blue-950/40 border border-neutral-750 rounded-xl space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2 text-amber-300 font-bold">
                <Smartphone className="w-4 h-4 text-emerald-400" />
                <span>EcoCash &amp; Local Mobile Money Ready</span>
              </div>
              <span className="text-[10px] bg-emerald-950 text-emerald-300 border border-emerald-800 px-2 py-0.5 rounded-full font-mono font-bold">
                Base Store Currency: USD ($)
              </span>
            </div>
            <p className="text-[11px] text-neutral-300 leading-relaxed">
              Customers can pay bills using <strong>EcoCash USD</strong> (1:1) or <strong>EcoCash ZiG</strong> (converted using today's rate). Update rates here anytime and checkout prices adjust instantly.
            </p>
          </div>

          {/* Rate Table & Editor */}
          <form onSubmit={handleSaveAll} className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-neutral-300 font-semibold block">Store Exchange Rates (Units per 1.00 USD)</label>
              <span className="text-[10px] text-neutral-400">Press Enter or click Save</span>
            </div>

            <div className="space-y-2">
              {exchangeRates.map((curr) => {
                const isBase = curr.isBase || curr.code === 'USD';
                return (
                  <div
                    key={curr.code}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                      curr.code === 'ZiG'
                        ? 'bg-amber-950/20 border-amber-800/60'
                        : curr.code === 'ZAR'
                        ? 'bg-blue-950/20 border-blue-800/60'
                        : 'bg-neutral-850 border-neutral-750'
                    }`}
                  >
                    <div className="flex items-center space-x-3 min-w-[140px]">
                      <div className="w-7 h-7 rounded-lg bg-neutral-800 border border-neutral-700 flex items-center justify-center font-mono font-bold text-xs text-emerald-400">
                        {curr.symbol}
                      </div>
                      <div>
                        <div className="font-bold text-white flex items-center space-x-1.5">
                          <span>{curr.code}</span>
                          {curr.code === 'ZiG' && (
                            <span className="text-[9px] bg-amber-500/20 text-amber-300 border border-amber-500/40 px-1.5 py-0.2 rounded font-sans font-bold">
                              EcoCash ZiG
                            </span>
                          )}
                          {isBase && (
                            <span className="text-[9px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-1.5 py-0.2 rounded font-sans">
                              Base
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-neutral-400 block truncate max-w-[150px]">
                          {curr.name}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2">
                      <span className="text-neutral-400 font-mono text-xs">1 USD =</span>
                      <div className="relative w-28">
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          disabled={isBase}
                          value={isBase ? '1.00' : editingRates[curr.code] || curr.rate.toString()}
                          onChange={(e) => handleRateChange(curr.code, e.target.value)}
                          className={`w-full bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 py-1.5 text-white font-mono text-xs font-bold text-right focus:ring-1 focus:ring-emerald-500 focus:outline-hidden ${
                            isBase ? 'opacity-60 cursor-not-allowed' : ''
                          }`}
                        />
                      </div>
                      <span className="font-mono text-xs text-neutral-300 w-8">{curr.code}</span>

                      {!isBase && (
                        <button
                          type="button"
                          onClick={() => handleSaveRate(curr.code)}
                          className="p-1.5 bg-neutral-800 hover:bg-neutral-750 text-emerald-400 rounded-lg border border-neutral-700 cursor-pointer transition-colors"
                          title="Save this rate"
                        >
                          <Save className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer shadow-xs transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save All Rates</span>
              </button>
            </div>
          </form>

          {/* Quick Currency Conversion Calculator */}
          <div className="bg-neutral-850 border border-neutral-750 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-1.5 font-bold text-white">
                <Calculator className="w-4 h-4 text-emerald-400" />
                <span>Quick Counter Currency Calculator</span>
              </div>
              <span className="text-[10px] text-neutral-400">Instant customer conversion</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div>
                <label className="text-neutral-400 text-[11px] block mb-1">Enter Amount &amp; Currency</label>
                <div className="flex space-x-2">
                  <input
                    type="number"
                    step="0.01"
                    value={calcAmount}
                    onChange={(e) => setCalcAmount(e.target.value)}
                    placeholder="10.00"
                    className="flex-1 bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-1.5 text-white font-mono font-bold text-sm"
                  />
                  <select
                    value={calcFromCurrency}
                    onChange={(e) => setCalcFromCurrency(e.target.value as CurrencyCode)}
                    className="bg-neutral-800 border border-neutral-700 rounded-lg px-2.5 py-1.5 text-white text-xs font-bold"
                  >
                    {exchangeRates.map((r) => (
                      <option key={r.code} value={r.code}>
                        {r.code}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Conversion results grid */}
              <div className="bg-neutral-900 p-2.5 rounded-lg border border-neutral-750 space-y-1">
                <span className="text-[10px] text-neutral-400 uppercase font-mono block">Converted Equivalents:</span>
                <div className="grid grid-cols-2 gap-x-2 gap-y-1 font-mono text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-neutral-400">USD:</span>
                    <span className="font-bold text-white">${amountInUSD.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-amber-300">
                    <span className="text-neutral-400">EcoCash ZiG:</span>
                    <span className="font-bold">
                      ZiG {(amountInUSD * (exchangeRates.find((r) => r.code === 'ZiG')?.rate || 27.5)).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between text-blue-300">
                    <span className="text-neutral-400">ZAR (Rand):</span>
                    <span className="font-bold">
                      R {(amountInUSD * (exchangeRates.find((r) => r.code === 'ZAR')?.rate || 18.25)).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between text-purple-300">
                    <span className="text-neutral-400">BWP (Pula):</span>
                    <span className="font-bold">
                      P {(amountInUSD * (exchangeRates.find((r) => r.code === 'BWP')?.rate || 13.6)).toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-neutral-950 border-t border-neutral-800 flex justify-between items-center shrink-0">
          <div className="text-[11px] text-neutral-400 flex items-center space-x-1">
            <span>Active Default Register Currency:</span>
            <span className="font-bold text-emerald-400">{selectedCurrency}</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
