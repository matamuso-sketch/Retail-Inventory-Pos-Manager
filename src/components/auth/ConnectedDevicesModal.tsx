import React, { useState } from 'react';
import { useRetail } from '../../context/RetailContext';
import {
  Wifi,
  Laptop,
  Smartphone,
  Tablet,
  CheckCircle2,
  Clock,
  X,
  RefreshCw,
  LogIn,
  Shield,
  Layers,
  Radio,
  Edit2,
} from 'lucide-react';

interface ConnectedDevicesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenAuth: () => void;
}

export const ConnectedDevicesModal: React.FC<ConnectedDevicesModalProps> = ({
  isOpen,
  onClose,
  onOpenAuth,
}) => {
  const {
    user,
    connectedDevices,
    currentDeviceId,
    currentDeviceName,
    updateCurrentDeviceName,
    isCloudSynced,
  } = useRetail();

  const [isEditingName, setIsEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(currentDeviceName);

  if (!isOpen) return null;

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    if (nameInput.trim()) {
      updateCurrentDeviceName(nameInput.trim());
      setIsEditingName(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl max-w-xl w-full text-neutral-100 overflow-hidden">
        {/* Header */}
        <div className="bg-neutral-950 px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 flex items-center justify-center text-white shadow-xs">
              <Wifi className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <span>Multi-Device Network</span>
                <span className="text-[10px] bg-emerald-950 text-emerald-400 border border-emerald-800 px-2 py-0.5 rounded font-mono">
                  Real-Time Internet Sync
                </span>
              </h3>
              <p className="text-xs text-neutral-400">
                Connected POS terminals, inventory tablets, and backoffice scanners.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-neutral-400 hover:text-white p-1 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 text-xs">
          {/* Current Device Box */}
          <div className="bg-neutral-850 p-4 rounded-xl border border-neutral-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-neutral-400 font-semibold uppercase text-[10px] tracking-wider">
                This Device Terminal
              </span>
              <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded font-mono font-bold">
                ID: {currentDeviceId}
              </span>
            </div>

            {isEditingName ? (
              <form onSubmit={handleSaveName} className="flex items-center space-x-2 pt-1">
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="flex-1 bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-emerald-600 text-white font-bold rounded-lg cursor-pointer"
                >
                  Save
                </button>
              </form>
            ) : (
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-white">{currentDeviceName}</h4>
                <button
                  onClick={() => setIsEditingName(true)}
                  className="text-neutral-400 hover:text-white flex items-center space-x-1 cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Rename</span>
                </button>
              </div>
            )}
          </div>

          {/* Sync Status Banner */}
          {!user ? (
            <div className="bg-amber-950/40 border border-amber-800/80 p-3.5 rounded-xl flex items-center justify-between text-amber-200">
              <div className="flex items-center space-x-2">
                <Radio className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  Log in to link and synchronize multiple devices in real-time across the internet.
                </span>
              </div>
              <button
                onClick={() => {
                  onClose();
                  onOpenAuth();
                }}
                className="px-3 py-1 bg-amber-600 hover:bg-amber-500 text-neutral-950 font-bold rounded-lg text-xs cursor-pointer shrink-0 transition-colors"
              >
                Sign In
              </button>
            </div>
          ) : (
            <div className="bg-emerald-950/40 border border-emerald-800/80 p-3 rounded-xl flex items-center space-x-2 text-emerald-300">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                Connected to Firestore database. All catalog edits and sales sync live across all active devices.
              </span>
            </div>
          )}

          {/* Connected Terminals List */}
          <div className="space-y-2">
            <h5 className="font-bold text-neutral-300 text-xs uppercase tracking-wider">
              Active Store Terminals ({Math.max(1, connectedDevices.length)})
            </h5>

            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {(connectedDevices.length > 0 ? connectedDevices : [
                {
                  id: currentDeviceId,
                  name: currentDeviceName,
                  deviceType: 'POS_REGISTER' as const,
                  cashierName: user?.displayName || user?.email?.split('@')[0] || 'Main Cashier',
                  lastSeen: new Date().toISOString(),
                  isOnline: true,
                },
              ]).map((dev) => (
                <div
                  key={dev.id}
                  className="bg-neutral-850 p-3 rounded-xl border border-neutral-800 flex items-center justify-between"
                >
                  <div className="flex items-center space-x-3">
                    <div className="w-8 h-8 rounded-lg bg-neutral-800 flex items-center justify-center text-emerald-400">
                      <Laptop className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-white">{dev.name}</span>
                        {dev.id === currentDeviceId && (
                          <span className="text-[10px] bg-neutral-800 text-neutral-400 px-1.5 py-0.2 rounded">
                            This Device
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-neutral-400 block">
                        Cashier: {dev.cashierName || 'Store Associate'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="text-[11px] text-emerald-400 font-mono font-bold">Online</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
