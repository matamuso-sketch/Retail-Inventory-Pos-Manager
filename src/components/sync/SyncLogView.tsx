import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';

export const SyncLogView: React.FC = () => {
  const {
    isOnline,
    isSyncing,
    pendingSync,
    syncLogs,
    lastSyncedAt,
    cloudUser,
    syncNow,
    signInWithGoogleCloud,
  } = useRetail();
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  const handleManualSync = async () => {
    const res = await syncNow();
    setBanner({ ok: res.ok, text: res.message });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-[18px] font-bold text-white">Offline &amp; Cloud Sync</h1>
          <p className="text-[12px] text-neutral-400">
            All data saves locally first and auto-syncs when online
          </p>
        </div>

        <button
          type="button"
          disabled={isSyncing || !isOnline}
          onClick={handleManualSync}
          className="h-9 px-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-[12px] font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
          <span>Sync Now</span>
        </button>
      </div>

      {banner && (
        <div
          className={`px-3 py-2 rounded-xl border text-[12px] ${
            banner.ok
              ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
              : 'bg-amber-950/60 border-amber-700 text-amber-200'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* Status Card */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-2.5 text-[12px]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-white">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                isOnline && pendingSync.length === 0 ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            <span>
              {isOnline
                ? pendingSync.length === 0
                  ? 'Online · All Synced'
                  : `Online · ${pendingSync.length} items waiting to sync`
                : `Offline · ${pendingSync.length} items waiting to sync`}
            </span>
          </div>
          {lastSyncedAt && (
            <span className="text-[11px] text-neutral-400">
              Last: {new Date(lastSyncedAt).toLocaleTimeString()}
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-neutral-800">
          <div className="flex items-center gap-1.5 text-neutral-300">
            <Cloud className="w-4 h-4 text-sky-400" />
            <span>
              {cloudUser ? `Google Backup: ${cloudUser.email}` : 'Cloud Backup Not Connected'}
            </span>
          </div>
          {!cloudUser && (
            <button
              type="button"
              disabled={!isOnline}
              onClick={() => signInWithGoogleCloud()}
              className="px-2.5 py-1 bg-white text-neutral-950 rounded-lg font-bold cursor-pointer disabled:opacity-50"
            >
              Connect Google
            </button>
          )}
        </div>
      </div>

      {/* Pending Queue */}
      {pendingSync.length > 0 && (
        <div className="bg-neutral-900 border border-amber-800/60 rounded-xl p-3 space-y-1.5 text-[12px]">
          <div className="font-bold text-amber-300">
            Waiting to Sync ({pendingSync.length})
          </div>
          {pendingSync.slice(0, 6).map((item) => (
            <div key={item.id} className="flex justify-between text-neutral-300">
              <span className="truncate">{item.summary}</span>
              <span className="font-mono text-[11px] text-neutral-500">{item.entityType}</span>
            </div>
          ))}
        </div>
      )}

      {/* Sync Log History */}
      <div className="space-y-2">
        <h2 className="text-[14px] font-bold text-white">Sync Log ({syncLogs.length})</h2>
        {syncLogs.length === 0 ? (
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 text-center text-[12px] text-neutral-400">
            {!isOnline ? (
              <WifiOff className="w-6 h-6 mx-auto mb-1 text-neutral-500" />
            ) : (
              <RefreshCw className="w-6 h-6 mx-auto mb-1 text-neutral-500" />
            )}
            No sync events logged yet.
          </div>
        ) : (
          syncLogs.map((log) => (
            <div
              key={log.id}
              className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 flex items-start gap-2.5 text-[12px]"
            >
              {log.status === 'SYNCED' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-white">{log.summary}</span>
                  <span className="text-[11px] text-neutral-500 shrink-0">
                    {new Date(log.timestamp).toLocaleTimeString()}
                  </span>
                </div>
                <p className="text-neutral-400 mt-0.5">{log.detail}</p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
