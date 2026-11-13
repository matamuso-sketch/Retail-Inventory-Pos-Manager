import React, { useState, useEffect } from 'react';
import { useRetail } from '../../context/RetailContext';
import { AISuggestion, SUBSCRIPTION_PLANS } from '../../types';
import { fetchGeminiAISuggestions, askRetailAI, streamRetailAI } from '../../utils/aiAdvisor';
import {
  Sparkles,
  TrendingUp,
  AlertTriangle,
  DollarSign,
  PackageCheck,
  Send,
  Bot,
  User,
  RefreshCw,
  X,
  ArrowRight,
  ShieldCheck,
  Zap,
  CheckCircle2,
} from 'lucide-react';
import { playSuccessChime } from '../../utils/audio';

interface AISuggestionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenUpgradeModal: () => void;
  onNavigateToOrders?: () => void;
}

export const AISuggestionsModal: React.FC<AISuggestionsModalProps> = ({
  isOpen,
  onClose,
  onOpenUpgradeModal,
  onNavigateToOrders,
}) => {
  const {
    products,
    transactions,
    expenses,
    grns,
    subscriptionLevel,
    updateProduct,
    createPurchaseOrder,
    suppliers,
  } = useRetail();

  const [suggestions, setSuggestions] = useState<AISuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [appliedActions, setAppliedActions] = useState<Set<string>>(new Set());

  // Natural Language Chat State
  const [chatMessages, setChatMessages] = useState<
    { sender: 'user' | 'ai'; text: string; time: string }[]
  >([
    {
      sender: 'ai',
      text: `Hello! I am your Gemini Retail Intelligence Advisor. I'm actively analyzing your ${products.length} products and recent POS sales. Ask me anything about inventory reordering, profit margins, or peak sales forecasts!`,
      time: 'Just now',
    },
  ]);
  const [inputQuery, setInputQuery] = useState('');
  const [isQuerying, setIsQuerying] = useState(false);

  const currentPlan = SUBSCRIPTION_PLANS[subscriptionLevel];

  // Refresh AI Suggestions
  const refreshSuggestions = async () => {
    setIsLoading(true);
    try {
      const results = await fetchGeminiAISuggestions(
        products,
        transactions,
        expenses,
        grns,
        subscriptionLevel
      );
      setSuggestions(results);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      refreshSuggestions();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleApplyAction = (sug: AISuggestion) => {
    if (sug.type === 'MARGIN_OPTIMIZATION' && sug.productId && sug.recommendedPrice) {
      updateProduct(sug.productId, { sellingPrice: sug.recommendedPrice });
      setAppliedActions((prev) => new Set(prev).add(sug.id));
      playSuccessChime();
    } else if (sug.type === 'DEADSTOCK_WARNING' && sug.productId && sug.recommendedPrice) {
      updateProduct(sug.productId, { sellingPrice: sug.recommendedPrice });
      setAppliedActions((prev) => new Set(prev).add(sug.id));
      playSuccessChime();
    } else if (sug.type === 'RESTOCK_ALERT' && sug.productId) {
      const prod = products.find((p) => p.id === sug.productId);
      const supplier = suppliers.find((s) => s.id === prod?.supplierId) || suppliers[0];
      const reorderQty = sug.recommendedStock ? Math.max(10, sug.recommendedStock - (prod?.stock || 0)) : 20;

      if (prod && supplier) {
        createPurchaseOrder({
          supplierId: supplier.id,
          supplierName: supplier.name,
          items: [
            {
              productId: prod.id,
              productName: prod.name,
              sku: prod.sku,
              orderedQty: reorderQty,
              receivedQty: 0,
              unitCost: prod.costPrice,
              totalCost: reorderQty * prod.costPrice,
            },
          ],
          totalAmount: reorderQty * prod.costPrice,
          status: 'DRAFT',
          orderDate: new Date().toISOString(),
          notes: `AI Restock Suggestion auto-generated for ${prod.name}`,
        });
        setAppliedActions((prev) => new Set(prev).add(sug.id));
        playSuccessChime();
        if (onNavigateToOrders) {
          onClose();
          onNavigateToOrders();
        }
      }
    } else {
      setAppliedActions((prev) => new Set(prev).add(sug.id));
      playSuccessChime();
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputQuery.trim() || isQuerying) return;

    const query = inputQuery.trim();
    setInputQuery('');
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    setChatMessages((prev) => [
      ...prev,
      { sender: 'user', text: query, time: now },
      { sender: 'ai', text: '...', time: now },
    ]);
    setIsQuerying(true);

    try {
      const answer = await streamRetailAI(
        query,
        products,
        transactions,
        expenses,
        (chunkText) => {
          setChatMessages((prev) => {
            const next = [...prev];
            const lastIdx = next.length - 1;
            if (lastIdx >= 0 && next[lastIdx].sender === 'ai') {
              next[lastIdx] = {
                ...next[lastIdx],
                text: chunkText,
                time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              };
            }
            return next;
          });
        }
      );

      setChatMessages((prev) => {
        const next = [...prev];
        const lastIdx = next.length - 1;
        if (lastIdx >= 0 && next[lastIdx].sender === 'ai') {
          next[lastIdx] = {
            ...next[lastIdx],
            text: answer,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          };
        }
        return next;
      });
    } catch (err) {
      setChatMessages((prev) => {
        const next = [...prev];
        const lastIdx = next.length - 1;
        if (lastIdx >= 0 && next[lastIdx].sender === 'ai') {
          next[lastIdx] = {
            ...next[lastIdx],
            text: 'Unable to process question at this time. Please try again.',
            time: now,
          };
        }
        return next;
      });
    } finally {
      setIsQuerying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-neutral-950/80 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-150">
      <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl max-w-4xl w-full text-neutral-100 overflow-hidden my-6 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="bg-neutral-950 px-6 py-4 border-b border-neutral-800 flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-purple-600 to-indigo-500 flex items-center justify-center text-white shadow-xs">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-base font-bold text-white">Gemini AI Retail Suggestions &amp; Advisor</h3>
                <span className="text-[11px] bg-indigo-950 text-indigo-300 border border-indigo-800 px-2 py-0.5 rounded font-mono">
                  {currentPlan.aiSuggestionsTier} AI Level {subscriptionLevel}
                </span>
              </div>
              <p className="text-xs text-neutral-400">
                Actionable reorder alerts, price elasticity optimization, and catalog forecasting.
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={refreshSuggestions}
              disabled={isLoading}
              className="p-2 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors cursor-pointer"
              title="Refresh AI suggestions"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-indigo-400' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="p-2 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Upgrade Banner for Level 1/2 users */}
        {subscriptionLevel < 3 && (
          <div className="bg-indigo-950/40 border-b border-indigo-900/60 px-6 py-2.5 flex items-center justify-between text-xs text-indigo-200 shrink-0">
            <div className="flex items-center space-x-2">
              <Zap className="w-4 h-4 text-indigo-400 shrink-0" />
              <span>
                Want continuous real-time demand forecasting &amp; deadstock liquidation?{' '}
                <strong>Upgrade to Level 3 ($10/mo) or Level 4 ($20/mo)</strong>.
              </span>
            </div>
            <button
              onClick={onOpenUpgradeModal}
              className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg text-xs shrink-0 cursor-pointer"
            >
              Upgrade Tier
            </button>
          </div>
        )}

        {/* Modal Main Body: 2 Columns (Suggestions + Interactive Chat) */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: AI Suggestions List (7 Cols) */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-neutral-300 uppercase tracking-wider flex items-center space-x-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                <span>Actionable Recommendations ({suggestions.length})</span>
              </h4>
              <span className="text-[11px] text-neutral-500 font-mono">
                Model: Gemini 3.8 Flash
              </span>
            </div>

            {isLoading ? (
              <div className="text-center py-12 space-y-3">
                <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-xs text-neutral-400">Analyzing inventory velocity and margin ratios...</p>
              </div>
            ) : suggestions.length === 0 ? (
              <div className="text-center py-10 bg-neutral-850 rounded-xl border border-neutral-800 text-neutral-400 text-xs">
                No critical issues found! Inventory levels and margins look healthy.
              </div>
            ) : (
              suggestions.map((sug) => {
                const isApplied = appliedActions.has(sug.id);

                return (
                  <div
                    key={sug.id}
                    className="bg-neutral-850 rounded-xl p-4 border border-neutral-800 hover:border-neutral-700 transition-all space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center space-x-2">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase font-mono ${
                              sug.type === 'RESTOCK_ALERT'
                                ? 'bg-rose-950 text-rose-300 border border-rose-800'
                                : sug.type === 'MARGIN_OPTIMIZATION'
                                ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                                : 'bg-amber-950 text-amber-300 border border-amber-800'
                            }`}
                          >
                            {sug.type.replace('_', ' ')}
                          </span>
                          <span className="text-[11px] text-neutral-400 font-mono">
                            {sug.confidence}% Confidence
                          </span>
                        </div>
                        <h5 className="text-sm font-bold text-white mt-1.5">{sug.title}</h5>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-[10px] font-bold text-emerald-400 bg-emerald-950/60 border border-emerald-800/80 px-2 py-0.5 rounded block">
                          {sug.estimatedImpact}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-neutral-300 leading-relaxed">{sug.description}</p>
                    <div className="bg-neutral-900/80 p-2.5 rounded-lg border border-neutral-800 text-[11px] text-neutral-400">
                      <strong className="text-neutral-300">AI Reasoning:</strong> {sug.reasoning}
                    </div>

                    {sug.actionLabel && (
                      <div className="pt-1 flex items-center justify-end">
                        <button
                          disabled={isApplied}
                          onClick={() => handleApplyAction(sug)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer ${
                            isApplied
                              ? 'bg-neutral-800 text-neutral-500 cursor-default border border-neutral-700'
                              : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-xs'
                          }`}
                        >
                          {isApplied ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Applied</span>
                            </>
                          ) : (
                            <>
                              <span>{sug.actionLabel}</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Right Column: "Ask Store AI" Chat Assistant (5 Cols) */}
          <div className="lg:col-span-5 bg-neutral-850 rounded-2xl border border-neutral-800 p-4 flex flex-col h-[460px]">
            <div className="pb-3 border-b border-neutral-800 flex items-center space-x-2">
              <Bot className="w-4 h-4 text-indigo-400" />
              <h4 className="text-xs font-bold text-white">Ask Store AI Assistant</h4>
            </div>

            {/* Messages Scroll Area */}
            <div className="flex-1 overflow-y-auto py-3 space-y-3 pr-1 text-xs">
              {chatMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[90%] rounded-xl p-3 leading-relaxed ${
                      msg.sender === 'user'
                        ? 'bg-indigo-600 text-white rounded-br-none'
                        : 'bg-neutral-800 text-neutral-200 border border-neutral-700 rounded-bl-none'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.text}</p>
                  </div>
                  <span className="text-[10px] text-neutral-500 mt-0.5 px-1">{msg.time}</span>
                </div>
              ))}
              {isQuerying && (
                <div className="flex items-center space-x-2 text-xs text-neutral-400 bg-neutral-800 p-2 rounded-lg">
                  <div className="w-3 h-3 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
                  <span>Consulting store catalog and financial ledger...</span>
                </div>
              )}
            </div>

            {/* Quick Prompts */}
            <div className="pt-2 pb-2 flex flex-wrap gap-1.5 border-t border-neutral-800">
              {[
                'Which items have the highest margins?',
                'What should I order today?',
                'How is store cashflow performing?',
              ].map((sample, sIdx) => (
                <button
                  key={sIdx}
                  type="button"
                  onClick={() => setInputQuery(sample)}
                  className="text-[10px] bg-neutral-800 hover:bg-neutral-700 text-neutral-300 px-2 py-1 rounded-md border border-neutral-700 transition-colors cursor-pointer"
                >
                  {sample}
                </button>
              ))}
            </div>

            {/* Input Form */}
            <form onSubmit={handleSendChat} className="flex items-center space-x-2 pt-1">
              <input
                type="text"
                value={inputQuery}
                onChange={(e) => setInputQuery(e.target.value)}
                placeholder="Ask about restocking, margin, or sales..."
                className="flex-1 bg-neutral-900 border border-neutral-700 text-neutral-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-indigo-500 focus:outline-hidden"
              />
              <button
                type="submit"
                disabled={!inputQuery.trim() || isQuerying}
                className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white p-2 rounded-xl transition-colors cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
